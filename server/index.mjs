import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const execFileAsync = promisify(execFile);
const PORT = Number(process.env.PORT || 4310);

// Load server-side secrets from .env.local safely (never exposed to browser)
async function loadLocalEnvSecrets() {
  try {
    const envPath = path.resolve(process.cwd(), '.env.local');
    const raw = await fs.readFile(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (key && !process.env[key]) {
        process.env[key] = val;
      }
    }
  } catch {
    // .env.local is optional
  }
}
await loadLocalEnvSecrets();

async function checkHttp(url) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1400);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

async function checkBinary(bin, args = ['-h']) {
  try {
    await execFileAsync(bin, args);
    return true;
  } catch (err) {
    return err?.code !== 'ENOENT';
  }
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Private-Network': 'true',
  });
  res.end(JSON.stringify(data));
}

function sendBinary(res, status, buffer, contentType) {
  res.writeHead(status, {
    'Content-Type': contentType,
    'Content-Length': buffer.length,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Private-Network': 'true',
  });
  res.end(buffer);
}

async function readRawBuffer(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function readBody(req) {
  const buf = await readRawBuffer(req);
  return JSON.parse(buf.toString('utf8') || '{}');
}

async function decodeImageBuffer(imageUrl) {
  if (imageUrl.startsWith('data:')) {
    const base64 = imageUrl.split(',')[1] || '';
    return Buffer.from(base64, 'base64');
  }
  const imgRes = await fetch(imageUrl);
  return Buffer.from(await imgRes.arrayBuffer());
}

/**
 * Discovers installed checkpoint models inside a running ComfyUI instance.
 */
async function discoverComfyCheckpoints(comfyUiUrl) {
  try {
    const res = await fetch(`${comfyUiUrl}/object_info/CheckpointLoaderSimple`);
    if (!res.ok) return [];
    const data = await res.json();
    const list = data?.CheckpointLoaderSimple?.input?.required?.ckpt_name?.[0];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/**
 * Submits a standard txt2img ComfyUI API workflow, polls history until completion,
 * downloads the generated PNG, and returns a base64 data URL.
 */
async function runComfyTxt2Img({ comfyUiUrl, prompt, negativePrompt, width, height, seed, checkpoint }) {
  const checkpoints = await discoverComfyCheckpoints(comfyUiUrl);
  const ckptName = checkpoint || checkpoints[0];
  if (!ckptName) {
    throw new Error(
      'ComfyUI is running, but no checkpoint (.safetensors) was found in models/checkpoints/.'
    );
  }

  const workflow = {
    '3': {
      class_type: 'KSampler',
      inputs: {
        seed: Number(seed) || Math.floor(Math.random() * 1_000_000),
        steps: 20,
        cfg: 7.0,
        sampler_name: 'euler',
        scheduler: 'normal',
        denoise: 1,
        model: ['4', 0],
        positive: ['6', 0],
        negative: ['7', 0],
        latent_image: ['5', 0],
      },
    },
    '4': {
      class_type: 'CheckpointLoaderSimple',
      inputs: { ckpt_name: ckptName },
    },
    '5': {
      class_type: 'EmptyLatentImage',
      inputs: {
        width: Math.max(512, Math.min(1536, Math.round((width || 1024) / 64) * 64)),
        height: Math.max(512, Math.min(1536, Math.round((height || 576) / 64) * 64)),
        batch_size: 1,
      },
    },
    '6': {
      class_type: 'CLIPTextEncode',
      inputs: {
        text: prompt || 'cinematic film still, atmospheric lighting',
        clip: ['4', 1],
      },
    },
    '7': {
      class_type: 'CLIPTextEncode',
      inputs: {
        text: negativePrompt || 'blurry, low quality, distorted, watermark, text',
        clip: ['4', 1],
      },
    },
    '8': {
      class_type: 'VAEDecode',
      inputs: { samples: ['3', 0], vae: ['4', 2] },
    },
    '9': {
      class_type: 'SaveImage',
      inputs: { filename_prefix: 'CreatorXStudio', images: ['8', 0] },
    },
  };

  const queueRes = await fetch(`${comfyUiUrl}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: workflow }),
  });
  if (!queueRes.ok) {
    throw new Error(`ComfyUI rejected workflow (${queueRes.status})`);
  }
  const { prompt_id: promptId } = await queueRes.json();
  if (!promptId) throw new Error('ComfyUI did not return prompt_id');

  // Poll up to 90 seconds for ComfyUI completion
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 900));
    const histRes = await fetch(`${comfyUiUrl}/history/${promptId}`);
    if (!histRes.ok) continue;
    const hist = await histRes.json();
    const entry = hist?.[promptId];
    const images = entry?.outputs?.['9']?.images;
    if (Array.isArray(images) && images.length > 0) {
      const img = images[0];
      const viewUrl = `${comfyUiUrl}/view?filename=${encodeURIComponent(img.filename)}&subfolder=${encodeURIComponent(
        img.subfolder || ''
      )}&type=${encodeURIComponent(img.type || 'output')}`;
      const viewRes = await fetch(viewUrl);
      if (!viewRes.ok) throw new Error('Failed to download ComfyUI output image');
      const buf = Buffer.from(await viewRes.arrayBuffer());
      return {
        imageUrl: `data:image/png;base64,${buf.toString('base64')}`,
        engine: `ComfyUI (${ckptName})`,
      };
    }
  }
  throw new Error('ComfyUI generation timed out after 90s');
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Private-Network': 'true',
    });
    return res.end();
  }

  const url = new URL(req.url || '/', `http://localhost:${PORT}`);

  try {
    // 1. Health & Local Engine Auto-Discovery
    if (req.method === 'GET' && url.pathname === '/api/health') {
      const [ollama, comfyui, localAudio, upscayl, ffmpeg] = await Promise.all([
        checkHttp('http://localhost:11434/api/tags'),
        checkHttp('http://localhost:8188/system_stats'),
        checkHttp('http://localhost:8000/health'),
        checkBinary('upscayl-bin'),
        checkBinary('ffmpeg', ['-version']),
      ]);
      const comfyCheckpoints = comfyui ? await discoverComfyCheckpoints('http://localhost:8188') : [];
      return sendJson(res, 200, {
        online: true,
        platform: process.platform,
        services: {
          ollama,
          comfyui,
          comfyCheckpoints,
          localAudio: localAudio || process.platform === 'win32',
          windowsTts: process.platform === 'win32',
          upscayl,
          ffmpeg,
        },
      });
    }

    // 2. Local Ollama LLM Chat Proxy
    if (req.method === 'POST' && url.pathname === '/api/llm/chat') {
      const { ollamaUrl = 'http://localhost:11434', model = 'qwen2.5:7b', system, prompt } =
        await readBody(req);
      const response = await fetch(`${ollamaUrl}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, system, prompt, stream: false }),
      });
      if (!response.ok) {
        return sendJson(res, 502, { error: `Ollama returned ${response.status}` });
      }
      const data = await response.json();
      return sendJson(res, 200, { text: data.response || '' });
    }

    // 2b. Secure Server-Side Multi-Agent Runner (keeps OpenRouter key on server + automatic failover)
    if (req.method === 'POST' && url.pathname === '/api/agent/run') {
      const body = await readBody(req);
      const prompt = String(body.prompt || '').trim();
      const system = String(body.system || 'You are a helpful AI studio agent.').trim();
      const models = Array.isArray(body.models) && body.models.length > 0
        ? body.models.map(String).slice(0, 6)
        : ['openrouter/free'];
      if (!prompt) return sendJson(res, 400, { error: 'prompt is required' });

      const apiKey = (process.env.OPENROUTER_API_KEY || process.env.VITE_OPENROUTER_API_KEY || '').trim();
      if (!apiKey) {
        return sendJson(res, 503, { error: 'OPENROUTER_API_KEY not configured on local server' });
      }

      const started = Date.now();
      for (const modelId of models) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 32000);
          const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            signal: controller.signal,
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey}`,
              'HTTP-Referer': 'http://localhost:5173',
              'X-Title': 'Creator X Studio Local Bridge',
            },
            body: JSON.stringify({
              model: modelId,
              messages: [
                { role: 'system', content: system },
                { role: 'user', content: prompt },
              ],
            }),
          });
          clearTimeout(timer);
          if (response.ok) {
            const data = await response.json();
            const text = data?.choices?.[0]?.message?.content;
            if (typeof text === 'string' && text.trim()) {
              return sendJson(res, 200, {
                ok: true,
                text: text.trim(),
                modelUsed: modelId,
                durationMs: Date.now() - started,
              });
            }
          }
        } catch {
          // try next model in cascade
        }
      }
      return sendJson(res, 502, { error: 'All candidate OpenRouter free models failed or timed out' });
    }

    // 3. Real Local ComfyUI txt2img API Workflow Dispatch
    if (req.method === 'POST' && url.pathname === '/api/image/generate') {
      const body = await readBody(req);
      const comfyUiUrl = body.comfyUiUrl || 'http://localhost:8188';
      const alive = await checkHttp(`${comfyUiUrl}/system_stats`);
      if (!alive) {
        return sendJson(res, 503, { error: 'ComfyUI is not running at ' + comfyUiUrl });
      }
      const result = await runComfyTxt2Img({
        comfyUiUrl,
        prompt: body.prompt,
        negativePrompt: body.negativePrompt,
        width: body.width,
        height: body.height,
        seed: body.seed,
        checkpoint: body.checkpoint,
      });
      return sendJson(res, 200, result);
    }

    // 4. Local Upscayl-NCNN (Real-ESRGAN Vulkan — works on Intel Arc, NVIDIA, AMD!)
    if (req.method === 'POST' && url.pathname === '/api/upscayl') {
      const { imageUrl, binaryPath = 'upscayl-bin', model = 'realesrgan-x4plus' } =
        await readBody(req);
      if (!imageUrl) return sendJson(res, 400, { error: 'imageUrl is required' });

      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'creatorx-upscayl-'));
      const inputPath = path.join(tmpDir, 'input.png');
      const outputPath = path.join(tmpDir, 'output.png');

      try {
        const buf = await decodeImageBuffer(imageUrl);
        await fs.writeFile(inputPath, buf);
        await execFileAsync(binaryPath, ['-i', inputPath, '-o', outputPath, '-n', model]);
        const outBuf = await fs.readFile(outputPath);
        const dataUrl = `data:image/png;base64,${outBuf.toString('base64')}`;
        return sendJson(res, 200, { upscaledUrl: dataUrl, engine: `upscayl-ncnn (${model})` });
      } finally {
        await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
      }
    }

    // 5. Real Downloadable WAV TTS (Tries Kokoro/OpenAI localAudioUrl -> falls back to built-in Windows SAPI WAV!)
    if (req.method === 'POST' && url.pathname === '/api/audio/tts') {
      const { text = '', rate = 1.0, localAudioUrl = 'http://localhost:8000' } = await readBody(req);
      const cleanText = String(text).trim();
      if (!cleanText) return sendJson(res, 400, { error: 'text is required' });

      // 5a. Try Kokoro / OpenAI-compatible local TTS server first
      try {
        const ttsRes = await fetch(`${localAudioUrl}/v1/audio/speech`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: 'kokoro', voice: 'af_bella', input: cleanText, speed: rate }),
        });
        if (ttsRes.ok) {
          const buf = Buffer.from(await ttsRes.arrayBuffer());
          return sendBinary(res, 200, buf, ttsRes.headers.get('content-type') || 'audio/wav');
        }
      } catch {
        // fall through to Windows built-in SAPI WAV synthesizer
      }

      // 5b. Zero-install Windows SAPI SpeechSynthesizer -> real 44.1kHz WAV!
      if (process.platform === 'win32') {
        const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'creatorx-tts-'));
        const wavPath = path.join(tmpDir, 'voiceover.wav');
        const txtPath = path.join(tmpDir, 'script.txt');
        try {
          await fs.writeFile(txtPath, cleanText, 'utf8');
          const sapiRate = Math.max(-5, Math.min(5, Math.round((Number(rate) - 1) * 10)));
          const psCmd = [
            'Add-Type -AssemblyName System.Speech;',
            '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer;',
            `$s.Rate = ${sapiRate};`,
            `$s.SetOutputToWaveFile('${wavPath.replace(/'/g, "''")}');`,
            `$txt = Get-Content -Raw -Encoding UTF8 '${txtPath.replace(/'/g, "''")}';`,
            '$s.Speak($txt);',
            '$s.Dispose();',
          ].join(' ');
          await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psCmd]);
          const wavBuf = await fs.readFile(wavPath);
          return sendBinary(res, 200, wavBuf, 'audio/wav');
        } finally {
          await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
        }
      }

      return sendJson(res, 503, { error: 'No local TTS service detected on port 8000.' });
    }

    // 6. Local FFmpeg Hardware/Software Transcoder (WebM -> True H.264/H.265 MP4 or ProRes MOV!)
    if (req.method === 'POST' && url.pathname === '/api/render/transcode') {
      const hasFfmpeg = await checkBinary('ffmpeg', ['-version']);
      if (!hasFfmpeg) {
        return sendJson(res, 503, { error: 'FFmpeg is not installed in PATH.' });
      }
      const format = url.searchParams.get('format') || 'MP4';
      const codec = url.searchParams.get('codec') || 'H.264';
      const quality = Math.max(14, Math.min(35, Number(url.searchParams.get('quality') || 22)));
      const inputBuf = await readRawBuffer(req);
      if (inputBuf.length === 0) return sendJson(res, 400, { error: 'Empty video payload' });

      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'creatorx-ff-'));
      const inPath = path.join(tmpDir, 'in.webm');
      const isMov = format === 'QuickTime';
      const outPath = path.join(tmpDir, isMov ? 'out.mov' : 'out.mp4');

      try {
        await fs.writeFile(inPath, inputBuf);
        const args = ['-y', '-i', inPath];
        if (isMov || codec.includes('ProRes')) {
          args.push('-c:v', 'prores_ks', '-profile:v', '2', '-c:a', 'pcm_s16le', outPath);
        } else if (codec === 'H.265') {
          args.push('-c:v', 'libx265', '-crf', String(quality), '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', outPath);
        } else {
          args.push('-c:v', 'libx264', '-crf', String(quality), '-preset', 'fast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '192k', outPath);
        }

        await execFileAsync('ffmpeg', args);
        const outBuf = await fs.readFile(outPath);
        return sendBinary(res, 200, outBuf, isMov ? 'video/quicktime' : 'video/mp4');
      } finally {
        await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
      }
    }

    sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Bridge error' });
  }
});

server.listen(PORT, () => {
  console.log(`[Creator X Local Bridge] Running on http://localhost:${PORT}`);
  console.log('  - Ready: Ollama LLM | ComfyUI API Workflow | Upscayl-NCNN Vulkan | Local WAV TTS | FFmpeg MP4/ProRes');
});
