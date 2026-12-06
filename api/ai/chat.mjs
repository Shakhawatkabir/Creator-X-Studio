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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const body = typeof req.body === 'object' && req.body ? req.body : {};
  const prompt = String(body.prompt || '').trim();
  const system = String(body.system || 'You are a professional creative production assistant.').trim();
  const requestedModels = Array.isArray(body.models)
    ? body.models.map((m) => String(m).trim()).filter(Boolean).slice(0, 6)
    : ['openrouter/free'];

  if (!prompt) {
    return res.status(400).json({ ok: false, error: 'Prompt is required' });
  }
  if (prompt.length > 60000 || system.length > 20000) {
    return res.status(413).json({ ok: false, error: 'Prompt exceeds maximum allowed length' });
  }

  const disallowed = requestedModels.find((m) => !ALLOWED_MODELS.has(m));
  if (disallowed) {
    return res.status(403).json({ ok: false, error: `Disallowed model ID: ${disallowed}` });
  }

  const orKey = (process.env.OPENROUTER_API_KEY || '').trim();
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const groqKey = (process.env.GROQ_API_KEY || '').trim();

  // 1. Server-managed OpenRouter with exponential backoff + model cascade
  if (orKey) {
    const candidates = Array.from(new Set([...requestedModels, 'openrouter/free']));
    for (let i = 0; i < candidates.length; i++) {
      const modelId = candidates[i];
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 30000);
          const upstream = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            signal: controller.signal,
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${orKey}`,
              'HTTP-Referer': 'https://creator-x-studio.vercel.app',
              'X-Title': 'Creator X Studio Production Server',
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

          if (upstream.status === 429 && attempt === 0) {
            await sleep(450 * (i + 1));
            continue;
          }
          if (upstream.ok) {
            const data = await upstream.json();
            const text = data?.choices?.[0]?.message?.content;
            if (typeof text === 'string' && text.trim()) {
              return res.status(200).json({
                ok: true,
                text: text.trim(),
                provider: 'openrouter',
                modelUsed: data?.model || modelId,
              });
            }
          }
          break;
        } catch {
          if (attempt === 0) await sleep(300);
        }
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
            provider: 'gemini',
            modelUsed: 'gemini-2.0-flash',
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
            provider: 'groq',
            modelUsed: 'llama-3.3-70b-versatile',
          });
        }
      }
    } catch {
      // continue
    }
  }

  return res.status(503).json({
    ok: false,
    error: 'No server-side AI provider key configured or upstream providers rate-limited.',
  });
}
