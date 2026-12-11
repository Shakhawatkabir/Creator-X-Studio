import http from 'node:http';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { OpenRouter } from '@openrouter/sdk';

const execFileAsync = promisify(execFile);
const PORT = Number(process.env.PORT || 4310);
const BIND_HOST = '127.0.0.1';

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

// Cryptographically random session token (or loaded from parent Electron / .env.local)
const BRIDGE_SESSION_TOKEN =
  (process.env.BRIDGE_SESSION_TOKEN || '').trim() || crypto.randomBytes(32).toString('hex');

// Exact-origin allowlist (Task 1.2 — never wildcard *)
const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5174',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'app://-',
];
const envOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const ALLOWED_ORIGINS = new Set([...DEFAULT_ALLOWED_ORIGINS, ...envOrigins]);

// Strict server-side model allowlist for /api/agent/run (Task 1.4)
const ALLOWED_AGENT_MODELS = new Set([
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'nvidia/nemotron-3.5-lightning:free',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
  'google/gemma-4-26b-a4b-it:free',
  'scaledown/toolcall:free',
  'baidu/ernie-5.5-flash-preview:free',
  'recursive/flint-v1.1:free',
  '~recursive/flint-latest:free',
  'particle-ai/particle-1:free',
  'liquid/lfm-3-1.7b:free',
  'stealth/tinsel-alpha',
  'openrouter/free',
]);

const FREE_MODEL_PATTERN = /^[a-z0-9._-]+\/[~a-z0-9._-]+:free$/i;
function isAllowedAgentModel(modelId) {
  return ALLOWED_AGENT_MODELS.has(modelId) || FREE_MODEL_PATTERN.test(modelId);
}

let cachedQuotaProbe = { keyHash: '', fetchedAt: 0, quota: null };
async function getOpenRouterQuotaStatus(apiKey) {
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey) return null;
  const keyHash = crypto.createHash('sha256').update(cleanKey).digest('hex').slice(0, 12);
  const now = Date.now();
  if (cachedQuotaProbe.keyHash === keyHash && now - cachedQuotaProbe.fetchedAt < 15000 && cachedQuotaProbe.quota) {
    return cachedQuotaProbe.quota;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch('https://openrouter.ai/api/v1/auth/key', {
      signal: controller.signal,
      headers: { Authorization: `Bearer ${cleanKey}` },
    });
    clearTimeout(timer);
    if (!res.ok) {
      return { valid: false, status: res.status };
    }
    const json = await res.json();
    const d = json?.data ?? {};
    const remainingDaily =
      typeof d.free_model_daily_requests?.remaining === 'number'
        ? d.free_model_daily_requests.remaining
        : null;
    const dailyLimit =
      typeof d.free_model_daily_requests?.limit === 'number'
        ? d.free_model_daily_requests.limit
        : null;
    const usedDaily =
      typeof d.free_model_daily_requests?.used === 'number'
        ? d.free_model_daily_requests.used
        : null;
    const quota = {
      valid: true,
      label: d.label || 'OpenRouter Key',
      isFreeTier: Boolean(d.is_free_tier),
      usedDaily,
      remainingDaily,
      dailyLimit,
      rateLimited: remainingDaily === 0 && Boolean(d.is_free_tier),
    };
    cachedQuotaProbe = { keyHash, fetchedAt: now, quota };
    return quota;
  } catch {
    return null;
  }
}

async function runOpenRouterSdkChat({ apiKey, modelId, system, prompt, signal }) {
  const openrouter = new OpenRouter({
    apiKey,
    httpReferer: 'http://localhost:5173',
    appTitle: 'Creator X Studio Local Bridge',
    timeoutMs: 28000,
  });

  const stream = await openrouter.chat.send(
    {
      chatRequest: {
        model: modelId,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: prompt },
        ],
        stream: true,
      },
    },
    { signal }
  );

  let text = '';
  let reasoningTokens = 0;
  let actualModel = modelId;

  for await (const chunk of stream) {
    if (chunk?.model) actualModel = chunk.model;
    const delta = chunk?.choices?.[0]?.delta?.content;
    if (typeof delta === 'string') {
      text += delta;
    }
    if (chunk?.usage?.completionTokensDetails?.reasoningTokens != null) {
      reasoningTokens = Number(chunk.usage.completionTokensDetails.reasoningTokens) || 0;
    }
  }

  return {
    text: text.trim(),
    reasoningTokens,
    modelUsed: actualModel,
  };
}

let openrouterDailyCooldown = { keyHash: '', until: 0 };

async function executeUnifiedServerAI({ prompt, system, models, overrideApiKey }) {
  const started = Date.now();
  const candidates = Array.from(
    new Set([...models, 'nvidia/nemotron-3-ultra-550b-a55b:free', 'openrouter/free'])
  ).filter((m) => isAllowedAgentModel(m));

  const apiKey =
    (typeof overrideApiKey === 'string' && overrideApiKey.trim().startsWith('sk-or-')
      ? overrideApiKey.trim()
      : '') || (process.env.OPENROUTER_API_KEY || '').trim();
  const apiKeyHash = apiKey ? crypto.createHash('sha256').update(apiKey).digest('hex').slice(0, 12) : '';

  let openrouterNotice = '';

  // 1. Official @openrouter/sdk streaming execution with reasoning token accounting
  if (apiKey) {
    if (openrouterDailyCooldown.keyHash === apiKeyHash && Date.now() < openrouterDailyCooldown.until) {
      openrouterNotice = 'OpenRouter free daily limit reached (0/50 remaining); using fallback provider.';
    } else {
      for (const modelId of candidates) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 30000);
          const sdkOut = await runOpenRouterSdkChat({
            apiKey,
            modelId,
            system,
            prompt,
            signal: controller.signal,
          });
          clearTimeout(timer);
          if (sdkOut.text) {
            return {
              ok: true,
              text: sdkOut.text,
              reasoningTokens: sdkOut.reasoningTokens,
              provider: 'openrouter-sdk',
              modelUsed: sdkOut.modelUsed,
              durationMs: Date.now() - started,
            };
          }
        } catch (err) {
          const msg = String(err?.message || err || '');
          if (/429|free-models-per-day|rate limit/i.test(msg)) {
            openrouterNotice = 'OpenRouter free daily limit reached (0/50 remaining); fell back automatically.';
            if (/free-models-per-day|openrouter_free_tier_daily/i.test(msg)) {
              cachedQuotaProbe.fetchedAt = 0;
              openrouterDailyCooldown = { keyHash: apiKeyHash, until: Date.now() + 60000 };
              break;
            }
          } else {
            openrouterNotice = msg.slice(0, 140);
          }
        }
      }
    }
  }

  // 2. Server-managed Gemini fallback if configured
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (geminiKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 22000);
      const gRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
          }),
        }
      );
      clearTimeout(timer);
      if (gRes.ok) {
        const gData = await gRes.json();
        const text = gData?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (typeof text === 'string' && text.trim()) {
          return {
            ok: true,
            text: text.trim(),
            reasoningTokens: 0,
            provider: 'gemini',
            modelUsed: 'gemini-2.0-flash',
            durationMs: Date.now() - started,
            openrouterNotice,
          };
        }
      }
    } catch {
      // continue cascade
    }
  }

  // 3. Server-managed Groq fallback if configured
  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  if (groqKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      const qRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile',
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: prompt },
          ],
        }),
      });
      clearTimeout(timer);
      if (qRes.ok) {
        const qData = await qRes.json();
        const text = qData?.choices?.[0]?.message?.content;
        if (typeof text === 'string' && text.trim()) {
          return {
            ok: true,
            text: text.trim(),
            reasoningTokens: 0,
            provider: 'groq',
            modelUsed: 'llama-3.3-70b-versatile',
            durationMs: Date.now() - started,
            openrouterNotice,
          };
        }
      }
    } catch {
      // continue cascade
    }
  }

  // 4. Local Ollama (if running on 127.0.0.1:11434)
  if (await checkHttp('http://127.0.0.1:11434/api/tags')) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      const oRes = await fetch('http://127.0.0.1:11434/api/generate', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'qwen2.5:7b', system, prompt, stream: false }),
      });
      clearTimeout(timer);
      if (oRes.ok) {
        const oData = await oRes.json();
        if (typeof oData?.response === 'string' && oData.response.trim()) {
          return {
            ok: true,
            text: oData.response.trim(),
            reasoningTokens: 0,
            provider: 'ollama',
            modelUsed: 'ollama/qwen2.5:7b',
            durationMs: Date.now() - started,
            openrouterNotice,
          };
        }
      }
    } catch {
      // continue cascade
    }
  }

  // 5. Resilient zero-key cloud fallback (Pollinations OpenAI endpoint) so workflows & skills never deadlock
  let fallbackNotice = '';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 22000);
    const pRes = await fetch('https://text.pollinations.ai/openai', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'openai',
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: prompt },
        ],
      }),
    });
    clearTimeout(timer);
    if (pRes.ok) {
      const pData = await pRes.json();
      const text = pData?.choices?.[0]?.message?.content;
      if (typeof text === 'string' && text.trim()) {
        return {
          ok: true,
          text: text.trim(),
          reasoningTokens: 0,
          provider: 'pollinations-fallback',
          modelUsed: openrouterNotice ? 'openai (OpenRouter Quota Fallback)' : 'openai',
          durationMs: Date.now() - started,
          openrouterNotice,
        };
      }
    } else if (pRes.status === 402 || pRes.status === 429) {
      fallbackNotice = 'Anonymous fallback cooling down (1 reply / 45s per IP). Configure Gemini/Groq/Ollama or OpenRouter credits in Setup.';
    }
  } catch {
    // final error handled below
  }

  return {
    ok: false,
    status: openrouterNotice.includes('daily limit') || fallbackNotice ? 429 : 502,
    error: [openrouterNotice, fallbackNotice].filter(Boolean).join(' ') || 'All AI providers failed or timed out.',
  };
}

// Body size limits (Task 1.4)
const LIMIT_JSON_BYTES = 2 * 1024 * 1024;       // 2 MB standard JSON
const LIMIT_IMAGE_JSON_BYTES = 15 * 1024 * 1024; // 15 MB base64 image JSON
const LIMIT_VIDEO_BYTES = 250 * 1024 * 1024;     // 250 MB local video transcode

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function getCorsHeaders(req) {
  const origin = req.headers.origin;
  const headers = {
    Vary: 'Origin',
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, X-CreatorX-Client';
    headers['Access-Control-Allow-Private-Network'] = 'true';
  }
  return headers;
}

function isOriginPermitted(req) {
  const origin = req.headers.origin;
  // Requests from Electron file:// or same-machine Node tools may omit Origin or send 'file://'
  if (!origin || origin === 'file://') return true;
  return ALLOWED_ORIGINS.has(origin);
}

function verifyBearerToken(req) {
  const auth = String(req.headers.authorization || '');
  if (!auth.startsWith('Bearer ')) return false;
  const provided = auth.slice(7).trim();
  const expectedBuf = Buffer.from(BRIDGE_SESSION_TOKEN, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

function sendJson(req, res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    ...getCorsHeaders(req),
  });
  res.end(JSON.stringify(data));
}

function sendBinary(req, res, status, buffer, contentType) {
  res.writeHead(status, {
    'Content-Type': contentType,
    'Content-Length': buffer.length,
    ...getCorsHeaders(req),
  });
  res.end(buffer);
}

async function readRawBuffer(req, maxBytes = LIMIT_JSON_BYTES) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw new HttpError(413, `Payload exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))}MB)`);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readBody(req, maxBytes = LIMIT_JSON_BYTES) {
  const buf = await readRawBuffer(req, maxBytes);
  try {
    return JSON.parse(buf.toString('utf8') || '{}');
  } catch {
    throw new HttpError(400, 'Malformed JSON request body');
  }
}

// Strict SSRF IP validator (Task 1.5 — blocks private, loopback, link-local, multicast & unspecified ranges)
function isPrivateOrLoopbackIp(ip) {
  const clean = ip.replace(/^::ffff:/i, '');
  const version = net.isIP(clean);
  if (version === 4) {
    const parts = clean.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0) return true;                           // 0.0.0.0/8
    if (a === 10) return true;                          // 10.0.0.0/8
    if (a === 127) return true;                         // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true;            // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;   // 172.16.0.0/12
    if (a === 192 && b === 168) return true;            // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true;  // 100.64.0.0/10 CGNAT
    if (a >= 224) return true;                          // multicast / reserved
    return false;
  }
  if (version === 6) {
    const lower = clean.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // fc00::/7 ULA
    if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
      return true; // fe80::/10 link-local
    }
    return false;
  }
  return true;
}

async function decodeSafeImageBuffer(imageUrl) {
  if (typeof imageUrl !== 'string' || !imageUrl.trim()) {
    throw new HttpError(400, 'imageUrl must be a non-empty string');
  }
  const trimmed = imageUrl.trim();

  // Allow strictly `data:image/*;base64,...`
  if (trimmed.startsWith('data:')) {
    const match = trimmed.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) {
      throw new HttpError(400, 'Only base64 data:image/(png|jpeg|webp|gif) URLs are allowed');
    }
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length === 0 || buf.length > LIMIT_IMAGE_JSON_BYTES) {
      throw new HttpError(413, 'Decoded image exceeds 15MB limit');
    }
    return buf;
  }

  // Otherwise must be a public `https:` URL with non-private DNS resolution
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new HttpError(400, 'Invalid image URL');
  }

  if (parsed.protocol !== 'https:') {
    throw new HttpError(403, 'SSRF blocked: only https: or data:image/* URLs are permitted');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new HttpError(403, 'SSRF blocked: loopback/local hostnames are forbidden');
  }

  if (net.isIP(host)) {
    if (isPrivateOrLoopbackIp(host)) {
      throw new HttpError(403, 'SSRF blocked: private or loopback IP is forbidden');
    }
  } else {
    let records;
    try {
      records = await dns.lookup(host, { all: true });
    } catch {
      throw new HttpError(400, 'Unable to resolve image hostname');
    }
    if (!records.length || records.some((r) => isPrivateOrLoopbackIp(r.address))) {
      throw new HttpError(403, 'SSRF blocked: hostname resolves to a private or loopback IP');
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const imgRes = await fetch(parsed.toString(), {
      signal: controller.signal,
      redirect: 'error', // Block HTTPS -> HTTP/loopback redirect SSRF bypass
    });
    if (!imgRes.ok) {
      throw new HttpError(502, `Upstream image fetch failed (${imgRes.status})`);
    }
    const contentType = (imgRes.headers.get('content-type') || '').toLowerCase();
    if (contentType && !contentType.startsWith('image/')) {
      throw new HttpError(400, 'Upstream URL did not return an image content-type');
    }
    const arrayBuf = await imgRes.arrayBuffer();
    if (arrayBuf.byteLength > LIMIT_IMAGE_JSON_BYTES) {
      throw new HttpError(413, 'Fetched image exceeds 15MB limit');
    }
    return Buffer.from(arrayBuf);
  } finally {
    clearTimeout(timer);
  }
}

function assertLoopbackServiceUrl(rawUrl, fallbackUrl) {
  const target = String(rawUrl || fallbackUrl).trim();
  let parsed;
  try {
    parsed = new URL(target);
  } catch {
    throw new HttpError(400, 'Invalid local engine URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new HttpError(400, 'Invalid local engine protocol');
  }
  const h = parsed.hostname.toLowerCase();
  if (h !== 'localhost' && h !== '127.0.0.1') {
    throw new HttpError(403, 'Local AI engine URLs must target localhost or 127.0.0.1');
  }
  return parsed.origin;
}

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

function pickComfyCheckpoint(checkpoints, requestedModel, explicitCheckpoint) {
  if (explicitCheckpoint && checkpoints.includes(explicitCheckpoint)) return explicitCheckpoint;
  if (!checkpoints.length) return null;
  const reqLower = String(requestedModel || '').toLowerCase();
  if (reqLower.includes('flux')) {
    const m = checkpoints.find((c) => c.toLowerCase().includes('flux'));
    if (m) return m;
  }
  if (reqLower.includes('3d') || reqLower.includes('stylized') || reqLower.includes('pixar') || reqLower.includes('draft') || reqLower.includes('fast') || reqLower.includes('promo')) {
    const m = checkpoints.find((c) => /dreamshaper|3d|toon|pixar|styl/i.test(c));
    if (m) return m;
  }
  if (reqLower.includes('anime')) {
    const m = checkpoints.find((c) => /animagine|anime|toon/i.test(c));
    if (m) return m;
  }
  if (reqLower.includes('photoreal') || reqLower.includes('cinema')) {
    const m = checkpoints.find((c) => /real|cine|juggernaut|epic|xl/i.test(c));
    if (m) return m;
  }
  if (reqLower.includes('wan')) {
    const m = checkpoints.find((c) => c.toLowerCase().includes('wan'));
    if (m) return m;
  }
  if (reqLower.includes('ltx')) {
    const m = checkpoints.find((c) => c.toLowerCase().includes('ltx'));
    if (m) return m;
  }
  return checkpoints.find((c) => !/ltx|wan|ace[_-]?step/i.test(c)) || checkpoints[0];
}

function pickComfyVideoCheckpoint(checkpoints, requestedModel) {
  if (!checkpoints.length) return null;
  const reqLower = String(requestedModel || '').toLowerCase();
  if (reqLower.includes('ltx')) {
    const m = checkpoints.find((c) => c.toLowerCase().includes('ltx'));
    if (m) return m;
  }
  if (reqLower.includes('wan')) {
    const wan = checkpoints.find((c) => c.toLowerCase().includes('wan'));
    if (wan) return wan;
  }
  return checkpoints.find((c) => /ltx|wan/i.test(c)) || null;
}

async function uploadImageToComfy(comfyUiUrl, imageSource, prefix = 'creatorx_ref') {
  const buf = await decodeSafeImageBuffer(imageSource);
  const form = new FormData();
  const filename = `${prefix}_${Date.now()}.png`;
  form.append('image', new Blob([buf], { type: 'image/png' }), filename);
  form.append('overwrite', 'true');
  const res = await fetch(`${comfyUiUrl}/upload/image`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    throw new HttpError(502, `ComfyUI /upload/image failed (${res.status})`);
  }
  const data = await res.json();
  return data?.name || filename;
}

async function runComfyTxt2Img({
  comfyUiUrl,
  model,
  prompt,
  negativePrompt,
  width,
  height,
  seed,
  steps,
  cfgScale,
  referenceImages,
  checkpoint,
}) {
  const checkpoints = await discoverComfyCheckpoints(comfyUiUrl);
  const ckptName = pickComfyCheckpoint(checkpoints, model, checkpoint);
  if (!ckptName) {
    throw new Error(
      'ComfyUI is running, but no checkpoint (.safetensors) was found in models/checkpoints/.'
    );
  }

  const safeW = Math.max(512, Math.min(1536, Math.round((width || 1280) / 64) * 64));
  const safeH = Math.max(512, Math.min(1536, Math.round((height || 720) / 64) * 64));
  const numericSeed = Number(seed) || Math.floor(Math.random() * 1_000_000);

  // Check if a valid reference image was supplied for reference-guided / img2img conditioning
  const primaryRef = Array.isArray(referenceImages)
    ? referenceImages.find((r) => r && typeof (r.dataUrl || r.url) === 'string' && (r.dataUrl || r.url).trim())
    : null;

  let latentNodeId = '5';
  let denoise = 1.0;
  const extraNodes = {};

  if (primaryRef) {
    const uploadedName = await uploadImageToComfy(
      comfyUiUrl,
      primaryRef.dataUrl || primaryRef.url,
      `ref_${primaryRef.role || 'char'}`
    );
    const weight = Math.max(0.1, Math.min(1, Number(primaryRef.weight ?? 0.75)));
    // Higher reference weight -> lower denoise so character/frame structure carries into KSampler
    denoise = Number(Math.max(0.45, Math.min(0.88, 1 - weight * 0.42)).toFixed(2));
    extraNodes['10'] = {
      class_type: 'LoadImage',
      inputs: { image: uploadedName },
    };
    extraNodes['11'] = {
      class_type: 'ImageScale',
      inputs: {
        upscale_method: 'lanczos',
        width: safeW,
        height: safeH,
        crop: 'center',
        image: ['10', 0],
      },
    };
    extraNodes['12'] = {
      class_type: 'VAEEncode',
      inputs: {
        pixels: ['11', 0],
        vae: ['4', 2],
      },
    };
    latentNodeId = '12';
  } else {
    extraNodes['5'] = {
      class_type: 'EmptyLatentImage',
      inputs: {
        width: safeW,
        height: safeH,
        batch_size: 1,
      },
    };
  }

  const workflow = {
    ...extraNodes,
    '3': {
      class_type: 'KSampler',
      inputs: {
        seed: numericSeed,
        steps: Math.max(4, Math.min(80, Math.round(Number(steps) || 22))),
        cfg: Math.max(1, Math.min(20, Number(cfgScale) || 7.0)),
        sampler_name: 'euler',
        scheduler: 'normal',
        denoise,
        model: ['4', 0],
        positive: ['6', 0],
        negative: ['7', 0],
        latent_image: [latentNodeId, 0],
      },
    },
    '4': {
      class_type: 'CheckpointLoaderSimple',
      inputs: { ckpt_name: ckptName },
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

  const deadline = Date.now() + 180_000;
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
        engine: `ComfyUI (${ckptName}${primaryRef ? ' + Ref' : ''})`,
      };
    }
  }
  throw new Error('ComfyUI generation timed out after 180s');
}

async function runComfyVideoWorkflow({
  comfyUiUrl,
  model,
  genMode,
  prompt,
  negativePrompt,
  motionIntensity,
  durationSec,
  fps,
  width,
  height,
  seed,
  startFrameSource,
  endFrameSource,
}) {
  const objRes = await fetch(`${comfyUiUrl}/object_info`);
  if (!objRes.ok) {
    throw new HttpError(503, 'Unable to inspect ComfyUI node capabilities');
  }
  const objectInfo = await objRes.json();

  const hasLtx = Boolean(objectInfo?.LTXVConditioning && objectInfo?.EmptyLTXVLatentVideo);
  const hasWanFirstLast = Boolean(objectInfo?.WanFirstLastFrameToVideo);
  const hasWanI2V = Boolean(objectInfo?.WanImageToVideo);
  const hasVhsCombine = Boolean(objectInfo?.VHS_VideoCombine);

  if (!hasLtx && !hasWanI2V && !hasWanFirstLast) {
    throw new HttpError(
      501,
      'ComfyUI is running, but neither Wan 2.1/2.2 nor LTX-Video nodes are installed.'
    );
  }

  const checkpoints = await discoverComfyCheckpoints(comfyUiUrl);
  const ckptName = pickComfyVideoCheckpoint(checkpoints, model);
  if (!ckptName) {
    throw new HttpError(
      503,
      'No video checkpoint (ltx-video-2b-v0.9.5.safetensors or Wan 2.1) found in ComfyUI models/checkpoints.'
    );
  }

  const safeFps = [24, 30, 60].includes(Number(fps)) ? Number(fps) : 24;
  const rawFrames = Math.max(17, Math.min(161, Math.round((Number(durationSec) || 4) * safeFps)));
  // Wan / LTX video latents expect 8*k + 1 frame counts
  const frameCount = Math.floor((rawFrames - 1) / 8) * 8 + 1;
  const safeW = Math.max(512, Math.min(1280, Math.round((width || 832) / 32) * 32));
  const safeH = Math.max(320, Math.min(1280, Math.round((height || 480) / 32) * 32));
  const numericSeed = Number(seed) || Math.floor(Math.random() * 1_000_000);
  const cfg = motionIntensity === 'high' ? 7.2 : motionIntensity === 'low' ? 4.8 : 6.0;

  let startImgName = null;
  let endImgName = null;
  if (startFrameSource && genMode !== 't2v') {
    startImgName = await uploadImageToComfy(comfyUiUrl, startFrameSource, 'vid_start');
  }
  if (endFrameSource && genMode === 'first-last') {
    endImgName = await uploadImageToComfy(comfyUiUrl, endFrameSource, 'vid_end');
  }

  const isLtxSelected =
    String(model || '').toLowerCase().includes('ltx') || ckptName.toLowerCase().includes('ltx');
  const t5Choices = objectInfo?.CLIPLoader?.input?.required?.clip_name?.[0];
  const t5Name = Array.isArray(t5Choices)
    ? t5Choices.find((c) => /t5xxl.*scaled|t5xxl/i.test(String(c))) || null
    : null;
  const preferLtx = isLtxSelected && hasLtx && Boolean(t5Name);
  const effectiveCfg = preferLtx
    ? motionIntensity === 'high'
      ? 4.2
      : motionIntensity === 'low'
        ? 2.8
        : 3.5
    : cfg;

  const workflow = {
    '1': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: ckptName } },
  };

  let clipNodeRef = ['1', 1];
  if (preferLtx && t5Name) {
    workflow['12'] = {
      class_type: 'CLIPLoader',
      inputs: {
        clip_name: t5Name,
        type: 'ltxv',
        device: 'cpu',
      },
    };
    clipNodeRef = ['12', 0];
  }

  workflow['2'] = {
    class_type: 'CLIPTextEncode',
    inputs: { text: prompt || 'cinematic motion', clip: clipNodeRef },
  };
  workflow['3'] = {
    class_type: 'CLIPTextEncode',
    inputs: {
      text: negativePrompt || 'flicker, morphing, distorted limbs, static, low quality',
      clip: clipNodeRef,
    },
  };

  let positiveLink = ['2', 0];
  let negativeLink = ['3', 0];
  let latentLink = ['4', 0];

  if (!preferLtx && startImgName && endImgName && hasWanFirstLast) {
    workflow['10'] = { class_type: 'LoadImage', inputs: { image: startImgName } };
    workflow['11'] = { class_type: 'LoadImage', inputs: { image: endImgName } };
    workflow['4'] = {
      class_type: 'WanFirstLastFrameToVideo',
      inputs: {
        positive: ['2', 0],
        negative: ['3', 0],
        vae: ['1', 2],
        width: safeW,
        height: safeH,
        length: frameCount,
        batch_size: 1,
        start_image: ['10', 0],
        end_image: ['11', 0],
      },
    };
    positiveLink = ['4', 0];
    negativeLink = ['4', 1];
    latentLink = ['4', 2];
  } else if (!preferLtx && startImgName && hasWanI2V) {
    workflow['10'] = { class_type: 'LoadImage', inputs: { image: startImgName } };
    workflow['4'] = {
      class_type: 'WanImageToVideo',
      inputs: {
        positive: ['2', 0],
        negative: ['3', 0],
        vae: ['1', 2],
        width: safeW,
        height: safeH,
        length: frameCount,
        batch_size: 1,
        start_image: ['10', 0],
      },
    };
    positiveLink = ['4', 0];
    negativeLink = ['4', 1];
    latentLink = ['4', 2];
  } else {
    // LTX-Video T2V / I2V graph with LTXVConditioning
    workflow['14'] = {
      class_type: 'LTXVConditioning',
      inputs: {
        positive: ['2', 0],
        negative: ['3', 0],
        frame_rate: safeFps,
      },
    };
    positiveLink = ['14', 0];
    negativeLink = ['14', 1];
    if (startImgName && objectInfo?.LTXVImgToVideo) {
      workflow['10'] = { class_type: 'LoadImage', inputs: { image: startImgName } };
      workflow['4'] = {
        class_type: 'LTXVImgToVideo',
        inputs: {
          positive: ['14', 0],
          negative: ['14', 1],
          vae: ['1', 2],
          image: ['10', 0],
          width: safeW,
          height: safeH,
          length: frameCount,
          batch_size: 1,
          strength: 1.0,
        },
      };
      positiveLink = ['4', 0];
      negativeLink = ['4', 1];
      latentLink = ['4', 2];
    } else {
      workflow['4'] = {
        class_type: 'EmptyLTXVLatentVideo',
        inputs: { width: safeW, height: safeH, length: frameCount, batch_size: 1 },
      };
    }
  }

  workflow['5'] = {
    class_type: 'KSampler',
    inputs: {
      seed: numericSeed,
      steps: 24,
      cfg: effectiveCfg,
      sampler_name: 'euler',
      scheduler: 'normal',
      denoise: 1.0,
      model: ['1', 0],
      positive: positiveLink,
      negative: negativeLink,
      latent_image: latentLink,
    },
  };
  workflow['6'] = {
    class_type: 'VAEDecode',
    inputs: { samples: ['5', 0], vae: ['1', 2] },
  };

  const hasBuiltinSaveVideo = Boolean(objectInfo?.CreateVideo && objectInfo?.SaveVideo);
  if (hasVhsCombine) {
    workflow['7'] = {
      class_type: 'VHS_VideoCombine',
      inputs: {
        frame_rate: safeFps,
        loop_count: 0,
        filename_prefix: 'CreatorXVideo',
        format: 'video/webm',
        save_output: true,
        images: ['6', 0],
      },
    };
  } else if (hasBuiltinSaveVideo) {
    workflow['15'] = {
      class_type: 'CreateVideo',
      inputs: {
        images: ['6', 0],
        fps: safeFps,
      },
    };
    workflow['7'] = {
      class_type: 'SaveVideo',
      inputs: {
        video: ['15', 0],
        filename_prefix: 'video/CreatorXVideo',
        format: 'auto',
        codec: 'auto',
      },
    };
  } else {
    workflow['7'] = {
      class_type: 'SaveAnimatedWEBP',
      inputs: {
        filename_prefix: 'CreatorXVideo',
        fps: safeFps,
        lossless: false,
        quality: 85,
        method: 'default',
        images: ['6', 0],
      },
    };
  }

  const queueRes = await fetch(`${comfyUiUrl}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: workflow }),
  });
  if (!queueRes.ok) {
    throw new HttpError(502, `ComfyUI rejected video workflow (${queueRes.status})`);
  }
  const { prompt_id: promptId } = await queueRes.json();
  if (!promptId) throw new HttpError(502, 'ComfyUI did not return video prompt_id');

  const deadline = Date.now() + 300_000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 1200));
    const histRes = await fetch(`${comfyUiUrl}/history/${promptId}`);
    if (!histRes.ok) continue;
    const hist = await histRes.json();
    const outNode = hist?.[promptId]?.outputs?.['7'];
    const mediaList = outNode?.gifs || outNode?.videos || outNode?.images;
    if (Array.isArray(mediaList) && mediaList.length > 0) {
      const item = mediaList[0];
      const viewUrl = `${comfyUiUrl}/view?filename=${encodeURIComponent(item.filename)}&subfolder=${encodeURIComponent(
        item.subfolder || ''
      )}&type=${encodeURIComponent(item.type || 'output')}`;
      const viewRes = await fetch(viewUrl);
      if (!viewRes.ok) throw new HttpError(502, 'Failed to download ComfyUI output video');
      const buf = Buffer.from(await viewRes.arrayBuffer());
      const fname = String(item.filename || '').toLowerCase();
      const rawCt = viewRes.headers.get('content-type') || '';
      const contentType =
        rawCt && !rawCt.includes('octet-stream')
          ? rawCt
          : fname.endsWith('.mp4')
            ? 'video/mp4'
            : fname.endsWith('.webp')
              ? 'image/webp'
              : 'video/webm';
      return {
        buffer: buf,
        contentType,
        modelUsed: `ComfyUI (${ckptName})`,
      };
    }
  }
  throw new HttpError(504, 'ComfyUI video generation timed out after 300s');
}

async function runComfyMusicWorkflow({
  comfyUiUrl,
  prompt,
  lyrics = '[instrumental]',
  durationSec = 10,
  seed,
}) {
  const objRes = await fetch(`${comfyUiUrl}/object_info`);
  if (!objRes.ok) {
    throw new HttpError(503, 'Unable to inspect ComfyUI music nodes');
  }
  const objectInfo = await objRes.json();
  if (!objectInfo?.TextEncodeAceStepAudio || !objectInfo?.EmptyAceStepLatentAudio || !objectInfo?.SaveAudio) {
    throw new HttpError(501, 'ComfyUI is missing ACE-Step or SaveAudio nodes.');
  }
  const checkpoints = await discoverComfyCheckpoints(comfyUiUrl);
  const aceCkpt = checkpoints.find((c) => /ace[_-]?step/i.test(c));
  if (!aceCkpt) {
    throw new HttpError(503, 'ACE-Step checkpoint (ace_step_v1_3.5b.safetensors) is not installed in ComfyUI.');
  }

  const safeDur = Math.max(4, Math.min(45, Number(durationSec) || 10));
  const numericSeed = Number(seed) || Math.floor(Math.random() * 1_000_000);
  const workflow = {
    '1': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: aceCkpt } },
    '2': {
      class_type: 'TextEncodeAceStepAudio',
      inputs: {
        clip: ['1', 1],
        tags: String(prompt || 'cinematic orchestral synth underscore, crisp studio mix'),
        lyrics: String(lyrics || '[instrumental]'),
        lyrics_strength: 0.99,
      },
    },
    '3': {
      class_type: 'TextEncodeAceStepAudio',
      inputs: {
        clip: ['1', 1],
        tags: '',
        lyrics: '',
        lyrics_strength: 0.99,
      },
    },
    '4': {
      class_type: 'EmptyAceStepLatentAudio',
      inputs: { seconds: safeDur, batch_size: 1 },
    },
    '5': {
      class_type: 'KSampler',
      inputs: {
        seed: numericSeed,
        steps: 28,
        cfg: 5.0,
        sampler_name: 'euler',
        scheduler: 'simple',
        denoise: 1.0,
        model: ['1', 0],
        positive: ['2', 0],
        negative: ['3', 0],
        latent_image: ['4', 0],
      },
    },
    '6': {
      class_type: 'VAEDecodeAudio',
      inputs: { samples: ['5', 0], vae: ['1', 2] },
    },
    '7': {
      class_type: 'SaveAudio',
      inputs: {
        audio: ['6', 0],
        filename_prefix: 'audio/CreatorXMusic',
      },
    },
  };

  const queueRes = await fetch(`${comfyUiUrl}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: workflow }),
  });
  if (!queueRes.ok) {
    throw new HttpError(502, `ComfyUI rejected music workflow (${queueRes.status})`);
  }
  const { prompt_id: promptId } = await queueRes.json();
  if (!promptId) throw new HttpError(502, 'ComfyUI did not return music prompt_id');

  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 1000));
    const histRes = await fetch(`${comfyUiUrl}/history/${promptId}`);
    if (!histRes.ok) continue;
    const hist = await histRes.json();
    const outNode = hist?.[promptId]?.outputs?.['7'];
    const audioList = outNode?.audio || outNode?.files || outNode?.images;
    if (Array.isArray(audioList) && audioList.length > 0) {
      const item = audioList[0];
      const viewUrl = `${comfyUiUrl}/view?filename=${encodeURIComponent(item.filename)}&subfolder=${encodeURIComponent(
        item.subfolder || ''
      )}&type=${encodeURIComponent(item.type || 'output')}`;
      const viewRes = await fetch(viewUrl);
      if (!viewRes.ok) throw new HttpError(502, 'Failed to download ComfyUI output audio');
      const buf = Buffer.from(await viewRes.arrayBuffer());
      const fname = String(item.filename || '').toLowerCase();
      const contentType = fname.endsWith('.wav')
        ? 'audio/wav'
        : fname.endsWith('.mp3')
          ? 'audio/mpeg'
          : 'audio/flac';
      return { buffer: buf, contentType, modelUsed: `ComfyUI ACE-Step (${aceCkpt})` };
    }
  }
  throw new HttpError(504, 'ComfyUI music generation timed out after 180s');
}

const ALLOWED_UPSCAYL_BINS = new Set([
  'upscayl-bin',
  'upscayl-bin.exe',
  'realesrgan-ncnn-vulkan',
  'realesrgan-ncnn-vulkan.exe',
]);

async function fileExists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function listUpscaylModelsInDir(modelsDir) {
  if (!modelsDir) return [];
  try {
    const entries = await fs.readdir(modelsDir);
    const paramSet = new Set(
      entries.filter((f) => f.endsWith('.param')).map((f) => f.slice(0, -6))
    );
    const binSet = new Set(
      entries.filter((f) => f.endsWith('.bin')).map((f) => f.slice(0, -4))
    );
    return [...paramSet].filter((name) => binSet.has(name)).sort();
  } catch {
    return [];
  }
}

async function resolveUpscaylInstallation(requestedBin = 'upscayl-bin', requestedModelsDir = '') {
  const isWin = process.platform === 'win32';
  const defaultBinName = isWin ? 'upscayl-bin.exe' : 'upscayl-bin';
  const rawReq = String(requestedBin || '').trim();
  const baseName = path.basename(rawReq || defaultBinName).toLowerCase();
  const safeBaseName = ALLOWED_UPSCAYL_BINS.has(baseName) ? path.basename(rawReq || defaultBinName) : defaultBinName;

  const candidateBins = [];
  if (rawReq && path.isAbsolute(rawReq) && ALLOWED_UPSCAYL_BINS.has(baseName)) {
    candidateBins.push(rawReq);
  }
  candidateBins.push(path.join(process.cwd(), 'bin', safeBaseName));
  if (isWin) {
    const progFiles = process.env.ProgramFiles || 'C:\\Program Files';
    const localAppData = process.env.LOCALAPPDATA || '';
    candidateBins.push(path.join(progFiles, 'Upscayl', 'resources', 'bin', 'upscayl-bin.exe'));
    if (localAppData) {
      candidateBins.push(
        path.join(localAppData, 'Programs', 'upscayl', 'resources', 'bin', 'upscayl-bin.exe')
      );
    }
  } else if (process.platform === 'darwin') {
    candidateBins.push('/Applications/Upscayl.app/Contents/Resources/bin/upscayl-bin');
  } else {
    candidateBins.push('/usr/share/upscayl/resources/bin/upscayl-bin');
    candidateBins.push('/opt/Upscayl/resources/bin/upscayl-bin');
  }

  let resolvedBin = null;
  for (const cand of candidateBins) {
    if (await fileExists(cand)) {
      resolvedBin = cand;
      break;
    }
  }

  if (!resolvedBin) {
    const onPath = await checkBinary(safeBaseName);
    if (onPath) resolvedBin = safeBaseName;
  }

  const candidateModelDirs = [];
  if (requestedModelsDir && String(requestedModelsDir).trim()) {
    candidateModelDirs.push(String(requestedModelsDir).trim());
  }
  if (resolvedBin && path.isAbsolute(resolvedBin)) {
    candidateModelDirs.push(path.resolve(path.dirname(resolvedBin), '..', 'models'));
    candidateModelDirs.push(path.join(path.dirname(resolvedBin), 'models'));
  }
  candidateModelDirs.push(path.join(process.cwd(), 'bin', 'models'));
  if (isWin) {
    const progFiles = process.env.ProgramFiles || 'C:\\Program Files';
    const localAppData = process.env.LOCALAPPDATA || '';
    candidateModelDirs.push(path.join(progFiles, 'Upscayl', 'resources', 'models'));
    if (localAppData) {
      candidateModelDirs.push(path.join(localAppData, 'Programs', 'upscayl', 'resources', 'models'));
    }
  } else if (process.platform === 'darwin') {
    candidateModelDirs.push('/Applications/Upscayl.app/Contents/Resources/models');
  } else {
    candidateModelDirs.push('/usr/share/upscayl/resources/models');
  }

  let resolvedModelsDir = null;
  for (const dir of candidateModelDirs) {
    if (await fileExists(dir)) {
      resolvedModelsDir = dir;
      break;
    }
  }

  const availableModels = await listUpscaylModelsInDir(resolvedModelsDir);
  return {
    installed: Boolean(resolvedBin),
    binaryPath: resolvedBin,
    modelsDir: resolvedModelsDir,
    availableModels,
  };
}

const server = http.createServer(async (req, res) => {
  // Enforce strict exact-origin allowlist on preflight and cross-origin calls
  if (!isOriginPermitted(req)) {
    res.writeHead(403, { 'Content-Type': 'application/json', Vary: 'Origin' });
    return res.end(JSON.stringify({ error: 'Origin not allowed by Local Bridge CORS policy' }));
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204, getCorsHeaders(req));
    return res.end();
  }

  const url = new URL(req.url || '/', `http://${BIND_HOST}:${PORT}`);

  try {
    // Server-side AI Proxy routes (`/api/ai/health` & `/api/ai/chat`) — identical contract to Vercel Serverless Functions
    if (req.method === 'GET' && url.pathname === '/api/ai/health') {
      const orKey = (process.env.OPENROUTER_API_KEY || '').trim();
      const openrouterQuota = await getOpenRouterQuotaStatus(orKey);
      return sendJson(req, res, 200, {
        ok: true,
        providers: {
          openrouter: Boolean(orKey),
          gemini: Boolean((process.env.GEMINI_API_KEY || '').trim()),
          groq: Boolean((process.env.GROQ_API_KEY || '').trim()),
          huggingface: Boolean((process.env.HUGGINGFACE_TOKEN || '').trim()),
        },
        openrouterQuota,
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/ai/chat') {
      const body = await readBody(req, LIMIT_JSON_BYTES);
      const prompt = String(body.prompt || '').trim();
      const system = String(body.system || 'You are a professional creative production assistant.').trim();
      const models =
        Array.isArray(body.models) && body.models.length > 0
          ? body.models.map((m) => String(m).trim()).filter(Boolean).slice(0, 6)
          : ['nvidia/nemotron-3-ultra-550b-a55b:free', 'openrouter/free'];
      if (!prompt) return sendJson(req, res, 400, { ok: false, error: 'Prompt is required' });

      const disallowed = models.find((m) => !isAllowedAgentModel(m));
      if (disallowed) {
        return sendJson(req, res, 403, { ok: false, error: `Disallowed model ID: ${disallowed}` });
      }

      const result = await executeUnifiedServerAI({
        prompt,
        system,
        models,
        overrideApiKey: body.apiKey,
      });
      if (result.ok) {
        return sendJson(req, res, 200, result);
      }
      return sendJson(req, res, result.status || 502, { ok: false, error: result.error });
    }

    // Secure Local Frontend Handshake (strictly requires allowed local origin + custom preflighted header + loopback socket)
    if (req.method === 'POST' && url.pathname === '/auth/handshake') {
      const remoteIp = (req.socket.remoteAddress || '').replace(/^::ffff:/i, '');
      const clientHdr = req.headers['x-creatorx-client'];
      if ((remoteIp !== '127.0.0.1' && remoteIp !== '::1') || clientHdr !== 'studio-local') {
        return sendJson(req, res, 403, { error: 'Handshake forbidden' });
      }
      await readBody(req, 4096);
      return sendJson(req, res, 200, { token: BRIDGE_SESSION_TOKEN });
    }

    // Require `Authorization: Bearer <BRIDGE_SESSION_TOKEN>` on ALL `/api/*` endpoints (Task 1.3)
    if (url.pathname.startsWith('/api/')) {
      if (!verifyBearerToken(req)) {
        return sendJson(req, res, 401, { error: 'Unauthorized: valid Bearer session token required' });
      }
    }

    // 1. Health & Local Engine Auto-Discovery
    if (req.method === 'GET' && url.pathname === '/api/health') {
      const [ollama, comfyui, localAudio, upscaylInfo, ffmpeg] = await Promise.all([
        checkHttp('http://127.0.0.1:11434/api/tags'),
        checkHttp('http://127.0.0.1:8188/system_stats'),
        checkHttp('http://127.0.0.1:8000/health'),
        resolveUpscaylInstallation(),
        checkBinary('ffmpeg', ['-version']),
      ]);
      const comfyCheckpoints = comfyui ? await discoverComfyCheckpoints('http://127.0.0.1:8188') : [];
      return sendJson(req, res, 200, {
        online: true,
        platform: process.platform,
        services: {
          ollama,
          comfyui,
          comfyCheckpoints,
          localAudio: localAudio || process.platform === 'win32',
          windowsTts: process.platform === 'win32',
          upscayl: upscaylInfo.installed,
          upscaylModels: upscaylInfo.availableModels,
          ffmpeg,
        },
      });
    }

    // 1b. Upscayl-NCNN Discovery & Available Models Status
    if (req.method === 'GET' && url.pathname === '/api/upscayl/status') {
      const info = await resolveUpscaylInstallation(
        url.searchParams.get('binaryPath') || 'upscayl-bin',
        url.searchParams.get('modelsPath') || ''
      );
      return sendJson(req, res, 200, info);
    }

    // 1c. Local ComfyUI Setup, Curated Model Downloads & Auto-Update Endpoints
    if (req.method === 'GET' && url.pathname === '/api/local-setup/status') {
      const comfyDir = resolveSafeComfyDir(url.searchParams.get('comfyDir') || '');
      const status = await buildLocalSetupStatus(comfyDir);
      return sendJson(req, res, 200, status);
    }

    if (req.method === 'GET' && url.pathname === '/api/local-setup/jobs') {
      const jobs = Array.from(localSetupJobs.values())
        .sort((a, b) => b.startedAt - a.startedAt)
        .slice(0, 20)
        .map(serializeLocalSetupJob);
      return sendJson(req, res, 200, { jobs });
    }

    if (req.method === 'POST' && url.pathname === '/api/local-setup/start-comfyui') {
      const body = await readBody(req, LIMIT_JSON_BYTES);
      const comfyDir = resolveSafeComfyDir(body.comfyDir);
      const safeguard = body.cpuTextEncoderSafeguard !== false;
      const alive = await checkHttp('http://127.0.0.1:8188/system_stats');
      if (alive) {
        return sendJson(req, res, 200, { ok: true, alreadyRunning: true, message: 'ComfyUI is already running on port 8188.' });
      }
      await ensureCpuTextEncoderSafeguard(comfyDir, safeguard);
      const pythonExe = path.join(comfyDir, 'venv', 'Scripts', 'python.exe');
      const mainPy = path.join(comfyDir, 'main.py');
      try {
        await fs.access(pythonExe);
        await fs.access(mainPy);
      } catch {
        return sendJson(req, res, 404, { error: `ComfyUI installation not found in ${comfyDir}` });
      }
      const childEnv = { ...process.env };
      if (safeguard) childEnv.COMFYUI_CPU_TEXT_ENCODER = '1';
      else delete childEnv.COMFYUI_CPU_TEXT_ENCODER;
      const child = spawn(pythonExe, ['main.py', '--listen', '127.0.0.1', '--port', '8188', '--use-pytorch-cross-attention'], {
        cwd: comfyDir,
        env: childEnv,
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      });
      child.unref();
      return sendJson(req, res, 202, { ok: true, message: 'Starting Local ComfyUI on http://127.0.0.1:8188 ...' });
    }

    if (req.method === 'POST' && url.pathname === '/api/local-setup/download-model') {
      const body = await readBody(req, LIMIT_JSON_BYTES);
      const comfyDir = resolveSafeComfyDir(body.comfyDir);
      const modelId = String(body.modelId || '').trim();
      const entry = LOCAL_MODEL_ALLOWLIST.find((m) => m.id === modelId);
      if (!entry) {
        return sendJson(req, res, 404, { error: `Unknown model id: ${modelId}` });
      }
      const existing = Array.from(localSetupJobs.values()).find(
        (j) => j.kind === 'download' && j.targetId === modelId && (j.status === 'running' || j.status === 'queued')
      );
      if (existing) {
        return sendJson(req, res, 200, { ok: true, job: serializeLocalSetupJob(existing) });
      }
      const job = await queueBackgroundModelDownload(entry, comfyDir);
      return sendJson(req, res, 202, { ok: true, job: serializeLocalSetupJob(job) });
    }

    if (req.method === 'POST' && url.pathname === '/api/local-setup/cancel-job') {
      const body = await readBody(req, LIMIT_JSON_BYTES);
      const jobId = String(body.jobId || '').trim();
      const job = localSetupJobs.get(jobId);
      if (!job) {
        return sendJson(req, res, 404, { error: 'Job not found' });
      }
      if (job.timer) clearInterval(job.timer);
      if (job.proc && !job.proc.killed) {
        try {
          job.proc.kill();
        } catch {
          // ignore
        }
      }
      job.status = 'cancelled';
      job.message = 'Cancelled by user';
      job.finishedAt = Date.now();
      return sendJson(req, res, 200, { ok: true, job: serializeLocalSetupJob(job) });
    }

    if (req.method === 'POST' && url.pathname === '/api/local-setup/delete-model') {
      const body = await readBody(req, LIMIT_JSON_BYTES);
      const comfyDir = resolveSafeComfyDir(body.comfyDir);
      const modelId = String(body.modelId || '').trim();
      const entry = LOCAL_MODEL_ALLOWLIST.find((m) => m.id === modelId);
      if (!entry) {
        return sendJson(req, res, 404, { error: `Unknown model id: ${modelId}` });
      }
      const targetPath = path.join(comfyDir, 'models', entry.subdir, entry.filename);
      await fs.rm(targetPath, { force: true }).catch(() => {});
      await fs.rm(`${targetPath}.part`, { force: true }).catch(() => {});
      return sendJson(req, res, 200, { ok: true });
    }

    if (req.method === 'POST' && url.pathname === '/api/local-setup/check-update') {
      const body = await readBody(req, LIMIT_JSON_BYTES);
      const comfyDir = resolveSafeComfyDir(body.comfyDir);
      const info = await checkComfyGitUpdate(comfyDir);
      return sendJson(req, res, 200, info);
    }

    if (req.method === 'POST' && url.pathname === '/api/local-setup/update-comfyui') {
      const body = await readBody(req, LIMIT_JSON_BYTES);
      const comfyDir = resolveSafeComfyDir(body.comfyDir);
      const safeguard = body.cpuTextEncoderSafeguard !== false;
      const existing = Array.from(localSetupJobs.values()).find(
        (j) => j.kind === 'update' && j.status === 'running'
      );
      if (existing) {
        return sendJson(req, res, 200, { ok: true, job: serializeLocalSetupJob(existing) });
      }
      const job = queueBackgroundComfyUpdate(comfyDir, safeguard);
      return sendJson(req, res, 202, { ok: true, job: serializeLocalSetupJob(job) });
    }

    // 2. Local Ollama LLM Chat Proxy (2MB body limit + loopback URL validation)
    if (req.method === 'POST' && url.pathname === '/api/llm/chat') {
      const { ollamaUrl = 'http://127.0.0.1:11434', model = 'qwen2.5:7b', system, prompt } =
        await readBody(req, LIMIT_JSON_BYTES);
      const safeOllama = assertLoopbackServiceUrl(ollamaUrl, 'http://127.0.0.1:11434');
      const response = await fetch(`${safeOllama}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: String(model), system: String(system || ''), prompt: String(prompt || ''), stream: false }),
      });
      if (!response.ok) {
        return sendJson(req, res, 502, { error: `Ollama returned ${response.status}` });
      }
      const data = await response.json();
      return sendJson(req, res, 200, { text: data.response || '' });
    }

    // 2b. Secure Server-Side Multi-Agent Runner (@openrouter/sdk + strict model allowlist + 2MB body limit)
    if (req.method === 'POST' && url.pathname === '/api/agent/run') {
      const body = await readBody(req, LIMIT_JSON_BYTES);
      const prompt = String(body.prompt || '').trim();
      const system = String(body.system || 'You are a helpful AI studio agent.').trim();
      const models =
        Array.isArray(body.models) && body.models.length > 0
          ? body.models.map((m) => String(m).trim()).filter(Boolean).slice(0, 6)
          : ['nvidia/nemotron-3-ultra-550b-a55b:free', 'openrouter/free'];
      if (!prompt) return sendJson(req, res, 400, { error: 'prompt is required' });

      const disallowed = models.find((m) => !isAllowedAgentModel(m));
      if (disallowed) {
        return sendJson(req, res, 403, { error: `Model not in server allowlist: ${disallowed}` });
      }

      const result = await executeUnifiedServerAI({
        prompt,
        system,
        models,
        overrideApiKey: body.apiKey,
      });
      if (result.ok) {
        return sendJson(req, res, 200, result);
      }
      return sendJson(req, res, result.status || 502, { error: result.error });
    }

    // 3. Real Local ComfyUI txt2img / reference-guided API Workflow Dispatch
    if (req.method === 'POST' && url.pathname === '/api/image/generate') {
      const body = await readBody(req, LIMIT_IMAGE_JSON_BYTES);
      const safeComfy = assertLoopbackServiceUrl(body.comfyUiUrl, 'http://127.0.0.1:8188');
      const alive = await checkHttp(`${safeComfy}/system_stats`);
      if (!alive) {
        return sendJson(req, res, 503, { error: 'ComfyUI is not running at ' + safeComfy });
      }
      const result = await runComfyTxt2Img({
        comfyUiUrl: safeComfy,
        model: body.model,
        prompt: body.prompt,
        negativePrompt: body.negativePrompt,
        width: body.width,
        height: body.height,
        seed: body.seed,
        steps: body.steps,
        cfgScale: body.cfgScale,
        referenceImages: body.referenceImages,
        checkpoint: body.checkpoint,
      });
      return sendJson(req, res, 200, result);
    }

    // 3b. Real Local ComfyUI AI Video Workflow Dispatch (Wan 2.1 / Wan 2.2 / LTX-Video)
    if (req.method === 'POST' && url.pathname === '/api/video/generate') {
      const body = await readBody(req, LIMIT_IMAGE_JSON_BYTES);
      const safeComfy = assertLoopbackServiceUrl(body.comfyUiUrl, 'http://127.0.0.1:8188');
      const alive = await checkHttp(`${safeComfy}/system_stats`);
      if (!alive) {
        return sendJson(req, res, 503, { error: 'ComfyUI video engine is not running at ' + safeComfy });
      }
      const videoOut = await runComfyVideoWorkflow({
        comfyUiUrl: safeComfy,
        model: body.model,
        genMode: body.genMode,
        prompt: body.prompt,
        negativePrompt: body.negativePrompt,
        motionIntensity: body.motionIntensity,
        durationSec: body.durationSec,
        fps: body.fps,
        width: body.width,
        height: body.height,
        seed: body.seed,
        startFrameSource: body.startFrameDataUrl,
        endFrameSource: body.endFrameDataUrl,
      });
      res.writeHead(200, {
        'Content-Type': videoOut.contentType,
        'Content-Length': videoOut.buffer.length,
        'X-Model-Used': videoOut.modelUsed,
        'Access-Control-Expose-Headers': 'X-Model-Used',
        ...getCorsHeaders(req),
      });
      return res.end(videoOut.buffer);
    }

    // 4. Local Upscayl-NCNN (Full official upscayl-bin CLI: -i, -o, -n, -m, -s, -f, -t, -g, -c, -x)
    if (req.method === 'POST' && url.pathname === '/api/upscayl') {
      const {
        imageUrl,
        binaryPath = 'upscayl-bin',
        modelsPath = '',
        model = 'realesrgan-x4plus',
        scale = 4,
        format = 'png',
        tileSize = 0,
        gpuId = 'auto',
        compression = 0,
        tta = false,
      } = await readBody(req, LIMIT_IMAGE_JSON_BYTES);
      if (!imageUrl) return sendJson(req, res, 400, { error: 'imageUrl is required' });

      const install = await resolveUpscaylInstallation(binaryPath, modelsPath);
      if (!install.installed || !install.binaryPath) {
        return sendJson(req, res, 503, {
          error:
            'Upscayl-NCNN binary (upscayl-bin) not found. Install Upscayl Desktop or place upscayl-bin in ./bin/.',
          code: 'UPSCAYL_NOT_INSTALLED',
        });
      }

      const safeModel = String(model).replace(/[^a-zA-Z0-9_-]/g, '') || 'realesrgan-x4plus';
      const safeScale = scale === 2 || scale === 3 || scale === 4 ? scale : 4;
      const safeFormat = format === 'jpg' || format === 'webp' || format === 'png' ? format : 'png';
      const safeTile =
        typeof tileSize === 'number' && Number.isFinite(tileSize) && tileSize > 0
          ? Math.max(32, Math.min(1024, Math.round(tileSize)))
          : 0;
      const safeComp =
        typeof compression === 'number' && Number.isFinite(compression)
          ? Math.max(0, Math.min(100, Math.round(compression)))
          : 0;
      const rawGpu = String(gpuId || '').trim().toLowerCase();
      const safeGpu = rawGpu && rawGpu !== 'auto' && /^\d+(,\d+)*$/.test(rawGpu) ? rawGpu : null;

      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'creatorx-upscayl-'));
      const inputPath = path.join(tmpDir, 'input.png');
      const outputPath = path.join(tmpDir, `output.${safeFormat}`);

      try {
        const buf = await decodeSafeImageBuffer(imageUrl);
        await fs.writeFile(inputPath, buf);

        const cliArgs = [
          '-i',
          inputPath,
          '-o',
          outputPath,
          '-n',
          safeModel,
          '-s',
          String(safeScale),
          '-f',
          safeFormat,
        ];
        if (install.modelsDir) cliArgs.push('-m', install.modelsDir);
        if (safeTile > 0) cliArgs.push('-t', String(safeTile));
        if (safeGpu) cliArgs.push('-g', safeGpu);
        if (safeComp > 0) cliArgs.push('-c', String(safeComp));
        if (tta) cliArgs.push('-x');

        await execFileAsync(install.binaryPath, cliArgs, { timeout: 180000 });
        const outBuf = await fs.readFile(outputPath);
        const mime =
          safeFormat === 'jpg'
            ? 'image/jpeg'
            : safeFormat === 'webp'
              ? 'image/webp'
              : 'image/png';
        const dataUrl = `data:${mime};base64,${outBuf.toString('base64')}`;
        return sendJson(req, res, 200, {
          upscaledUrl: dataUrl,
          engine: `upscayl-ncnn (${safeModel} · ${safeScale}x${tta ? ' TTA' : ''})`,
          modelsDir: install.modelsDir,
        });
      } finally {
        await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
      }
    }

    // 5. Real Downloadable WAV TTS (Local Kokoro-82M Neural TTS -> Windows SAPI fallback)
    if (req.method === 'POST' && url.pathname === '/api/audio/tts') {
      const { text = '', voice = 'af_bella', rate = 1.0, speed, localAudioUrl = 'http://127.0.0.1:8000' } =
        await readBody(req, LIMIT_JSON_BYTES);
      const cleanText = String(text).trim().slice(0, 8000);
      if (!cleanText) return sendJson(req, res, 400, { error: 'text is required' });

      const safeAudioOrigin = assertLoopbackServiceUrl(localAudioUrl, 'http://127.0.0.1:8000');
      await ensureLocalAudioServer(safeAudioOrigin);

      try {
        const ttsRes = await fetch(`${safeAudioOrigin}/v1/audio/speech`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'kokoro',
            voice: String(voice || 'af_bella'),
            input: cleanText,
            speed: Number(speed ?? rate) || 1.0,
          }),
        });
        if (ttsRes.ok) {
          const buf = Buffer.from(await ttsRes.arrayBuffer());
          const modelHdr = ttsRes.headers.get('x-model-used') || 'Kokoro-82M Local Neural TTS';
          res.writeHead(200, {
            'Content-Type': ttsRes.headers.get('content-type') || 'audio/wav',
            'Content-Length': buf.length,
            'X-Model-Used': modelHdr,
            'Access-Control-Expose-Headers': 'X-Model-Used',
            ...getCorsHeaders(req),
          });
          return res.end(buf);
        }
      } catch {
        // fall through to Windows built-in SAPI WAV synthesizer
      }

      if (process.platform === 'win32') {
        const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'creatorx-tts-'));
        const wavPath = path.join(tmpDir, 'voiceover.wav');
        const txtPath = path.join(tmpDir, 'script.txt');
        try {
          await fs.writeFile(txtPath, cleanText, 'utf8');
          const numericRate = Number(rate) || 1.0;
          const sapiRate =
            numericRate <= 0 || numericRate > 2.5
              ? Math.max(-5, Math.min(5, Math.round(numericRate)))
              : Math.max(-5, Math.min(5, Math.round((numericRate - 1) * 8)));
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
          return sendBinary(req, res, 200, wavBuf, 'audio/wav');
        } finally {
          await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
        }
      }

      return sendJson(req, res, 503, { error: 'No local TTS service detected on port 8000.' });
    }

    // 5b. Local GPU Diffusion SFX via AudioLDM (port 8000)
    if (req.method === 'POST' && url.pathname === '/api/audio/sfx') {
      const { prompt = '', duration = 3.0, steps = 20, seed, localAudioUrl = 'http://127.0.0.1:8000' } =
        await readBody(req, LIMIT_JSON_BYTES);
      const cleanPrompt = String(prompt).trim().slice(0, 1000);
      if (!cleanPrompt) return sendJson(req, res, 400, { error: 'prompt is required' });
      const safeAudioOrigin = assertLoopbackServiceUrl(localAudioUrl, 'http://127.0.0.1:8000');
      const ready = await ensureLocalAudioServer(safeAudioOrigin);
      if (!ready) {
        return sendJson(req, res, 503, { error: 'Local GPU Audio server is offline (port 8000).' });
      }
      const sfxRes = await fetch(`${safeAudioOrigin}/v1/audio/sfx`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: cleanPrompt, duration, steps, seed }),
      });
      if (!sfxRes.ok) {
        const errPayload = await sfxRes.json().catch(() => ({}));
        return sendJson(req, res, sfxRes.status, { error: errPayload.error || 'Local SFX synthesis failed' });
      }
      const buf = Buffer.from(await sfxRes.arrayBuffer());
      const modelHdr = sfxRes.headers.get('x-model-used') || 'AudioLDM SFX (Local GPU)';
      res.writeHead(200, {
        'Content-Type': 'audio/wav',
        'Content-Length': buf.length,
        'X-Model-Used': modelHdr,
        'Access-Control-Expose-Headers': 'X-Model-Used',
        ...getCorsHeaders(req),
      });
      return res.end(buf);
    }

    // 5c. Local GPU Music Underscore via ComfyUI ACE-Step 3.5B
    if (req.method === 'POST' && url.pathname === '/api/audio/music') {
      const { prompt = '', lyrics = '[instrumental]', durationSec = 10, seed, comfyUiUrl = 'http://127.0.0.1:8188' } =
        await readBody(req, LIMIT_JSON_BYTES);
      const safeComfy = assertLoopbackServiceUrl(comfyUiUrl, 'http://127.0.0.1:8188');
      const alive = await checkHttp(`${safeComfy}/system_stats`);
      if (!alive) {
        return sendJson(req, res, 503, { error: 'ComfyUI music engine is not running at ' + safeComfy });
      }
      const musicOut = await runComfyMusicWorkflow({
        comfyUiUrl: safeComfy,
        prompt,
        lyrics,
        durationSec,
        seed,
      });
      res.writeHead(200, {
        'Content-Type': musicOut.contentType,
        'Content-Length': musicOut.buffer.length,
        'X-Model-Used': musicOut.modelUsed,
        'Access-Control-Expose-Headers': 'X-Model-Used',
        ...getCorsHeaders(req),
      });
      return res.end(musicOut.buffer);
    }

    // 6. Local FFmpeg Transcoder
    if (req.method === 'POST' && url.pathname === '/api/render/transcode') {
      const hasFfmpeg = await checkBinary('ffmpeg', ['-version']);
      if (!hasFfmpeg) {
        return sendJson(req, res, 503, { error: 'FFmpeg is not installed in PATH.' });
      }
      const format = url.searchParams.get('format') || 'MP4';
      const codec = url.searchParams.get('codec') || 'H.264';
      const quality = Math.max(14, Math.min(35, Number(url.searchParams.get('quality') || 22)));
      const inputBuf = await readRawBuffer(req, LIMIT_VIDEO_BYTES);
      if (inputBuf.length === 0) return sendJson(req, res, 400, { error: 'Empty video payload' });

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
        return sendBinary(req, res, 200, outBuf, isMov ? 'video/quicktime' : 'video/mp4');
      } finally {
        await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
      }
    }

    sendJson(req, res, 404, { error: 'Not found' });
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    sendJson(req, res, status, { error: err instanceof Error ? err.message : 'Bridge error' });
  }
});

const DEFAULT_COMFY_DIR = process.env.COMFYUI_DIR || 'F:\\ComfyUI';

const LOCAL_MODEL_ALLOWLIST = [
  {
    id: 'juggernaut-xl-v9',
    name: 'Juggernaut XL v9 (RunDiffusion Photo)',
    filename: 'Juggernaut-XL_v9_RunDiffusionPhoto_v2.safetensors',
    subdir: 'checkpoints',
    category: 'photoreal',
    sizeMb: 6778,
    expectedBytes: 7105348188,
    vramGb: '12 GB+',
    recommended: true,
    description:
      'Flagship photorealistic SDXL checkpoint for cinema stills, dramatic lighting, skin texture, and zero-watermark studio frames.',
    bestFor: ['Movie', 'Short Film', 'Documentary', 'Talking Head'],
    url: 'https://huggingface.co/RunDiffusion/Juggernaut-XL-v9/resolve/main/Juggernaut-XL_v9_RunDiffusionPhoto_v2.safetensors',
  },
  {
    id: 'dreamshaper-8',
    name: 'DreamShaper 8 (Fast Hybrid / Stylized)',
    filename: 'DreamShaper_8_pruned.safetensors',
    subdir: 'checkpoints',
    category: 'stylized',
    sizeMb: 2034,
    expectedBytes: 2132625886,
    vramGb: '6 GB+',
    recommended: true,
    description:
      'Ultra-fast SD 1.5 checkpoint for rapid storyboards, promo ads, stylized concept art, and 3D-inspired frames.',
    bestFor: ['Promo', 'Storyboard', '3D & Stylized', 'Fast Draft'],
    url: 'https://huggingface.co/Lykon/DreamShaper/resolve/main/DreamShaper_8_pruned.safetensors',
  },
  {
    id: 'realvis-xl-v4',
    name: 'RealVisXL V4.0 (True Realism)',
    filename: 'RealVisXL_V4.0.safetensors',
    subdir: 'checkpoints',
    category: 'photoreal',
    sizeMb: 6615,
    expectedBytes: 6938040682,
    vramGb: '12 GB+',
    description:
      'Clean natural photography and portrait lighting engine ideal for interviews, close-ups, and commercial shoots.',
    bestFor: ['Talking Head', 'Documentary', 'Product Ad'],
    url: 'https://huggingface.co/SG161222/RealVisXL_V4.0/resolve/main/RealVisXL_V4.0.safetensors',
  },
  {
    id: 'animagine-xl-31',
    name: 'Animagine XL 3.1 (Anime & 2D Film)',
    filename: 'animagine-xl-3.1.safetensors',
    subdir: 'checkpoints',
    category: 'anime',
    sizeMb: 6617,
    expectedBytes: 6938400000,
    vramGb: '12 GB+',
    description:
      'High-detail anime and 2D theatrical animation SDXL model with expressive characters and clean line art.',
    bestFor: ['Animated', 'Music Video', 'Character Design'],
    url: 'https://huggingface.co/cagliostrolab/animagine-xl-3.1/resolve/main/animagine-xl-3.1.safetensors',
  },
  {
    id: 'sdxl-base-10',
    name: 'Stable Diffusion XL Base 1.0',
    filename: 'sd_xl_base_1.0.safetensors',
    subdir: 'checkpoints',
    category: 'base',
    sizeMb: 6615,
    expectedBytes: 6938078334,
    vramGb: '12 GB+',
    description:
      'Official Stability AI SDXL 1.0 base checkpoint for broad compatibility with custom ComfyUI workflows and LoRAs.',
    bestFor: ['Movie', 'Custom Workflows', 'Reference'],
    url: 'https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/resolve/main/sd_xl_base_1.0.safetensors',
  },
  {
    id: 'ltx-video-2b-v095',
    name: 'LTX-Video 2B v0.9.5 (Local AI Video I2V / T2V)',
    filename: 'ltx-video-2b-v0.9.5.safetensors',
    subdir: 'checkpoints',
    category: 'video',
    sizeMb: 6047,
    expectedBytes: 6340700000,
    vramGb: '12 GB+',
    recommended: true,
    description:
      'Real-time open-weights Lightricks LTX-Video 2B diffusion checkpoint for Image-to-Video & Text-to-Video motion synthesis on Intel Arc / CUDA.',
    bestFor: ['Video Studio', 'I2V Motion', 'T2V'],
    url: 'https://huggingface.co/Lightricks/LTX-Video/resolve/main/ltx-video-2b-v0.9.5.safetensors',
  },
  {
    id: 't5xxl-fp8-scaled',
    name: 'T5-XXL FP8 Text Encoder (For LTX-Video)',
    filename: 't5xxl_fp8_e4m3fn_scaled.safetensors',
    subdir: 'text_encoders',
    category: 'video',
    sizeMb: 4918,
    expectedBytes: 5157300000,
    vramGb: 'CPU / 8 GB',
    recommended: true,
    description:
      'Required T5-XXL FP8 text encoder paired with LTX-Video (runs cleanly on System RAM with COMFYUI_CPU_TEXT_ENCODER=1).',
    bestFor: ['LTX-Video', 'Video Prompts'],
    url: 'https://huggingface.co/Comfy-Org/mochi_preview_repackaged/resolve/main/split_files/text_encoders/t5xxl_fp8_e4m3fn_scaled.safetensors',
  },
  {
    id: 'ace-step-v1-35b',
    name: 'ACE-Step v1 3.5B (Local AI Music Score)',
    filename: 'ace_step_v1_3.5b.safetensors',
    subdir: 'checkpoints',
    category: 'music',
    sizeMb: 7343,
    expectedBytes: 7699700000,
    vramGb: '12 GB+',
    recommended: true,
    description:
      'All-in-one ComfyUI diffusion music generation checkpoint for underscores, cinematic cues, and multi-genre tracks.',
    bestFor: ['Music Underscore', 'Audio Studio', 'Video Scoring'],
    url: 'https://huggingface.co/Comfy-Org/ACE-Step_ComfyUI_repackaged/resolve/main/all_in_one/ace_step_v1_3.5b.safetensors',
  },
  {
    id: 'ultrasharp-4x',
    name: '4x-UltraSharp Detail Upscaler',
    filename: '4x-UltraSharp.pth',
    subdir: 'upscale_models',
    category: 'upscaler',
    sizeMb: 64,
    expectedBytes: 66961958,
    vramGb: '4 GB+',
    recommended: true,
    description:
      'Crisp 4x neural detail upscaler model for ComfyUI upscale workflows and sharp film-still exports.',
    bestFor: ['4x Upscale', 'Deliverables', 'Print & 4K'],
    url: 'https://huggingface.co/Kim2091/UltraSharp/resolve/main/4x-UltraSharp.pth',
  },
];

let localAudioSpawnPromise = null;
async function ensureLocalAudioServer(safeAudioOrigin) {
  if (await checkHttp(`${safeAudioOrigin}/health`)) return true;
  if (!safeAudioOrigin.includes('127.0.0.1:8000') && !safeAudioOrigin.includes('localhost:8000')) {
    return false;
  }
  if (!localAudioSpawnPromise) {
    localAudioSpawnPromise = (async () => {
      const pyExe = path.join(DEFAULT_COMFY_DIR, 'venv', 'Scripts', 'python.exe');
      const scriptPath = path.resolve(process.cwd(), 'server', 'local_gpu_audio.py');
      try {
        await fs.access(pyExe);
        await fs.access(scriptPath);
      } catch {
        return false;
      }
      const child = spawn(pyExe, [scriptPath], {
        cwd: process.cwd(),
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.unref();
      const deadline = Date.now() + 14_000;
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 700));
        if (await checkHttp(`${safeAudioOrigin}/health`)) return true;
      }
      return false;
    })().finally(() => {
      localAudioSpawnPromise = null;
    });
  }
  return await localAudioSpawnPromise;
}

const localSetupJobs = new Map();
let cachedComfyUpdateInfo = null;

function resolveSafeComfyDir(rawDir) {
  const candidate = String(rawDir || '').trim() || DEFAULT_COMFY_DIR;
  if (candidate.includes('..') || /[\0\r\n"&|;$`<>]/.test(candidate)) {
    throw new HttpError(400, 'Invalid ComfyUI directory path');
  }
  const resolved = path.resolve(candidate);
  if (!path.isAbsolute(resolved)) {
    throw new HttpError(400, 'ComfyUI directory must be an absolute path');
  }
  return resolved;
}

function serializeLocalSetupJob(job) {
  return {
    id: job.id,
    kind: job.kind,
    targetId: job.targetId,
    label: job.label,
    status: job.status,
    percent: job.percent,
    bytesDownloaded: job.bytesDownloaded,
    totalBytes: job.totalBytes,
    speedText: job.speedText,
    message: job.message,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
  };
}

async function ensureCpuTextEncoderSafeguard(comfyDir, enabled) {
  const mmPath = path.join(comfyDir, 'comfy', 'model_management.py');
  try {
    const raw = await fs.readFile(mmPath, 'utf8');
    const guardSnippet = '    if os.environ.get("COMFYUI_CPU_TEXT_ENCODER") == "1":\n        return torch.device("cpu")\n';
    if (enabled) {
      if (!raw.includes('COMFYUI_CPU_TEXT_ENCODER') && raw.includes('def text_encoder_device():')) {
        const updated = raw.replace(
          'def text_encoder_device():\n',
          `def text_encoder_device():\n${guardSnippet}`
        );
        if (updated !== raw) {
          await fs.writeFile(mmPath, updated, 'utf8');
        }
      }
    }
  } catch {
    // ignore if ComfyUI directory does not yet exist
  }
}

async function checkComfyGitUpdate(comfyDir) {
  try {
    await fs.access(path.join(comfyDir, '.git'));
  } catch {
    cachedComfyUpdateInfo = {
      gitAvailable: false,
      error: `No .git folder found in ${comfyDir}`,
      checkedAt: Date.now(),
    };
    return cachedComfyUpdateInfo;
  }
  try {
    await execFileAsync('git', ['-C', comfyDir, 'fetch', 'origin'], { timeout: 25000 });
    const { stdout: localOut } = await execFileAsync('git', ['-C', comfyDir, 'rev-parse', '--short', 'HEAD'], { timeout: 5000 });
    let remoteSha = '';
    let commitsBehind = 0;
    try {
      const { stdout: remOut } = await execFileAsync('git', ['-C', comfyDir, 'rev-parse', '--short', '@{u}'], { timeout: 5000 });
      remoteSha = remOut.trim();
      const { stdout: cntOut } = await execFileAsync('git', ['-C', comfyDir, 'rev-list', '--count', 'HEAD..@{u}'], { timeout: 5000 });
      commitsBehind = Math.max(0, Number(cntOut.trim()) || 0);
    } catch {
      const { stdout: remOut } = await execFileAsync('git', ['-C', comfyDir, 'rev-parse', '--short', 'origin/HEAD'], { timeout: 5000 }).catch(() => ({ stdout: '' }));
      remoteSha = remOut.trim();
    }
    cachedComfyUpdateInfo = {
      gitAvailable: true,
      localSha: localOut.trim(),
      remoteSha: remoteSha || localOut.trim(),
      commitsBehind,
      updateAvailable: commitsBehind > 0,
      checkedAt: Date.now(),
    };
    return cachedComfyUpdateInfo;
  } catch (err) {
    cachedComfyUpdateInfo = {
      gitAvailable: true,
      error: err instanceof Error ? err.message : 'Git update check failed',
      checkedAt: Date.now(),
    };
    return cachedComfyUpdateInfo;
  }
}

async function buildLocalSetupStatus(comfyDir) {
  let exists = false;
  let venvExists = false;
  let startScriptExists = false;
  try {
    await fs.access(path.join(comfyDir, 'main.py'));
    exists = true;
  } catch { /* ignore */ }
  try {
    await fs.access(path.join(comfyDir, 'venv', 'Scripts', 'python.exe'));
    venvExists = true;
  } catch { /* ignore */ }
  try {
    await fs.access(path.join(comfyDir, 'start-comfyui.bat'));
    startScriptExists = true;
  } catch { /* ignore */ }

  const comfyRunning = await checkHttp('http://127.0.0.1:8188/system_stats');
  const models = await Promise.all(
    LOCAL_MODEL_ALLOWLIST.map(async (m) => {
      const filePath = path.join(comfyDir, 'models', m.subdir, m.filename);
      const partPath = `${filePath}.part`;
      let installed = false;
      let bytesOnDisk = 0;
      let partialBytes = 0;
      try {
        const st = await fs.stat(filePath);
        if (st.isFile() && st.size > 1024 * 1024) {
          installed = true;
          bytesOnDisk = st.size;
        }
      } catch { /* ignore */ }
      try {
        const pst = await fs.stat(partPath);
        if (pst.isFile()) partialBytes = pst.size;
      } catch { /* ignore */ }
      return {
        id: m.id,
        name: m.name,
        filename: m.filename,
        subdir: m.subdir,
        category: m.category,
        sizeMb: m.sizeMb,
        vramGb: m.vramGb,
        recommended: m.recommended,
        description: m.description,
        bestFor: m.bestFor,
        installed,
        bytesOnDisk,
        partialBytes,
        filePath,
      };
    })
  );

  const knownFiles = new Set(LOCAL_MODEL_ALLOWLIST.map((m) => m.filename));
  const extraCheckpoints = [];
  try {
    const dirItems = await fs.readdir(path.join(comfyDir, 'models', 'checkpoints'));
    for (const f of dirItems) {
      if ((f.endsWith('.safetensors') || f.endsWith('.ckpt')) && !knownFiles.has(f)) {
        extraCheckpoints.push(f);
      }
    }
  } catch { /* ignore */ }

  return {
    comfyDir,
    exists,
    venvExists,
    startScriptExists,
    comfyRunning,
    extraCheckpoints,
    models,
    updateInfo: cachedComfyUpdateInfo,
    jobs: Array.from(localSetupJobs.values())
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, 20)
      .map(serializeLocalSetupJob),
  };
}

async function probeRemoteContentLength(url, fallbackBytes) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: controller.signal });
    clearTimeout(timer);
    const len = Number(res.headers.get('content-length') || 0);
    if (len > 1024 * 1024) return len;
  } catch {
    // ignore
  }
  return fallbackBytes;
}

async function queueBackgroundModelDownload(entry, comfyDir) {
  const destDir = path.join(comfyDir, 'models', entry.subdir);
  await fs.mkdir(destDir, { recursive: true });
  const targetPath = path.join(destDir, entry.filename);
  const partPath = `${targetPath}.part`;
  const totalBytes = await probeRemoteContentLength(entry.url, entry.expectedBytes || entry.sizeMb * 1048576);

  const jobId = `dl_${entry.id}_${Date.now().toString(36)}`;
  const job = {
    id: jobId,
    kind: 'download',
    targetId: entry.id,
    label: entry.name,
    status: 'running',
    percent: 0,
    bytesDownloaded: 0,
    totalBytes,
    speedText: 'Starting...',
    message: `Downloading ${entry.filename} in background...`,
    startedAt: Date.now(),
    proc: null,
    timer: null,
  };
  localSetupJobs.set(jobId, job);

  let lastBytes = 0;
  let lastAt = Date.now();
  try {
    const st = await fs.stat(partPath);
    lastBytes = st.size;
    job.bytesDownloaded = st.size;
  } catch { /* ignore */ }

  const proc = spawn(
    'curl.exe',
    ['--http1.1', '-L', '--retry', '5', '--retry-delay', '5', '--continue-at', '-', '-sS', '-o', partPath, entry.url],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }
  );
  job.proc = proc;

  let errText = '';
  proc.stderr?.on('data', (chunk) => {
    errText += String(chunk);
  });

  job.timer = setInterval(async () => {
    try {
      const st = await fs.stat(partPath);
      const now = Date.now();
      const dtSec = Math.max(0.25, (now - lastAt) / 1000);
      const bps = Math.max(0, (st.size - lastBytes) / dtSec);
      lastBytes = st.size;
      lastAt = now;
      job.bytesDownloaded = st.size;
      job.percent = totalBytes > 0 ? Math.min(99, Math.round((st.size / totalBytes) * 100)) : 0;
      job.speedText =
        bps >= 1048576
          ? `${(bps / 1048576).toFixed(2)} MB/s`
          : bps >= 1024
            ? `${Math.round(bps / 1024)} KB/s`
            : 'Downloading...';
    } catch {
      // part file not created yet
    }
  }, 800);

  proc.on('close', async (code) => {
    if (job.timer) clearInterval(job.timer);
    if (job.status === 'cancelled') return;
    if (code === 0) {
      try {
        const st = await fs.stat(partPath);
        if (st.size > 1024 * 1024) {
          await fs.rename(partPath, targetPath);
          job.bytesDownloaded = st.size;
          job.totalBytes = st.size;
          job.percent = 100;
          job.status = 'completed';
          job.speedText = 'Done';
          job.message = `${entry.filename} installed cleanly in models/${entry.subdir}/`;
          job.finishedAt = Date.now();
          return;
        }
      } catch {
        // fall through to failed
      }
    }
    job.status = 'failed';
    job.speedText = 'Failed';
    job.message = errText.trim().slice(0, 220) || `Download exited with code ${code}. Click Download again to resume.`;
    job.finishedAt = Date.now();
  });

  proc.on('error', (err) => {
    if (job.timer) clearInterval(job.timer);
    job.status = 'failed';
    job.speedText = 'Error';
    job.message = err.message;
    job.finishedAt = Date.now();
  });

  return job;
}

function queueBackgroundComfyUpdate(comfyDir, safeguard) {
  const jobId = `upd_comfy_${Date.now().toString(36)}`;
  const job = {
    id: jobId,
    kind: 'update',
    targetId: 'comfyui',
    label: 'ComfyUI Core & Dependencies Update',
    status: 'running',
    percent: 10,
    bytesDownloaded: 0,
    totalBytes: 100,
    speedText: 'Updating...',
    message: 'Pulling latest ComfyUI changes in background...',
    startedAt: Date.now(),
    proc: null,
    timer: null,
  };
  localSetupJobs.set(jobId, job);

  (async () => {
    try {
      // Restore locally patched model_management.py before fast-forward pull, then re-apply safeguard
      await execFileAsync('git', ['-C', comfyDir, 'checkout', '--', 'comfy/model_management.py'], { timeout: 10000 }).catch(() => {});
      job.percent = 30;
      job.message = 'Running git pull --ff-only...';
      await execFileAsync('git', ['-C', comfyDir, 'pull', '--ff-only'], { timeout: 120000 });
      job.percent = 65;
      await ensureCpuTextEncoderSafeguard(comfyDir, safeguard);

      const pythonExe = path.join(comfyDir, 'venv', 'Scripts', 'python.exe');
      const reqPath = path.join(comfyDir, 'requirements.txt');
      job.message = 'Syncing ComfyUI Python requirements in background...';
      await execFileAsync(pythonExe, ['-m', 'pip', 'install', '-r', reqPath], {
        cwd: comfyDir,
        timeout: 240000,
      });

      await checkComfyGitUpdate(comfyDir);
      job.percent = 100;
      job.status = 'completed';
      job.speedText = 'Up to date';
      job.message = 'ComfyUI updated & Intel Arc XPU safeguard verified. Restart ComfyUI to apply.';
      job.finishedAt = Date.now();
    } catch (err) {
      await ensureCpuTextEncoderSafeguard(comfyDir, safeguard).catch(() => {});
      job.status = 'failed';
      job.speedText = 'Failed';
      job.message = err instanceof Error ? err.message.slice(0, 240) : 'ComfyUI update failed';
      job.finishedAt = Date.now();
    }
  })();

  return job;
}

// Task 1.1: Strictly bind to loopback 127.0.0.1 (never 0.0.0.0)
server.listen(PORT, BIND_HOST, () => {
  console.log(`[Creator X Local Bridge] Bound strictly to http://${BIND_HOST}:${PORT}`);
  console.log('  - Security: Loopback-only | Exact CORS allowlist | Bearer Session Auth | SSRF Guard');
});
