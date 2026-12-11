"""Creator X Studio - Local GPU Audio Server (Kokoro Neural TTS + AudioLDM SFX).

Binds strictly to 127.0.0.1:8000 (OpenAI-compatible /v1/audio/speech + /v1/audio/sfx).
Uses Intel Arc XPU (via torch.xpu) when available, with lazy model loading so
ComfyUI VRAM remains unallocated until audio synthesis is invoked.
"""

from __future__ import annotations

import gc
import io
import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

import numpy as np
import soundfile as sf
import torch

HOST = os.environ.get("CREATORX_AUDIO_HOST", "127.0.0.1")
PORT = int(os.environ.get("CREATORX_AUDIO_PORT", "8000"))
COMFY_DIR = Path(os.environ.get("COMFYUI_DIR", r"F:\ComfyUI"))
TTS_DIR = COMFY_DIR / "models" / "audio_tts"
SFX_DIR = COMFY_DIR / "models" / "audio_sfx" / "audioldm-s-full-v2"

_LOCK = threading.Lock()
_KOKORO: Any = None
_AUDIOLDM: Any = None


def _get_device() -> str:
    if hasattr(torch, "xpu") and torch.xpu.is_available():
        return "xpu"
    if torch.cuda.is_available():
        return "cuda"
    return "cpu"


def _map_voice(raw_voice: str) -> str:
    v = (raw_voice or "").strip().lower()
    if v in {"af_bella", "af_sarah", "af_sky", "am_adam", "am_michael", "bf_emma", "bm_george"}:
        return v
    if any(k in v for k in ("male", "adam", "man", "baritone", "michael", "deep")):
        return "am_michael"
    if any(k in v for k in ("british", "uk", "emma")):
        return "bf_emma"
    if any(k in v for k in ("narrator", "doc", "calm", "sarah")):
        return "af_sarah"
    return "af_bella"


def _load_kokoro():
    global _KOKORO
    if _KOKORO is not None:
        return _KOKORO
    model_path = TTS_DIR / "kokoro-v1.0.onnx"
    voices_path = TTS_DIR / "voices-v1.0.bin"
    if not model_path.exists() or not voices_path.exists():
        raise FileNotFoundError(
            f"Kokoro ONNX model files missing in {TTS_DIR} (expected kokoro-v1.0.onnx & voices-v1.0.bin)"
        )
    from kokoro_onnx import Kokoro

    _KOKORO = Kokoro(str(model_path), str(voices_path))
    return _KOKORO


def _load_audioldm():
    global _AUDIOLDM
    if _AUDIOLDM is not None:
        return _AUDIOLDM
    if not (SFX_DIR / "model_index.json").exists():
        raise FileNotFoundError(f"AudioLDM SFX model missing in {SFX_DIR}")
    from diffusers import AudioLDMPipeline

    device = _get_device()
    pipe = AudioLDMPipeline.from_pretrained(str(SFX_DIR), dtype=torch.float32, local_files_only=True)
    # Keep CLAP text_encoder on CPU (avoids Intel Arc XPU Level Zero masking error),
    # while running UNet diffusion + VAE + HiFi-GAN vocoder directly on XPU/CUDA GPU.
    if device in ("xpu", "cuda"):
        pipe.unet = pipe.unet.to(device)
        pipe.vae = pipe.vae.to(device)
        pipe.vocoder = pipe.vocoder.to(device)
    _AUDIOLDM = (pipe, device)
    return _AUDIOLDM


def synthesize_tts_wav(text: str, voice: str = "af_bella", speed: float = 1.0) -> bytes:
    clean_text = text.strip()
    if not clean_text:
        raise ValueError("input text is required")
    safe_speed = max(0.6, min(1.8, float(speed or 1.0)))
    mapped_voice = _map_voice(voice)
    with _LOCK:
        kokoro = _load_kokoro()
        samples, sample_rate = kokoro.create(clean_text, voice=mapped_voice, speed=safe_speed, lang="en-us")
    buf = io.BytesIO()
    sf.write(buf, np.asarray(samples, dtype=np.float32), int(sample_rate), format="WAV", subtype="PCM_16")
    return buf.getvalue()


def synthesize_sfx_wav(prompt: str, duration: float = 3.0, steps: int = 20, seed: int | None = None) -> bytes:
    clean_prompt = prompt.strip()
    if not clean_prompt:
        raise ValueError("prompt is required")
    safe_dur = max(1.0, min(10.0, float(duration or 3.0)))
    safe_steps = max(10, min(50, int(steps or 20)))
    with _LOCK:
        pipe, device = _load_audioldm()
        gen = torch.Generator(device="cpu").manual_seed(int(seed)) if seed is not None else None
        tok = pipe.tokenizer(
            clean_prompt,
            padding="max_length",
            max_length=pipe.tokenizer.model_max_length,
            truncation=True,
            return_tensors="pt",
        )
        with torch.no_grad():
            emb = pipe.text_encoder(tok.input_ids, attention_mask=tok.attention_mask).text_embeds
            emb = emb / emb.norm(p=2, dim=-1, keepdim=True)
        neg_emb = torch.zeros_like(emb)
        if device in ("xpu", "cuda"):
            emb = emb.to(device)
            neg_emb = neg_emb.to(device)
        out = pipe(
            prompt_embeds=emb,
            negative_prompt_embeds=neg_emb,
            num_inference_steps=safe_steps,
            audio_length_in_s=safe_dur,
            generator=gen,
        )
        audio = np.asarray(out.audios[0], dtype=np.float32)
        if device == "xpu" and hasattr(torch.xpu, "empty_cache"):
            torch.xpu.empty_cache()
        gc.collect()
    buf = io.BytesIO()
    sf.write(buf, audio, 16000, format="WAV", subtype="PCM_16")
    return buf.getvalue()


class AudioHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A003
        return

    def _send_json(self, code: int, payload: dict[str, Any]) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _send_wav(self, wav_bytes: bytes, engine_label: str) -> None:
        self.send_response(200)
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(len(wav_bytes)))
        self.send_header("X-Model-Used", engine_label)
        self.end_headers()
        self.wfile.write(wav_bytes)

    def _read_json(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0 or length > 2 * 1024 * 1024:
            raise ValueError("Invalid request body length")
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self) -> None:
        if self.path == "/health":
            tts_ready = (TTS_DIR / "kokoro-v1.0.onnx").exists() and (TTS_DIR / "voices-v1.0.bin").exists()
            sfx_ready = (SFX_DIR / "model_index.json").exists()
            self._send_json(
                200,
                {
                    "ok": True,
                    "device": _get_device(),
                    "xpu": bool(hasattr(torch, "xpu") and torch.xpu.is_available()),
                    "ttsReady": tts_ready,
                    "sfxReady": sfx_ready,
                    "ttsModel": "Kokoro-82M v1.0 ONNX",
                    "sfxModel": "AudioLDM-S-Full-V2",
                },
            )
            return
        self._send_json(404, {"error": "Not found"})

    def do_POST(self) -> None:
        try:
            body = self._read_json()
            if self.path == "/v1/audio/speech":
                raw_text = str(body.get("input") or body.get("text") or "")
                raw_voice = str(body.get("voice") or "af_bella")
                raw_speed = body.get("speed", 1.0)
                # Bridge converts UI speed (e.g. 1.0) vs SAPI (-5..5); support both cleanly
                speed_val = float(raw_speed)
                if speed_val <= 0 or speed_val > 2.5:
                    speed_val = max(0.7, min(1.5, 1.0 + speed_val * 0.06))
                wav = synthesize_tts_wav(raw_text, voice=raw_voice, speed=speed_val)
                self._send_wav(wav, "Kokoro-82M Local Neural TTS")
                return

            if self.path == "/v1/audio/sfx":
                prompt = str(body.get("prompt") or "")
                dur = float(body.get("duration") or 3.0)
                steps = int(body.get("steps") or 20)
                seed = body.get("seed")
                wav = synthesize_sfx_wav(prompt, duration=dur, steps=steps, seed=int(seed) if seed is not None else None)
                self._send_wav(wav, f"AudioLDM SFX ({_get_device().upper()})")
                return

            self._send_json(404, {"error": "Not found"})
        except FileNotFoundError as exc:
            self._send_json(503, {"error": str(exc)})
        except Exception as exc:
            self._send_json(500, {"error": str(exc)})


def main() -> None:
    server = ThreadingHTTPServer((HOST, PORT), AudioHandler)
    print(f"Creator X Local GPU Audio Server listening on http://{HOST}:{PORT} (device={_get_device()})", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
