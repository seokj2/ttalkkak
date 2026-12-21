// 스킬 상세 페이지용 추가 정보(이럴 땐 안 맞아요·라이선스·최근 업데이트). 처음 볼 때 만들어 site_settings 에 저장하고 7일마다 새로 고침
import { admin } from './sbadmin';
import { geminiJson } from './gem';
import type { Skill } from './seed';

// s: 딸깍 S 근거 — 같은 요청을 스킬 없이(before)·스킬 써서(after) 돌린 결과물
export type SkillMeta = { not: string[]; use?: string[]; license: string | null; pushed: string | null; at: number; s?: SkillS };
type Use = { in: number; out: number; cost: number; turns: number; ms: number };
export type SkillS = { task: string; kind?: string; before: string; after: string; beforeM?: string; afterM?: string; beforeText?: string; afterText?: string; usage?: { plain?: Use; skill?: Use }; judge?: { winner?: string; plain?: number; skill?: number; same?: number; total?: number; reasons?: string[]; byAge?: Record<string, { plain: number; skill: number; same: number }>; quotes?: { skill: string[]; plain: string[] } }; evalId?: string };
const key = (repo: string) => 'skillmeta:' + repo.toLowerCase();
const WEEK = 7 * 864e5;

export async function readMeta(repo: string): Promise<SkillMeta | null> {
  const sb = admin();
  if (!sb) return null;
  const { data } = await sb.from('site_settings').select('value').eq('key', key(repo)).maybeSingle();
  if (!data?.value) return null;
  try { return (typeof data.value === 'string' ? JSON.parse(data.value) : data.value) as SkillMeta; } catch { return null; }
}

export const stale = (m: SkillMeta | null, hasUse = true) => !m || Date.now() - m.at > WEEK || (!hasUse && !m.use?.length);

export async function buildMeta(r: Skill, old: SkillMeta | null) {
  const sb = admin();
  if (!sb) return;
  const h: Record<string, string> = { accept: 'application/vnd.github+json', 'user-agent': 'ttalkkak' };
  if (process.env.GITHUB_TOKEN) h.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const g = await fetch(`https://api.github.com/repos/${r.r}`, { headers: h, cache: 'no-store' }).then((x) => (x.ok ? x.json() : null)).catch(() => null) as { license?: { spdx_id?: string } | null; pushed_at?: string } | null;
  let not = old?.not || [];
  let use = old?.use || [];
  if (!not.length || (!r.use?.length && !use.length)) {
    const j = await geminiJson(`AI 스킬을 한국 초보자에게 소개하는 사이트 "딸깍"의 스킬 페이지에 넣을 "이럴 땐 안 맞아요" 목록을 써.
스킬이 원래 하는 일의 범위 밖이거나, 쓰면 오히려 손해인 경우만. 과장 없이, 쉬운 한국어로, 각 35자 안쪽.

저장소: ${r.r}
한 줄 설명: ${r.ko}
소개: ${r.about || ''}
이럴 때 써요: ${(r.use || []).join(', ')}
들어있는 스킬: ${r.sk.map(([n, d]) => `${n}(${d})`).join(', ')}
필요한 것: ${r.need || ''}

"이럴 때 써요"도 같이 써. 실제로 쓸 만한 상황만, 각 30자 안쪽.

JSON: {"use": ["...", "...", "..."], "not": ["...", "...", "..."]} (각 2~3개)`);
    if (!not.length) not = (Array.isArray(j?.not) ? j!.not : []).map(String).filter(Boolean).slice(0, 3);
    if (!use.length) use = (Array.isArray(j?.use) ? j!.use : []).map(String).filter(Boolean).slice(0, 3);
  }
  const lic = g?.license?.spdx_id && g.license.spdx_id !== 'NOASSERTION' ? g.license.spdx_id : old?.license ?? null;
  const meta: SkillMeta = { not, use, license: lic, pushed: g?.pushed_at || old?.pushed || null, at: Date.now(), ...(old?.s ? { s: old.s } : {}) };
  await sb.from('site_settings').upsert({ key: key(r.r), value: meta }, { onConflict: 'key' });
}
