import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const execFileAsync = promisify(execFile);
const PORT = Number(process.env.PORT || 4310);

async function checkHttp(url) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

async function checkBinary(bin) {
  try {
    await execFileAsync(bin, ['-h']);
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
  });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

async function decodeImageBuffer(imageUrl) {
  if (imageUrl.startsWith('data:')) {
    const base64 = imageUrl.split(',')[1] || '';
    return Buffer.from(base64, 'base64');
  }
  const imgRes = await fetch(imageUrl);
  return Buffer.from(await imgRes.arrayBuffer());
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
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
        checkBinary('ffmpeg'),
      ]);
      return sendJson(res, 200, {
        online: true,
        services: { ollama, comfyui, localAudio, upscayl, ffmpeg },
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

    // 3. Local ComfyUI Health-Checked Image Generation Dispatch
    if (req.method === 'POST' && url.pathname === '/api/image/generate') {
      const { comfyUiUrl = 'http://localhost:8188' } = await readBody(req);
      const alive = await checkHttp(`${comfyUiUrl}/system_stats`);
      if (!alive) {
        return sendJson(res, 503, { error: 'ComfyUI is not running at ' + comfyUiUrl });
      }
      return sendJson(res, 501, {
        error: 'ComfyUI detected! Load a Flux/SDXL API workflow JSON in ComfyUI to enable direct local generation.',
      });
    }

    // 4. Local Upscayl-NCNN (Real-ESRGAN Vulkan — works on Intel Arc, NVIDIA, AMD!)
    if (req.method === 'POST' && url.pathname === '/api/upscayl') {
      const { imageUrl, binaryPath = 'upscayl-bin', model = 'realesrgan-x4plus' } =
        await readBody(req);
      if (!imageUrl) return sendJson(res, 400, { error: 'imageUrl is required' });

      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'creatorx-upscayl-'));
      const inputPath = path.join(tmpDir, 'input.png');
      const outputPath = path.join(tmpDir, 'output.png');

      const buf = await decodeImageBuffer(imageUrl);
      await fs.writeFile(inputPath, buf);

      await execFileAsync(binaryPath, ['-i', inputPath, '-o', outputPath, '-n', model]);
      const outBuf = await fs.readFile(outputPath);
      const dataUrl = `data:image/png;base64,${outBuf.toString('base64')}`;

      await fs.rm(tmpDir, { recursive: true, force: true });
      return sendJson(res, 200, { upscaledUrl: dataUrl, engine: `upscayl-ncnn (${model})` });
    }

    sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Bridge error' });
  }
});

server.listen(PORT, () => {
  console.log(`[Creator X Local Bridge] Running on http://localhost:${PORT}`);
  console.log('  - Ready to orchestrate Ollama, ComfyUI, Upscayl-NCNN (Vulkan), Local Audio & FFmpeg');
});
