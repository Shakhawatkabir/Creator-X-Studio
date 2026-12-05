# Desktop App Packaging & Local AI Setup (Intel Arc / NVIDIA / AMD)

## 1. Instant 1-Click Launch on Windows (No Electron Install Needed)
Double-click **`Launch-Creator-X-Studio.bat`** in the project root. It automatically:
1. Starts the **Creator X Local Bridge** (`node server/index.mjs` on port `4310`).
2. Starts the Studio UI on `http://localhost:5173` and opens it in your browser.

## 2. Optional Standalone `.exe` Desktop App (Electron — Upscayl Pattern)
To run Creator X Studio as a native desktop window (with Local Bridge auto-started inside):
```powershell
npm.cmd install -D electron electron-builder
npx.cmd vite build --mode electron
npx.cmd electron electron/main.cjs
```
*(Electron is intentionally kept out of `package.json` dependencies so Vercel web deployments stay lightweight and build in ~2.5s.)*

## 3. Free Local AI Backends Supported by `server/index.mjs`
| Service | Default Endpoint / Binary | What It Powers |
|---|---|---|
| **Ollama** | `http://localhost:11434` | Local LLM brainstorming, scriptwriting & AI chat bar |
| **ComfyUI** | `http://localhost:8188` | Real local txt2img image generation (auto-discovers `.safetensors` checkpoints!) |
| **Upscayl-NCNN** | `upscayl-bin` (Vulkan) | Native 4x GPU upscaling — runs fast on **Intel Arc A770**, NVIDIA, and AMD |
| **Local WAV TTS** | `http://localhost:8000` or Windows SAPI | Generates genuine downloadable `.wav` voiceovers (works out-of-the-box on Windows!) |
| **FFmpeg** | `ffmpeg` in PATH | Transcodes Deliver exports into native **H.264 `.mp4`**, **H.265 `.mp4`**, or **ProRes `.mov`** |
