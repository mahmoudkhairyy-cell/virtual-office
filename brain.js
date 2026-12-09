// brain.js — بيربط الموظفين بالخدمة اللي على السيرفر (المفتاح مش هنا).

const API_BASE = 'https://virtual-office-api.vercel.app';
const TIMEOUT_MS = 60000;

export async function askEmployee({ member, prompt, history }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(API_BASE + '/api/work', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: member.name,
        roleTitle: member.title,
        role: member.role || member.responsibilities || '',
        prompt,
        history: Array.isArray(history) ? history : [],
      }),
      signal: ctrl.signal,
    });
    const data = await r.json().catch(() => null);
    if (!r.ok || !data || !data.ok) {
      return {
        ok: false,
        error: (data && data.error) || 'http',
        message: (data && data.message) || 'الخدمة مش راضية ترد دلوقتي. جرّب تاني.',
      };
    }
    return { ok: true, text: data.text, ms: data.ms || 0, model: data.model || '' };
  } catch (e) {
    return {
      ok: false,
      error: 'network',
      message: 'مفيش اتصال بالخدمة. اتأكد من النت وجرّب تاني.',
    };
  } finally {
    clearTimeout(timer);
  }
}
