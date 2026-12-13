import { OpenRouter } from '@openrouter/sdk';

const ALLOWED_MODELS = new Set([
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
const isAllowedModel = (m) => ALLOWED_MODELS.has(m) || FREE_MODEL_PATTERN.test(m);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runSdkStreamChat({ apiKey, modelId, system, prompt, signal }) {
  const openrouter = new OpenRouter({
    apiKey,
    httpReferer: 'https://creator-x-studio.vercel.app',
    appTitle: 'Creator X Studio Production Server',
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
  let modelUsed = modelId;

  for await (const chunk of stream) {
    if (chunk?.model) modelUsed = chunk.model;
    const content = chunk?.choices?.[0]?.delta?.content;
    if (typeof content === 'string') {
      text += content;
    }
    if (chunk?.usage?.completionTokensDetails?.reasoningTokens != null) {
      reasoningTokens = Number(chunk.usage.completionTokensDetails.reasoningTokens) || 0;
    }
  }

  return { text: text.trim(), reasoningTokens, modelUsed };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const body = typeof req.body === 'object' && req.body ? req.body : {};
  const prompt = String(body.prompt || '').trim();
  const system = String(body.system || 'You are a professional creative production assistant.').trim();
  const requestedModels = Array.isArray(body.models)
    ? body.models.map((m) => String(m).trim()).filter(Boolean).slice(0, 6)
    : ['nvidia/nemotron-3-ultra-550b-a55b:free', 'openrouter/free'];

  if (!prompt) {
    return res.status(400).json({ ok: false, error: 'Prompt is required' });
  }
  if (prompt.length > 60000 || system.length > 20000) {
    return res.status(413).json({ ok: false, error: 'Prompt exceeds maximum allowed length' });
  }

  const disallowed = requestedModels.find((m) => !isAllowedModel(m));
  if (disallowed) {
    return res.status(403).json({ ok: false, error: `Disallowed model ID: ${disallowed}` });
  }

  const orKey =
    (typeof body.apiKey === 'string' && body.apiKey.trim().startsWith('sk-or-')
      ? body.apiKey.trim()
      : '') || (process.env.OPENROUTER_API_KEY || '').trim();
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  const ollamaKey = (process.env.OLLAMA_API_KEY || '').trim();
  const freemodelKey = (process.env.FREEMODEL_API_KEY || '').trim();

  let openrouterNotice = '';

  // 1. Official @openrouter/sdk streaming execution with reasoning token tracking
  if (orKey) {
    const candidates = Array.from(
      new Set([...requestedModels, 'nvidia/nemotron-3-ultra-550b-a55b:free', 'openrouter/free'])
    ).filter(isAllowedModel);

    for (let i = 0; i < candidates.length; i++) {
      const modelId = candidates[i];
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 28000);
          const sdkOut = await runSdkStreamChat({
            apiKey: orKey,
            modelId,
            system,
            prompt,
            signal: controller.signal,
          });
          clearTimeout(timer);
          if (sdkOut.text) {
            return res.status(200).json({
              ok: true,
              text: sdkOut.text,
              reasoningTokens: sdkOut.reasoningTokens,
              provider: 'openrouter-sdk',
              modelUsed: sdkOut.modelUsed,
            });
          }
          break;
        } catch (err) {
          const msg = String(err?.message || err || '');
          if (/free-models-per-day|openrouter_free_tier_daily/i.test(msg)) {
            openrouterNotice = 'OpenRouter free daily limit reached (0/50 remaining); fell back automatically.';
            i = candidates.length; // exit candidate loop cleanly without wasting calls
            break;
          }
          if (/429/.test(msg) && attempt === 0) {
            await sleep(400 * (i + 1));
            continue;
          }
          openrouterNotice = msg.slice(0, 140);
          break;
        }
      }
    }
  }

  // 1b. Server-managed Ollama Cloud fallback (nemotron-3-super / glm-5.4)
  if (ollamaKey) {
    for (const olModel of ['nemotron-3-super', 'glm-5.4']) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 25000);
        const olRes = await fetch('https://ollama.com/api/chat', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ollamaKey}`,
          },
          body: JSON.stringify({
            model: olModel,
            stream: false,
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: prompt },
            ],
          }),
        });
        clearTimeout(timer);
        if (olRes.ok) {
          const olData = await olRes.json();
          const text = olData?.message?.content;
          if (typeof text === 'string' && text.trim()) {
            return res.status(200).json({
              ok: true,
              text: text.trim(),
              reasoningTokens: 0,
              provider: 'ollama-cloud',
              modelUsed: olModel,
              openrouterNotice,
            });
          }
        }
      } catch {
        // continue
      }
    }
  }

  // 1c. Server-managed Freemodel fallback (gpt-6.3-astra / gpt-6.2-sol)
  if (freemodelKey) {
    for (const fmModel of ['gpt-6.3-astra', 'gpt-6.2-sol']) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 22000);
        const fmRes = await fetch('https://api.freemodel.dev/v1/chat/completions', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${freemodelKey}`,
          },
          body: JSON.stringify({
            model: fmModel,
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: prompt },
            ],
          }),
        });
        clearTimeout(timer);
        if (fmRes.ok) {
          const fmData = await fmRes.json();
          const text = fmData?.choices?.[0]?.message?.content;
          if (typeof text === 'string' && text.trim()) {
            return res.status(200).json({
              ok: true,
              text: text.trim(),
              reasoningTokens: 0,
              provider: 'freemodel',
              modelUsed: fmModel,
              openrouterNotice,
            });
          }
        }
      } catch {
        // continue
      }
    }
  }

  // 2. Server-managed Gemini fallback
  if (geminiKey) {
    try {
      const gRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
          }),
        }
      );
      if (gRes.ok) {
        const gData = await gRes.json();
        const text = gData?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (typeof text === 'string' && text.trim()) {
          return res.status(200).json({
            ok: true,
            text: text.trim(),
            reasoningTokens: 0,
            provider: 'gemini',
            modelUsed: 'gemini-2.0-flash',
            openrouterNotice,
          });
        }
      }
    } catch {
      // continue
    }
  }

  // 3. Server-managed Groq fallback
  if (groqKey) {
    try {
      const qRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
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
      if (qRes.ok) {
        const qData = await qRes.json();
        const text = qData?.choices?.[0]?.message?.content;
        if (typeof text === 'string' && text.trim()) {
          return res.status(200).json({
            ok: true,
            text: text.trim(),
            reasoningTokens: 0,
            provider: 'groq',
            modelUsed: 'llama-3.3-70b-versatile',
            openrouterNotice,
          });
        }
      }
    } catch {
      // continue
    }
  }

  // 4. Zero-key cloud fallback
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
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
        return res.status(200).json({
          ok: true,
          text: text.trim(),
          reasoningTokens: 0,
          provider: 'pollinations-fallback',
          modelUsed: openrouterNotice ? 'openai (OpenRouter Quota Fallback)' : 'openai',
          openrouterNotice,
        });
      }
    }
  } catch {
    // fall through
  }

  return res.status(openrouterNotice.includes('daily limit') ? 429 : 503).json({
    ok: false,
    error: openrouterNotice || 'No server-side AI provider key configured or upstream providers rate-limited.',
  });
}
