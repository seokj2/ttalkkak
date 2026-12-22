// 스킬 목록 = 처음 넣은 목록(seed) + DB(자동 수집·관리자 수정). DB 쪽이 같은 저장소면 덮어씀
import { cache } from 'react';
import { SKILLS, type Skill } from './seed';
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
  cat: String(r.cat || '스킬 모음집'),
  kw: String(r.kw || ''),
  status: (r.status as SkillRow['status']) || 'pending',
  source: (r.source as string) || undefined,
  checks: (r.checks as Record<string, unknown>) || undefined,
  created_at: (r.created_at as string) || undefined,
});

export async function dbSkills(status?: SkillRow['status']): Promise<SkillRow[]> {
  const sb = admin();
  if (!sb) return [];
  let q = sb.from('skills_extra').select('*').order('created_at', { ascending: false }).limit(1000);
  if (status) q = q.eq('status', status);
  const { data, error } = await q;
  if (error) return [];
  return (data || []).map(fromRow);
}

// DB로 들어온 스킬 중 한국어 전용
const KR_REPOS = new Set(['epoko77-ai/im-not-ai']);

/** 사이트에 보이는 스킬 전체 */
export const allSkills = cache(async (): Promise<Skill[]> => {
  const db = await dbSkills();
  const byRepo = new Map(db.map((d) => [d.r.toLowerCase(), d]));
  const hidden = new Set(db.filter((d) => d.status === 'rejected').map((d) => d.r.toLowerCase()));
  const base = SKILLS.filter((s) => !hidden.has(s.r.toLowerCase())).map((s) => {
    const d = byRepo.get(s.r.toLowerCase());
    return d && d.status === 'live' ? { ...s, ...strip(d), id: s.id, out: strip(d).out || s.out } : s;
  });
  const known = new Set(SKILLS.map((s) => s.r.toLowerCase()));
  const extra = db.filter((d) => d.status === 'live' && !known.has(d.r.toLowerCase())).map(strip);
  return [...base, ...extra].map((s) => (s.kr || !KR_REPOS.has(s.r.toLowerCase()) ? s : { ...s, kr: true }));
});

function strip(d: SkillRow): Skill {
  const { status, source, checks, created_at, ...s } = d; // eslint-disable-line @typescript-eslint/no-unused-vars
  const out = typeof checks?.out === 'string' ? checks.out : undefined;
  return out ? { ...s, out } : s;
}
