const ALLOWED_IMAGE_MODELS = new Set([
  'black-forest-labs/FLUX.1-schnell',
  'black-forest-labs/FLUX.1-dev',
  'stabilityai/stable-diffusion-xl-base-1.0',
  'google/gemini-3.1-flash-lite-image',
]);

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const body = typeof req.body === 'object' && req.body ? req.body : {};
  const prompt = String(body.prompt || '').trim();
  const negativePrompt = String(body.negativePrompt || '').trim();
  const requestedModel = String(body.model || 'black-forest-labs/FLUX.1-schnell').trim();
  const width = Math.min(2048, Math.max(256, Number(body.width) || 1024));
  const height = Math.min(2048, Math.max(256, Number(body.height) || 576));
  const seed = Number.isFinite(Number(body.seed)) ? Number(body.seed) : undefined;
  const steps = Number.isFinite(Number(body.steps))
    ? Math.min(60, Math.max(1, Number(body.steps)))
    : undefined;
  const cfgScale = Number.isFinite(Number(body.cfgScale))
    ? Math.min(20, Math.max(1, Number(body.cfgScale)))
    : undefined;

  if (!prompt) {
    return res.status(400).json({ ok: false, error: 'Prompt is required' });
  }
  if (prompt.length > 10000 || negativePrompt.length > 4000) {
    return res.status(413).json({ ok: false, error: 'Prompt exceeds allowed length' });
  }
  if (!ALLOWED_IMAGE_MODELS.has(requestedModel)) {
    return res.status(403).json({ ok: false, error: `Disallowed image model: ${requestedModel}` });
  }

  const hfToken = (process.env.HUGGINGFACE_TOKEN || '').trim();
  const orKey = (process.env.OPENROUTER_API_KEY || '').trim();

  if (!hfToken && !orKey) {
    return res.status(501).json({
      ok: false,
      configured: false,
      error: 'Server image inference credentials (HUGGINGFACE_TOKEN or OPENROUTER_API_KEY) are not configured.',
    });
  }

  if (hfToken && requestedModel !== 'google/gemini-3.1-flash-lite-image') {
    const endpoints = [
      `https://router.huggingface.co/hf-inference/models/${requestedModel}`,
      `https://api-inference.huggingface.co/models/${requestedModel}`,
    ];
    for (const endpoint of endpoints) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 55000);
        const hfRes = await fetch(endpoint, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${hfToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            inputs: prompt,
            parameters: {
              ...(negativePrompt ? { negative_prompt: negativePrompt } : {}),
              width,
              height,
              ...(seed != null ? { seed } : {}),
              ...(steps != null ? { num_inference_steps: steps } : {}),
              ...(cfgScale != null ? { guidance_scale: cfgScale } : {}),
            },
          }),
        });
        clearTimeout(timer);
        const ct = hfRes.headers.get('content-type') || '';
        if (hfRes.ok && ct.startsWith('image/')) {
          const buf = Buffer.from(await hfRes.arrayBuffer());
          if (buf.byteLength > 1000) {
            return res.status(200).json({
              ok: true,
              imageUrl: `data:${ct};base64,${buf.toString('base64')}`,
              modelUsed: `Server Proxy HF (${requestedModel.split('/')[1] || requestedModel})`,
              provider: 'server-hf',
            });
          }
        }
      } catch {
        // try next endpoint
      }
    }
  }

  if (orKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 45000);
      const orRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${orKey}`,
          'X-Title': 'Creator X Studio Image Proxy',
        },
        body: JSON.stringify({
          model: 'google/gemini-3.1-flash-lite-image',
          modalities: ['image', 'text'],
          messages: [
            {
              role: 'user',
              content: negativePrompt ? `${prompt}. Avoid: ${negativePrompt}` : prompt,
            },
          ],
        }),
      });
      clearTimeout(timer);
      if (orRes.ok) {
        const json = await orRes.json();
        const imageUrl = json?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
        if (
          typeof imageUrl === 'string' &&
          (imageUrl.startsWith('data:image/') || imageUrl.startsWith('https://'))
        ) {
          return res.status(200).json({
            ok: true,
            imageUrl,
            modelUsed: 'Server Proxy OpenRouter (Nano Banana 2 Lite)',
            provider: 'server-openrouter',
          });
        }
      }
    } catch {
      // fall through to 502
    }
  }

  return res.status(502).json({
    ok: false,
    error: 'Configured server image providers could not fulfill the request right now.',
  });
}
