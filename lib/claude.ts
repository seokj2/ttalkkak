// Claude API (프롬프트 자동 검증용). 키는 Vercel 환경 변수 ANTHROPIC_API_KEY
export const CLAUDE_MODEL = 'claude-opus-5-5';

export async function claude(prompt: string, opts: { model?: string; max?: number; system?: string; search?: number; images?: string[] } = {}) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return { ok: false as const, error: 'no key' };
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: opts.model || CLAUDE_MODEL, max_tokens: opts.max || 4000,
      ...(opts.system ? { system: opts.system } : {}),
      ...(opts.search ? { tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: opts.search }] } : {}),
      messages: [{ role: 'user', content: opts.images?.length ? [...opts.images.map((data) => ({ type: 'image', source: { type: 'base64', media_type: data.startsWith('iVBOR') ? 'image/png' : data.startsWith('UklGR') ? 'image/webp' : 'image/jpeg', data } })), { type: 'text', text: prompt }] : prompt }],
    }),
    cache: 'no-store',
  });
  const j = (await r.json().catch(() => null)) as { content?: { type: string; text?: string }[]; usage?: unknown; error?: { message?: string }; model?: string } | null;
  if (!r.ok || !j) return { ok: false as const, error: j?.error?.message || 'HTTP ' + r.status };
  return { ok: true as const, text: (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join(''), usage: j.usage, model: j.model };
}
