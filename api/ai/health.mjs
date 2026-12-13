export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  const orKey = (process.env.OPENROUTER_API_KEY || '').trim();
  const hasGemini = Boolean((process.env.GEMINI_API_KEY || '').trim());
  const hasGroq = Boolean((process.env.GROQ_API_KEY || '').trim());
  const hasHf = Boolean((process.env.HUGGINGFACE_TOKEN || '').trim());
  const hasOllamaCloud = Boolean((process.env.OLLAMA_API_KEY || '').trim());
  const hasFreemodel = Boolean((process.env.FREEMODEL_API_KEY || '').trim());

  let openrouterQuota = null;
  if (orKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const qRes = await fetch('https://openrouter.ai/api/v1/auth/key', {
        signal: controller.signal,
        headers: { Authorization: `Bearer ${orKey}` },
      });
      clearTimeout(timer);
      if (qRes.ok) {
        const json = await qRes.json();
        const d = json?.data ?? {};
        const remainingDaily =
          typeof d.free_model_daily_requests?.remaining === 'number'
            ? d.free_model_daily_requests.remaining
            : null;
        openrouterQuota = {
          valid: true,
          label: d.label || 'OpenRouter Key',
          isFreeTier: Boolean(d.is_free_tier),
          usedDaily: typeof d.free_model_daily_requests?.used === 'number' ? d.free_model_daily_requests.used : null,
          remainingDaily,
          dailyLimit: typeof d.free_model_daily_requests?.limit === 'number' ? d.free_model_daily_requests.limit : null,
          rateLimited: remainingDaily === 0 && Boolean(d.is_free_tier),
        };
      } else {
        openrouterQuota = { valid: false, status: qRes.status };
      }
    } catch {
      // non-fatal
    }
  }

  return res.status(200).json({
    ok: true,
    providers: {
      openrouter: Boolean(orKey),
      ollamaCloud: hasOllamaCloud,
      freemodel: hasFreemodel,
      gemini: hasGemini,
      groq: hasGroq,
      huggingface: hasHf,
    },
    openrouterQuota,
  });
}
