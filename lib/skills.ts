// 스킬 목록 = 처음 넣은 목록(seed) + DB(자동 수집·관리자 수정). DB 쪽이 같은 저장소면 덮어씀
import { cache } from 'react';
import { SKILLS, skillCat, type Skill } from './seed';
import { admin } from './sbadmin';

export type SkillRow = Skill & { status: 'live' | 'pending' | 'rejected'; source?: string; checks?: Record<string, unknown>; created_at?: string };

export const fromRow = (r: Record<string, unknown>): SkillRow => ({
  id: String(r.id),
  r: String(r.r),
  ko: String(r.ko || ''),
  about: (r.about as string) || undefined,
  use: Array.isArray(r.use) ? (r.use as string[]) : undefined,
  need: (r.need as string) || undefined,
  st: Number(r.st) || 0,
  sk: Array.isArray(r.sk) ? (r.sk as [string, string][]) : [],
  cat: skillCat({ cat: String(r.cat || ''), out: String((r.checks as { out?: string } | null)?.out || ''), ko: String(r.ko || ''), kw: String(r.kw || '') }),
  kw: String(r.kw || ''),
  status: (r.status as SkillRow['status']) || 'pending',
  source: (r.source as string) || undefined,
  checks: (r.checks as Record<string, unknown>) || undefined,
  created_at: (r.created_at as string) || undefined,
});

export async function dbSkills(status?: SkillRow['status']): Promise<SkillRow[]> {
  const sb = admin();
  if (!sb) return [];
  const out: SkillRow[] = [];
  // 한 번에 1000줄까지만 와서 나눠 읽음
  for (let o = 0; ; o += 1000) {
    let q = sb.from('skills_extra').select('*').order('created_at', { ascending: false }).order('id').range(o, o + 999);
    if (status) q = q.eq('status', status);
    const { data, error } = await q;
    if (error) return out;
    out.push(...(data || []).map(fromRow));
    if ((data || []).length < 1000) return out;
  }
}

/** 공개된 것. 검사 결과 전체는 무거워서 결과물 종류만 받음 */
async function liveSkills(): Promise<SkillRow[]> {
  const sb = admin(), out: SkillRow[] = [];
  if (!sb) return out;
  for (let o = 0; ; o += 1000) {
    const { data, error } = await sb.from('skills_extra').select('id,r,ko,about,use,need,st,sk,cat,kw,status,out:checks->out').eq('status', 'live').order('id').range(o, o + 999);
    if (error) return dbSkills('live');
    out.push(...(data || []).map((x) => fromRow({ ...x, checks: { out: x.out } })));
    if ((data || []).length < 1000) return out;
  }
}

/** 목록·검색 화면에 보낼 만큼만 (전체를 보내면 화면이 무거움) */
export const slim = (list: Skill[]): Skill[] => list.map(({ id, r, ko, st, cat, kw, kr, out, sk }) => ({ id, r, ko, st, cat, kw, ...(kr ? { kr } : {}), ...(out ? { out } : {}), sk: sk.slice(0, kr ? 14 : 4).map(([n, d]): [string, string] => [n, (d || '').slice(0, 40)]) }));

/** 목록에서 뺀 저장소 이름만 */
async function hiddenRepos(): Promise<Set<string>> {
  const sb = admin(), out = new Set<string>();
  if (!sb) return out;
  for (let o = 0; ; o += 1000) {
    const { data, error } = await sb.from('skills_extra').select('r').eq('status', 'rejected').order('id').range(o, o + 999);
    for (const x of data || []) out.add(String(x.r).toLowerCase());
    if (error || (data || []).length < 1000) return out;
  }
}

// DB로 들어온 스킬 중 한국어 전용
const KR_REPOS = new Set(['epoko77-ai/im-not-ai']);

/** 관리자가 '없는 스킬' 화면에서 골라 준 이름 (저장소 소문자 → 이름들) */
async function aliases(): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  const { data } = (await admin()?.from('site_settings').select('value').like('key', 'want:%').eq('value->>picked', 'true').limit(1000)) || {};
  for (const x of data || []) {
    const w = x.value as { name?: string; r?: string; skip?: boolean } | null;
    if (w?.name && w.r && !w.skip) out.set(w.r.toLowerCase(), [...(out.get(w.r.toLowerCase()) || []), w.name]);
  }
  return out;
}

/** 사이트에 보이는 스킬 전체 */
export const allSkills = cache(async (): Promise<Skill[]> => {
  // 검토 대기 중인 것은 읽지 않음 (수백 개라 화면이 느려짐)
  const [db, hidden, alias] = await Promise.all([liveSkills(), hiddenRepos(), aliases()]);
  const byRepo = new Map(db.map((d) => [d.r.toLowerCase(), d]));
  const base = SKILLS.filter((s) => !hidden.has(s.r.toLowerCase())).map((s) => {
    const d = byRepo.get(s.r.toLowerCase());
    return d ? { ...s, ...strip(d), id: s.id, out: strip(d).out || s.out } : s;
  });
  const known = new Set(SKILLS.map((s) => s.r.toLowerCase()));
  const extra = db.filter((d) => !known.has(d.r.toLowerCase())).map(strip);
  return [...base, ...extra].map((s) => (s.kr || !KR_REPOS.has(s.r.toLowerCase()) ? s : { ...s, kr: true })).map((s) => { const a = alias.get(s.r.toLowerCase()); return a ? { ...s, alias: a } : s; });
});

function strip(d: SkillRow): Skill {
  const { status, source, checks, created_at, ...s } = d; // eslint-disable-line @typescript-eslint/no-unused-vars
  const out = typeof checks?.out === 'string' ? checks.out : undefined;
  return out ? { ...s, out } : s;
}
