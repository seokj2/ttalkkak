// 3단계: skills.sh 가 공개하는 외부 보안 업체(Gen·Socket·Snyk 등) 검사 결과를 저장소별로 모음
import { getVercelOidcToken } from '@vercel/oidc';

const API = 'https://skills.sh/api/v1/skills';
export const EXT_V = 2;
const TOP = 10; // 저장소 하나에서 설치 많은 스킬부터 이만큼만
export type Ext = {
  v: number; at: string;
  total: number; // skills.sh 에 있는 스킬 수 (0이면 등록 안 됨)
  seen: number; // 결과를 받은 스킬 수
  by: Record<string, { pass: number; warn: number; fail: number }>;
  ack?: boolean; // 관리자가 보고 괜찮다고 한 것
  flags: { skill: string; by: string; status: 'warn' | 'fail'; risk?: string; note?: string; url: string }[];
};
type Audit = { provider?: string; slug?: string; status?: string; summary?: string; riskLevel?: string };
class Limited extends Error {}

async function get(url: string, token: string) {
  const r = await fetch(url, { headers: { authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(15_000) });
  if (r.status === 404) return null;
  if (r.status === 429) throw new Limited('429');
  if (!r.ok) throw new Error('skills.sh ' + r.status);
  return r.json();
}
const path = (id: string) => id.split('/').map(encodeURIComponent).join('/');

export async function audit(repo: string, token: string): Promise<Ext> {
  const out: Ext = { v: EXT_V, at: new Date().toISOString(), total: 0, seen: 0, by: {}, flags: [] };
  const list = (await get(`${API}?view=all-time&per_page=100&source=${encodeURIComponent(repo)}`, token)) as { data?: { id: string; name?: string; slug?: string; installs?: number }[]; skills?: { id: string; name?: string; slug?: string; installs?: number }[]; pagination?: { total?: number } } | null;
  const items = list?.data || list?.skills || [];
  out.total = Math.max(items.length, list?.pagination?.total || 0);
  const top = [...items].sort((a, b) => (b.installs || 0) - (a.installs || 0)).slice(0, TOP);
  const res = await Promise.all(top.map((s) => get(`${API}/audit/${path(s.id)}`, token).then((j) => ({ s, audits: ((j as { audits?: Audit[] } | null)?.audits || []) }))));
  for (const { s, audits } of res) {
    if (audits.length) out.seen++;
    for (const a of audits) {
      const by = String(a.provider || a.slug || '').slice(0, 40);
      const st = a.status === 'fail' || a.status === 'warn' ? a.status : a.status === 'pass' ? 'pass' : null;
      if (!by || !st) continue;
      (out.by[by] ||= { pass: 0, warn: 0, fail: 0 })[st]++;
      if (st !== 'pass') out.flags.push({ skill: String(s.name || s.slug || s.id).slice(0, 80), by, status: st, risk: a.riskLevel ? String(a.riskLevel).slice(0, 12) : undefined, note: a.summary ? String(a.summary).slice(0, 600) : undefined, url: `https://skills.sh/${path(s.id)}/security/${encodeURIComponent(String(a.slug || ''))}` });
    }
  }
  out.flags = out.flags.sort((a, b) => rank(b) - rank(a)).slice(0, 12);
  return out;
}

const rank = (f: Ext['flags'][number]) => (f.status === 'fail' ? 10 : 0) + (f.risk === 'CRITICAL' ? 3 : f.risk === 'HIGH' ? 2 : 0) + (/^(Gen|Socket)/.test(f.by) ? 1 : 0);

/** 시간 안에서 되는 만큼만. 한도에 걸리면 멈추고 다음 호출로 */
export async function auditMany(repos: string[], save: (repo: string, e: Ext) => Promise<void>, ms = 45_000) {
  const token = await getVercelOidcToken();
  const end = Date.now() + ms;
  let n = 0, i = 0, limited = false;
  const errors: string[] = [];
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (i < repos.length && Date.now() < end && !limited) {
      const repo = repos[i++];
      try { await save(repo, await audit(repo, token)); n++; } catch (e) { if (e instanceof Limited) limited = true; else errors.push(`${repo}: ${String((e as Error).message).slice(0, 80)}`); }
    }
  }));
  return { n, limited, errors: errors.slice(0, 5), failed: errors.length };
}
