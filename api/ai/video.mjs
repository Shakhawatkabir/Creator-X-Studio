const ALLOWED_VIDEO_MODELS = new Set([
  'Wan-AI/Wan2.1-T2V-1.3B',
  'Wan-AI/Wan2.1-I2V-14B-480P',
  'Lightricks/LTX-Video',
]);

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const body = typeof req.body === 'object' && req.body ? req.body : {};
  const prompt = String(body.prompt || '').trim();
  const negativePrompt = String(body.negativePrompt || '').trim();
  const startFrameDataUrl =
    typeof body.startFrameDataUrl === 'string' && body.startFrameDataUrl.startsWith('data:image/')
      ? body.startFrameDataUrl
      : undefined;
  const requestedModel = String(
    body.model || (startFrameDataUrl ? 'Wan-AI/Wan2.1-I2V-14B-480P' : 'Wan-AI/Wan2.1-T2V-1.3B')
  ).trim();
  const numFrames = Math.min(81, Math.max(17, Number(body.numFrames) || 33));
  const fps = Math.min(60, Math.max(12, Number(body.fps) || 24));
  const seed = Number.isFinite(Number(body.seed)) ? Number(body.seed) : undefined;

  if (!prompt && !startFrameDataUrl) {
    return res.status(400).json({ ok: false, error: 'Prompt or keyframe image is required' });
  }
  if (prompt.length > 6000 || negativePrompt.length > 3000) {
    return res.status(413).json({ ok: false, error: 'Prompt exceeds allowed length' });
  }
  if (!ALLOWED_VIDEO_MODELS.has(requestedModel)) {
    return res.status(403).json({ ok: false, error: `Disallowed video model: ${requestedModel}` });
  }

  const hfToken = (process.env.HUGGINGFACE_TOKEN || '').trim();
  if (!hfToken) {
    return res.status(501).json({
      ok: false,
      configured: false,
      error: 'Server video inference requires HUGGINGFACE_TOKEN configured on the server.',
    });
  }

  const payload =
    startFrameDataUrl && requestedModel.includes('I2V')
      ? {
          inputs: startFrameDataUrl,
          parameters: {
            prompt: prompt || 'smooth cinematic camera motion',
            negative_prompt: negativePrompt,
            num_frames: numFrames,
            fps,
            ...(seed != null ? { seed } : {}),
          },
        }
      : {
          inputs: prompt,
          parameters: {
            negative_prompt: negativePrompt,
            num_frames: numFrames,
            fps,
            ...(seed != null ? { seed } : {}),
          },
        };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 58000);
    const hfRes = await fetch(`https://api-inference.huggingface.co/models/${requestedModel}`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${hfToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    clearTimeout(timer);

    if (!hfRes.ok) {
      return res.status(hfRes.status).json({
        ok: false,
        error: `Upstream video provider returned HTTP ${hfRes.status}.`,
      });
    }

    const buf = Buffer.from(await hfRes.arrayBuffer());
    if (buf.byteLength === 0) {
      return res.status(502).json({ ok: false, error: 'Upstream video provider returned empty output.' });
    }

    const contentType = hfRes.headers.get('content-type') || 'video/mp4';
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Model-Used', `Server HF (${requestedModel.split('/')[1] || requestedModel})`);
    return res.status(200).send(buf);
  } catch (err) {
    return res.status(502).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Server video proxy failed.',
    });
  }
}
