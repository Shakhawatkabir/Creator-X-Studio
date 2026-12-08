const ALLOWED_AUDIO_MODELS = new Set([
  'facebook/musicgen-small',
  'cvssp/audioldm2-large',
  'facebook/mms-tts-eng',
]);

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const body = typeof req.body === 'object' && req.body ? req.body : {};
  const text = String(body.text || '').trim();
  const audioType = body.type === 'music' || body.type === 'sfx' ? body.type : 'tts';
  const defaultModel =
    audioType === 'music'
      ? 'facebook/musicgen-small'
      : audioType === 'sfx'
        ? 'cvssp/audioldm2-large'
        : 'facebook/mms-tts-eng';
  const requestedModel = String(body.model || defaultModel).trim();

  if (!text) {
    return res.status(400).json({ ok: false, error: 'Prompt or dialogue text is required' });
  }
  if (text.length > 4000) {
    return res.status(413).json({ ok: false, error: 'Text exceeds maximum allowed length' });
  }
  if (!ALLOWED_AUDIO_MODELS.has(requestedModel)) {
    return res.status(403).json({ ok: false, error: `Disallowed audio model: ${requestedModel}` });
  }

  const hfToken = (process.env.HUGGINGFACE_TOKEN || '').trim();
  if (!hfToken) {
    return res.status(501).json({
      ok: false,
      configured: false,
      error: 'Server audio/TTS inference requires HUGGINGFACE_TOKEN configured on the server.',
    });
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 50000);
    const hfRes = await fetch(`https://api-inference.huggingface.co/models/${requestedModel}`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${hfToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ inputs: text }),
    });
    clearTimeout(timer);

    if (!hfRes.ok) {
      return res.status(hfRes.status).json({
        ok: false,
        error: `Upstream audio provider returned HTTP ${hfRes.status}.`,
      });
    }

    const buf = Buffer.from(await hfRes.arrayBuffer());
    if (buf.byteLength === 0) {
      return res.status(502).json({ ok: false, error: 'Upstream audio provider returned empty buffer.' });
    }

    const ct = hfRes.headers.get('content-type') || 'audio/wav';
    res.setHeader('Content-Type', ct);
    res.setHeader('X-Model-Used', `Server HF (${requestedModel.split('/')[1] || requestedModel})`);
    return res.status(200).send(buf);
  } catch (err) {
    return res.status(502).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Server audio proxy failed.',
    });
  }
}
