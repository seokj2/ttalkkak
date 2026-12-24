// 릴스에 나왔는데 딸깍에 없는 스킬: 모으기 → 저장소 찾기 → (GitHub Actions skill-want 가 설명·Claude 검사) → 외부 업체 검사 → 모두 통과하면 공개
// 이름마다 site_settings 'want:이름' 에 적어 둠. 누구나 읽을 수 있는 표라서 보낸 사람 정보는 넣지 않음
import type { SupabaseClient } from '@supabase/supabase-js';
import { blocks, repoNow } from '@/scripts/publish/rule.mjs';
import { auditMany, EXT_V, type Ext } from './audits';
import { failed, failers } from './extrule';
import { kindsOf, type Match } from './reelmatch';
import { matchSkills, missingNames, nameKey, sameRepo } from './reelskills';
import { admin } from './sbadmin';
import type { Skill } from './seed';
import { allSkills } from './skills';

const MIN_STARS = 300, MIN_DAYS = 14, LEAD = 5; // 같은 이름 중 둘째보다 별이 5배는 많아야 자동으로 고름
const KEEP = 5 * 864e5; // 저장소를 찾고 이만큼 지나도 검사가 안 되면 승인 요청을 그만 보냄
const MAX_LIVE = 10; // 한 번에 공개하는 최대 개수
type Cand = { r: string; st: number };
export type Want = { name: string; kind: 'skill' | 'app' | 'unsure'; at: string; r?: string; cands?: Cand[]; why?: string; skip?: boolean; picked?: boolean; same?: boolean }; // picked: 관리자가 고름, same: 겹치는 이름이 없는 것까지 봄
export type Group = 'todo' | 'approve' | 'wait' | 'live' | 'etc';
type Row = { r: string; ko: string; about: string | null; sk: unknown; status: 'live' | 'pending' | 'rejected'; checks: (Record<string, unknown> & { ai?: { verdict: string; findings?: { ko: string }[] }; ext?: Ext; why?: string }) | null };
export type WantView = Want & { reels: number; people: number; state: string; group: Group; reasons: string[]; row?: string };

const gh = () => ({ accept: 'application/vnd.github+json', 'user-agent': 'ttalkkak', ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) });
type Repo = { full_name: string; stargazers_count: number; fork: boolean; archived: boolean; created_at: string };

/** 이름으로 저장소를 찾음. 헷갈리면 고르지 않고 후보만 돌려줌. 깃허브가 막으면 null */
export async function findRepo(name: string): Promise<{ r?: string; cands: Cand[]; why?: string } | null> {
  const get = async (p: string) => {
    const r = await fetch('https://api.github.com/' + p, { headers: gh(), cache: 'no-store', signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (!r || r.status === 403 || r.status === 429 || r.status >= 500) return null;
    return r.ok ? await r.json() : {};
  };
  let list: Repo[] = [];
  if (/^[\w.-]+\/[\w.-]+$/.test(name.trim())) {
    const j = await get('repos/' + name.trim());
    if (!j) return null;
    if (j.full_name) list = [j];
  } else {
    // 'How-To' 는 howto 로 붙여 쓴 저장소가 많아 두 가지로 찾음
    const q = name.replace(/\b(skills?|plugins?|guide)\b|스킬|플러그인|가이드/gi, ' ').replace(/[^\w가-힣\s-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || name.slice(0, 60);
    for (const x of new Set([q, q.replace(/-/g, '')])) {
      const j = await get(`search/repositories?q=${encodeURIComponent(x + ' in:name fork:false archived:false')}&sort=stars&per_page=20`);
      if (!j) return null;
      list.push(...(j.items || []));
    }
  }
  const same = [...new Map(list.filter((x) => !x.archived && !x.fork && (sameRepo(name, x.full_name))).map((x) => [x.full_name, x])).values()].sort((a, b) => b.stargazers_count - a.stargazers_count);
  const cands = same.slice(0, 5).map((x) => ({ r: x.full_name, st: x.stargazers_count })), top = same[0];
  if (!top) return { cands, why: '저장소를 못 찾음' };
  if (top.stargazers_count < MIN_STARS) return { cands, why: '별이 적음' };
  if (Date.now() - new Date(top.created_at).getTime() < MIN_DAYS * 864e5) return { cands, why: '만든 지 얼마 안 됨' };
  if (same[1] && same[1].stargazers_count * LEAD > top.stargazers_count) return { cands, why: '같은 이름이 여러 개' };
  return { r: top.full_name, cands };
}

/** 다른 저장소의 모음 속에 이름이 같은 스킬이 있는지 skills.sh 에서 봄. 있으면 그 저장소, 없으면 '', 못 읽으면 null */
export async function sameInside(name: string, repo: string, pub: Set<string>): Promise<string | null> {
  if (/^[\w.-]+\/[\w.-]+$/.test(name.trim())) return ''; // 저장소를 콕 집어 말한 것
  const q = repo.split('/')[1].replace(/-(skills?|plugins?)$/i, '');
  const r = await fetch(`https://skills.sh/api/search?q=${encodeURIComponent(q)}&limit=20`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) }).catch(() => null);
  const j = r?.ok ? ((await r.json().catch(() => null)) as { skills?: { source?: string; name?: string; installs?: number }[] } | null) : null;
  if (!Array.isArray(j?.skills)) return null;
  const hit = j.skills.filter((x) => x.source && x.name && sameRepo(name, 'x/' + x.name)).map((x) => ({ r: String(x.source), n: Number(x.installs) || 0 }));
  const mine = Math.max(0, ...hit.filter((x) => x.r.toLowerCase() === repo.toLowerCase()).map((x) => x.n));
  // 거의 안 쓰는 복사본은 무시. 딸깍에 이미 있는 모음이거나, 고른 것보다 많이 쓰면 헷갈리는 것
  return hit.filter((x) => x.r.toLowerCase() !== repo.toLowerCase() && x.n >= 1000 && (pub.has(x.r.toLowerCase()) || x.n > mine)).sort((a, b) => b.n - a.n)[0]?.r || '';
}

const json = (v: unknown) => { try { return (typeof v === 'string' ? JSON.parse(v) : v) as Want; } catch { return null; } };
async function records(sb: SupabaseClient) {
  const { data, error } = await sb.from('site_settings').select('key,value').like('key', 'want:%').limit(1000);
  if (error) throw new Error(error.message);
  return new Map((data || []).flatMap((x) => { const w = json(x.value); return w?.name ? [[String(x.key).slice(5), w] as const] : []; }));
}
const save = async (sb: SupabaseClient, k: string, w: Want) => {
  const { error } = await sb.from('site_settings').upsert({ key: 'want:' + k, value: w });
  if (error) throw new Error(error.message);
};
async function rowsOf(sb: SupabaseClient, repos: string[]) {
  const out = new Map<string, Row>();
  for (let i = 0; i < repos.length; i += 50) {
    const { data, error } = await sb.from('skills_extra').select('r,ko,about,sk,status,checks').in('r', repos.slice(i, i + 50));
    if (error) throw new Error(error.message);
    for (const x of (data || []) as Row[]) out.set(x.r.toLowerCase(), x);
  }
  return out;
}

/** 릴스마다 딸깍에 없는 이름 */
async function fromReels(sb: SupabaseClient, all: Skill[]) {
  const { data, error } = await sb.from('ig_reels').select('reel_id,result').order('created_at', { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  return (data || []).flatMap((x) => {
    const m = x.result as (Match & { pending?: boolean }) | null;
    if (!m || m.pending || !m.skillIntro || m.via !== 'video' || m.apps || !m.names?.length) return [];
    const names = missingNames(m.names, all).filter((s) => s.length <= 60 && nameKey(s));
    return names.length ? [{ id: String(x.reel_id), names, script: m.script || m.summary }] : [];
  });
}

// 관리자가 골랐거나, 겹치는 이름이 없는 것까지 본 것만 검사·공개로 넘김
const sure = (x: Want) => !!x.r && !x.skip && x.kind === 'skill' && (!!x.picked || !!x.same);

/** 검사할 저장소 (GitHub Actions 가 가져감) */
export async function toCheck(): Promise<string[]> {
  const sb = admin();
  if (!sb) return [];
  const w = [...(await records(sb)).values()].filter((x) => sure(x) && Date.now() - new Date(x.at).getTime() < KEEP);
  const rows = await rowsOf(sb, w.map((x) => x.r!)), known = new Set((await allSkills()).map((s) => s.r.toLowerCase()));
  return [...new Set(w.map((x) => x.r!))].filter((r) => { const o = rows.get(r.toLowerCase()); return !known.has(r.toLowerCase()) && (!o || (o.status === 'pending' && !o.checks?.ai)); }).slice(0, 10);
}

/** 이름 모으기와 저장소 찾기 */
async function gather(sb: SupabaseClient, end: number) {
  const all = await allSkills(), have = await records(sb);
  const pub = new Set(all.map((s) => s.r.toLowerCase()));
  let found = 0;
  for (const x of (await fromReels(sb, all)).slice(0, 200)) {
    if (Date.now() > end) break;
    const fresh = x.names.filter((s) => !have.has(nameKey(s))).slice(0, 12);
    if (!fresh.length) continue;
    const k = await kindsOf(fresh, x.script);
    if (!k) continue; // 다음에 다시
    for (const name of fresh) {
      const w: Want = { name, kind: k.skills.includes(name) ? 'skill' : k.apps.some((a) => a.name === name) ? 'app' : 'unsure', at: new Date().toISOString() };
      await save(sb, nameKey(name), w);
      have.set(nameKey(name), w);
    }
  }
  for (const [k, w] of have) {
    if (Date.now() > end || found >= 8) break;
    if (w.kind !== 'skill' || w.skip || w.why || w.picked || w.same || (w.r && pub.has(w.r.toLowerCase()))) continue;
    const at = new Date().toISOString();
    // picked 를 적기 전에 관리자가 직접 넣은 것 (봇이 찾은 첫 후보가 아님)
    if (w.r && w.r !== w.cands?.[0]?.r) { await save(sb, k, { ...w, picked: true }); continue; }
    const f = w.r ? { r: w.r, cands: w.cands || [] } : await findRepo(w.name);
    if (!f) break; // 깃허브 한도
    found++;
    if (!f.r) { await save(sb, k, { ...w, ...f, at }); continue; }
    const other = await sameInside(w.name, f.r, pub);
    if (other === null) continue; // 못 읽었으면 넘기지 않고 다음에 다시
    if (!other) { await save(sb, k, { ...w, ...f, same: true, at }); continue; }
    const { r, ...rest } = w; // eslint-disable-line @typescript-eslint/no-unused-vars
    await save(sb, k, { ...rest, cands: [{ r: other, st: 0 }, ...f.cands.filter((c) => c.r !== other)].slice(0, 5), why: '이름이 같은 스킬이 여러 개', at });
  }
  return found;
}

/** Claude 검사가 끝난 것에 외부 업체 결과를 붙이고, 걸린 것이 하나도 없으면 공개 */
export async function publishWant(sb: SupabaseClient): Promise<string[]> {
  if (process.env.WANT_AUTO_PUBLISH === '0') return [];
  const w = [...(await records(sb)).values()].filter(sure);
  const names = [...new Set(w.map((x) => x.r!))];
  const ready = [...(await rowsOf(sb, names)).values()].filter((x) => x.status === 'pending' && x.checks?.ai);
  const need = ready.filter((x) => x.checks!.ext?.v !== EXT_V);
  if (need.length) await auditMany(need.map((x) => x.r), async (r, ext) => {
    const { data } = await sb.from('skills_extra').select('checks').eq('r', r).single();
    const { error } = await sb.from('skills_extra').update({ checks: { ...((data?.checks as object) || {}), ext } }).eq('r', r).eq('status', 'pending');
    if (error) throw new Error(error.message);
  }, 20_000);
  const live: string[] = [];
  for (const x of (await rowsOf(sb, ready.map((y) => y.r))).values()) {
    if (live.length >= MAX_LIVE) break;
    if (x.status !== 'pending' || !passed(x) || (await repoNow(x.r, process.env.GITHUB_TOKEN))) continue;
    const { data } = await sb.from('skills_extra').update({ status: 'live', updated_at: new Date().toISOString() }).eq('r', x.r).eq('status', 'pending').select('r');
    if (data?.length) live.push(x.r);
  }
  return live;
}
// 사람이 안 보고 공개하는 것이라, 외부 업체는 한 곳만 실패해도 멈춤
const stops = (x: Row) => { const f = failers(x.checks?.ext); return [...blocks(x).filter((w) => w !== '외부 업체 실패'), ...f.map((n) => n + ' 실패')]; };
const passed = (x: Row) => x.checks?.ai?.verdict === 'ok' && x.checks.ext?.v === EXT_V && !failed(x.checks.ext) && !stops(x).length;

/** 처음부터 끝까지 한 번 */
export async function runWant() {
  const sb = admin();
  if (!sb) return { error: 'no db' };
  const found = await gather(sb, Date.now() + 40_000);
  return { found, live: await publishWant(sb) };
}

/** 관리자 화면 */
export async function listWant(): Promise<WantView[]> {
  const sb = admin();
  if (!sb) return [];
  const all = await allSkills(), [have, reels] = await Promise.all([records(sb), fromReels(sb, all)]);
  const seen = new Map<string, { name: string; ids: Set<string> }>();
  for (const x of reels) for (const s of x.names) { const k = nameKey(s); if (!seen.has(k)) seen.set(k, { name: s, ids: new Set() }); seen.get(k)!.ids.add(x.id); }
  const ids = [...new Set(reels.map((x) => x.id))], who = new Map<string, Set<string>>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await sb.from('ig_dm_log').select('reel_id,sender').in('reel_id', ids.slice(i, i + 100)).limit(1000);
    for (const x of data || []) { const k = String(x.reel_id); if (!who.has(k)) who.set(k, new Set()); who.get(k)!.add(String(x.sender)); }
  }
  const rows = await rowsOf(sb, [...have.values()].flatMap((w) => (w.r ? [w.r] : [])));
  const pub = new Map(all.map((s) => [s.r.toLowerCase(), s]));
  return [...new Set([...seen.keys(), ...have.keys()])].map((k): WantView => {
    const s = seen.get(k), w: Want = have.get(k) || { name: s!.name, kind: 'unsure', at: '' };
    const people = new Set([...(s?.ids || [])].flatMap((id) => [...(who.get(id) || [])]));
    return { ...w, reels: s?.ids.size || 0, people: people.size, ...stateOf(w, have.has(k), w.r ? rows.get(w.r.toLowerCase()) : undefined, w.r ? pub.get(w.r.toLowerCase()) : undefined) };
  }).sort((a, b) => b.people - a.people || b.reels - a.reels || b.at.localeCompare(a.at));
}
const plain = (s: string) => ({ 'Claude caution': '설치 전에 주의할 점이 있음', 'Claude danger': '위험한 내용이 있음', 'Claude unknown': '일부를 읽지 못함' } as Record<string, string>)[s] || s;
function stateOf(w: Want, known: boolean, x?: Row, s?: Skill): Pick<WantView, 'state' | 'group' | 'reasons' | 'row'> {
  const v = (state: string, group: Group, reasons: string[] = []) => ({ state, group, reasons, ...(x ? { row: x.status } : {}) });
  if (w.skip) return v('뺐어요', 'etc');
  if (s) return v(matchSkills([w.name], [s]).length ? '딸깍에 공개됨' : '딸깍에 있지만 이름이 달라 봇이 못 찾음', 'live');
  if (!known) return v('아직 살펴보기 전', 'wait');
  if (x?.status === 'rejected') return v('공개하지 않기로 함', 'etc', x.checks?.why ? [x.checks.why] : []);
  if (x?.checks?.ai) {
    if (passed(x)) return v('검사 통과, 곧 공개', 'wait');
    if (x.checks.ext?.v !== EXT_V) return v('외부 업체 검사 기다리는 중', 'wait');
    return v('검사에 걸려서 멈춤', 'todo', [...stops(x).map(plain), ...(x.checks.ai.findings || []).slice(0, 3).map((f) => f.ko)]);
  }
  if (w.r && !sure(w)) return v('같은 이름이 있는지 보는 중', 'wait');
  if (w.r) return Date.now() - new Date(w.at).getTime() < KEEP ? v('보안 검사 승인 필요', 'approve') : v('승인 기간이 지남', 'todo');
  if (w.kind === 'app') return v('스킬이 아니라 앱', 'etc');
  return w.kind === 'unsure' ? v('스킬인지 확실하지 않음', 'etc') : w.why ? v('어느 것인지 골라주세요', 'todo', [w.why]) : v('찾는 중', 'wait');
}

/** 관리자가 저장소를 고르거나 뺌 */
export async function editWant(name: string, act: 'pick' | 'skip' | 'retry', repo = ''): Promise<string> {
  const sb = admin(), k = nameKey(name);
  if (!sb || !k) return '잘못된 이름';
  const old = (await records(sb)).get(k) || { name: name.slice(0, 60), kind: 'unsure' as const, at: '' }, at = new Date().toISOString();
  if (act === 'skip') { await save(sb, k, { ...old, skip: true }); return ''; }
  if (act === 'retry') { await save(sb, k, { name: old.name, kind: 'skill', at, ...(old.r ? { r: old.r, cands: old.cands, picked: old.picked, same: old.same } : {}) }); return ''; }
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return '저장소 이름을 확인해주세요';
  const r = await fetch('https://api.github.com/repos/' + repo, { headers: gh(), cache: 'no-store' }).catch(() => null);
  const full = r?.ok ? String((await r.json()).full_name || '') : '';
  if (!full) return '저장소를 못 찾았어요';
  await save(sb, k, { name: old.name, kind: 'skill', at, r: full, cands: old.cands, picked: true });
  return '';
}
