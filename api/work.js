// api/work.js — backend for the office AI employees.
// The Gemini key sits in the Vercel environment (GEMINI_API_KEY), never in the page.

const MODEL = process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
const ALLOWED_ORIGINS = [
  'https://mahmoudkhairyy-cell.github.io',
  'http://localhost:8080',
  'http://127.0.0.1:8080',
  'http://localhost:5173',
];

const MAX_PROMPT = 1200;
const MAX_ROLE = 800;
const MAX_HISTORY = 2;

const WINDOW_MS = 60 * 60 * 1000;
const PER_WINDOW = 40;
const hits = new Map();

function cors(res, origin) {
  const ok = ALLOWED_ORIGINS.indexOf(origin) !== -1;
  res.setHeader('Access-Control-Allow-Origin', ok ? origin : ALLOWED_ORIGINS[0]);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
}

function rateLimited(ip) {
  const now = Date.now();
  const row = hits.get(ip);
  if (!row || row.resetAt < now) {
    hits.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  row.count += 1;
  return row.count > PER_WINDOW;
}

function clean(v, max) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function systemPrompt(name, roleTitle, role) {
  return [
    'انت ' + (name || 'موظف') + '، ' + (roleTitle || 'موظف') + ' في مكتب صغير شغال بالذكاء الاصطناعي.',
    role ? 'شغلك بالتحديد: ' + role : '',
    'قواعد الرد:',
    '- اكتب بالمصري البسيط زي ما حد بيكلم زميله في الشغل.',
    '- من غير مقدمات ولا اعتذار ولا كلام فاضي. ادخل في الموضوع.',
    '- النتيجة تكون جاهزة للاستخدام فوراً: نص يقدر يبعته أو ينفذه على طول.',
    '- لو المهمة ناقصة معلومة، اشتغل بالمعقول واذكر الافتراض في سطر واحد في الآخر.',
    '- متعديش 200 كلمة إلا لو المهمة طلبت تفصيل صريح.',
    '- لو المهمة مش من شغلك، قول في سطر واحد مين في المكتب المفروض يعملها، وبعدين ساعد بأول خطوة.',
  ].filter(Boolean).join('\n');
}

module.exports = async (req, res) => {
  const origin = req.headers.origin || '';
  cors(res, origin);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    res.status(500).json({ ok: false, error: 'nokey', message: 'الخدمة مش متظبطة على السيرفر.' });
    return;
  }

  if (req.method === 'GET') {
    res.status(200).json({ ok: true, ready: true, model: MODEL });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'method', message: 'الطلب لازم يكون POST.' });
    return;
  }

  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (rateLimited(ip)) {
    res.status(429).json({ ok: false, error: 'busy', message: 'شغل النهاردة كتير على الخدمة المجانية. جرّب بعد شوية.' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (e) { body = null; }
  }
  if (!body || typeof body !== 'object') {
    res.status(400).json({ ok: false, error: 'badbody', message: 'مفيش بيانات في الطلب.' });
    return;
  }

  const prompt = clean(body.prompt, MAX_PROMPT);
  if (!prompt) {
    res.status(400).json({ ok: false, error: 'emptytask', message: 'اكتب المهمة الأول.' });
    return;
  }

  const contents = [];
  const history = Array.isArray(body.history) ? body.history.slice(-MAX_HISTORY) : [];
  history.forEach((h) => {
    const p = clean(h && h.prompt, MAX_PROMPT);
    const r = clean(h && h.result, 2000);
    if (!p || !r) return;
    contents.push({ role: 'user', parts: [{ text: p }] });
    contents.push({ role: 'model', parts: [{ text: r }] });
  });
  contents.push({ role: 'user', parts: [{ text: prompt }] });

  const generationConfig = { temperature: 0.75, maxOutputTokens: 1400 };
  if (MODEL.indexOf('lite') === -1) generationConfig.thinkingConfig = { thinkingBudget: 0 };

  const started = Date.now();
  try {
    const r = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent?key=' + key,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt(clean(body.name, 60), clean(body.roleTitle, 80), clean(body.role, MAX_ROLE)) }] },
          contents,
          generationConfig,
        }),
      }
    );

    const data = await r.json().catch(() => null);

    if (!r.ok || !data) {
      const status = (data && data.error && data.error.code) || r.status;
      const msg = (data && data.error && data.error.message) || 'unknown';
      const busy = status === 429;
      res.status(busy ? 429 : 502).json({
        ok: false,
        error: busy ? 'busy' : 'model',
        message: busy
          ? 'الخدمة المجانية مشغولة دلوقتي. جرّب تاني بعد دقيقة.'
          : 'الموظف مش قادر يرد دلوقتي. جرّب تاني.',
        detail: String(msg).slice(0, 200),
      });
      return;
    }

    const cand = data.candidates && data.candidates[0];
    const text = cand && cand.content && Array.isArray(cand.content.parts)
      ? cand.content.parts.map((p) => p.text || '').join('').trim()
      : '';

    if (!text) {
      res.status(502).json({ ok: false, error: 'empty', message: 'الموظف مردش بحاجة. جرّب تكتب المهمة بشكل أوضح.' });
      return;
    }

    res.status(200).json({ ok: true, text, model: MODEL, ms: Date.now() - started });
  } catch (e) {
    res.status(502).json({ ok: false, error: 'network', message: 'مش قادر أوصل للخدمة. جرّب تاني.' });
  }
};
