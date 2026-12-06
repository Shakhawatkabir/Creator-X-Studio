export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  const hasOpenRouter = Boolean((process.env.OPENROUTER_API_KEY || '').trim());
  const hasGemini = Boolean((process.env.GEMINI_API_KEY || '').trim());
  const hasGroq = Boolean((process.env.GROQ_API_KEY || '').trim());
  const hasHf = Boolean((process.env.HUGGINGFACE_TOKEN || '').trim());

  return res.status(200).json({
    ok: true,
    providers: {
      openrouter: hasOpenRouter,
      gemini: hasGemini,
      groq: hasGroq,
      huggingface: hasHf,
    },
  });
}
