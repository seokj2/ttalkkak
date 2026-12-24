// 스킬 상세 페이지용 추가 정보(이럴 땐 안 맞아요·라이선스·최근 업데이트). 처음 볼 때 만들어 site_settings 에 저장하고 7일마다 새로 고침
import { admin } from './sbadmin';
import { geminiJson } from './gem';
import type { Skill } from './seed';
import type { Ext } from './audits';
import { failed } from './extrule';

// s: 딸깍 S 근거 — 같은 요청을 스킬 없이(before)·스킬 써서(after) 돌린 결과물
export type SkillMeta = { not: string[]; use?: string[]; license: string | null; pushed: string | null; at: number; s?: SkillS; chk?: Check; ai?: AiCheck; ext?: Ext };
// Claude가 읽은 결과 (scripts/check/run.mjs 가 저장)
export type AiCheck = { v: number; verdict: 'ok' | 'caution' | 'danger'; findings: { type: string; file: string; quote: string; ko: string }[]; hash: string; files: number; of: number; tok: number; at: string };
// 설치 전 확인: 스킬 폴더 안 파일을 규칙으로 훑은 결과 (안전 보증 아님). skills=본 스킬 수, all=전체 스킬 수
export type Check = { skills: number; all: number; scripts: number; net: boolean; key: boolean; bad: string[]; v?: number };
type Use = { in: number; out: number; cost: number; turns: number; ms: number };
export type SkillS = { task: string; kind?: string; before: string; after: string; beforeM?: string; afterM?: string; beforeText?: string; afterText?: string; usage?: { plain?: Use; skill?: Use }; judge?: { winner?: string; plain?: number; skill?: number; same?: number; total?: number; reasons?: string[]; byAge?: Record<string, { plain: number; skill: number; same: number }>; quotes?: { skill: string[]; plain: string[] } }; evalId?: string };
export const CHK_V = 3;
const key = (repo: string) => 'skillmeta:' + repo.toLowerCase();
const WEEK = 7 * 864e5;

export async function readMeta(repo: string): Promise<SkillMeta | null> {
  const sb = admin();
  if (!sb) return null;
  const { data } = await sb.from('site_settings').select('value').eq('key', key(repo)).maybeSingle();
  let m: SkillMeta | null = null;
  try { m = data?.value ? ((typeof data.value === 'string' ? JSON.parse(data.value) : data.value) as SkillMeta) : null; } catch { /* 다시 만듦 */ }
  if (m?.ai && m.ext) return m;
  // 막 공개돼 아직 정리되지 않은 스킬도 위험 표시가 빠지지 않게, 후보일 때 받은 검사 결과를 씀 (at 0 = 곧 다시 만듦)
  const { data: row } = await sb.from('skills_extra').select('checks').eq('r', repo).maybeSingle();
  const c = (row?.checks || {}) as { ai?: AiCheck; ext?: Ext; license?: string | null };
  if (!c.ai && !c.ext) return m;
  return { ...(m || { not: [], license: c.license && c.license !== 'NOASSERTION' ? c.license : null, pushed: null, at: 0 }), ai: m?.ai || c.ai, ext: m?.ext || c.ext };
}

/** 설치 전에 이유를 읽고 확인해야 하는 스킬: bad=설치 비추천, look=주의 필요 */
export function riskOf(m: SkillMeta | null): '' | 'look' | 'bad' {
  if (m?.ai?.verdict === 'danger') return 'bad';
  return m?.chk?.bad.length || m?.ai?.verdict === 'caution' || (failed(m?.ext) && !m?.ext?.ack) ? 'look' : '';
}

export const stale = (m: SkillMeta | null, hasUse = true) => !m || Date.now() - m.at > WEEK || (!hasUse && !m.use?.length) || m.chk?.v !== CHK_V;

// 줄 맨 앞에서 실제로 실행되는 명령만 봄. 문구("쿠키", "이전 지시 무시" 등)로 찾으면 조심하라는 설명까지 걸려서 뺌
const BAD: [RegExp, string][] = [
  [/^[ \t]*(\$ )?(sudo )?(curl|wget)\b[^\n|#]{0,200}\|\s*(sudo\s+)?(ba|z)?sh\b/m, '인터넷에서 받은 코드를 바로 실행'],
  [/^[ \t]*(\$ )?(sudo )?rm\s+-[a-z]*r[a-z]*\s+["']?(~|\$HOME|\/)["']?\/?\*?\s*$/m, '컴퓨터 폴더를 통째로 삭제'],
  [/^[ \t]*(\$ )?[^\n#"'`]{0,200}base64\s+(-d|--decode)\s*\|\s*(ba|z)?sh\b/m, '숨겨진 코드를 풀어서 실행'],
];
const SCRIPT = /\.(sh|bash|zsh|ps1|bat|cmd|py|js|mjs|cjs|ts|rb|pl)$/i;

async function check(repo: string): Promise<Check | null> {
  const h: Record<string, string> = { accept: 'application/vnd.github+json', 'user-agent': 'ttalkkak' };
  if (process.env.GITHUB_TOKEN) h.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const t = await fetch(`https://api.github.com/repos/${repo}/git/trees/HEAD?recursive=1`, { headers: h, cache: 'no-store' });
  if (!t.ok) return null;
  const tree = (((await t.json()) as { tree?: { path: string; type: string; size?: number }[] }).tree || []).filter((x) => x.type === 'blob');
  const mds = tree.filter((x) => /(^|\/)SKILL\.md$/i.test(x.path)).sort((a, b) => a.path.split('/').length - b.path.split('/').length);
  if (!mds.length) return { skills: 0, all: 0, scripts: 0, net: false, key: false, bad: [], v: CHK_V };
  const dirs = mds.map((x) => x.path.replace(/SKILL\.md$/i, ''));
  const scripts = tree.filter((x) => SCRIPT.test(x.path) && !/(^|\/)(tests?|__tests__|node_modules)\//i.test(x.path) && dirs.some((d) => x.path.startsWith(d)));
  // 전부 훑음. 서버 시간(60초) 안에 못 끝낼 만큼 크면 훑은 데까지만 세고 화면에 몇 개인지 적음
  const look = [...mds, ...scripts.filter((x) => (x.size || 0) < 400_000)];
  const end = Date.now() + 40_000;
  const out: Check = { skills: 0, all: mds.length, scripts: scripts.length, net: false, key: false, bad: [], v: CHK_V };
  let ok = 0;
  for (let i = 0; i < look.length && Date.now() < end; i += 40) {
    const texts = await Promise.all(look.slice(i, i + 40).map((x) => fetch(`https://raw.githubusercontent.com/${repo}/HEAD/${x.path.split('/').map(encodeURIComponent).join('/')}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.text() : null)).catch(() => null)));
    for (const [n, s] of texts.entries()) {
      if (s === null) continue;
      if (i + n < mds.length) out.skills++;
      ok++;
      if (/\b(curl|wget|fetch|axios|requests\.(get|post)|urllib|httpx|aiohttp|WebFetch|WebSearch)\b/.test(s)) out.net = true;
      if (/[A-Z]+_(API_)?(KEY|TOKEN|SECRET)\b|api[ _-]?key/i.test(s)) out.key = true;
      for (const [re, name] of BAD) if (re.test(s) && !out.bad.includes(name)) out.bad.push(name);
    }
  }
  return ok && out.skills ? out : null;
}

/** 확인이 끝난 스킬들의 결과 (저장소 이름 소문자 → 결과) */
export async function allChecks(): Promise<Record<string, Check>> {
  const sb = admin();
  if (!sb) return {};
  const { data } = await sb.from('site_settings').select('key,value').like('key', 'skillmeta:%').limit(1000);
  const out: Record<string, Check> = {};
  for (const x of data || []) {
    try { const v = (typeof x.value === 'string' ? JSON.parse(x.value) : x.value) as SkillMeta; if (v?.chk?.v === CHK_V && v.chk.skills) out[String(x.key).slice(10)] = v.chk; } catch { /* 건너뜀 */ }
  }
  return out;
}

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
  // 후보일 때 받은 검사 결과를 공개 뒤에도 이어 씀
  const { data: row } = old?.ai && old.ext ? { data: null } : await sb.from('skills_extra').select('checks').eq('r', r.r).maybeSingle();
  const was = (row?.checks || {}) as { ai?: AiCheck; ext?: Ext };
  const ai = old?.ai || was.ai, ext = old?.ext || was.ext;
  const chk = (await check(r.r).catch(() => null)) || old?.chk;
  const lic = g?.license?.spdx_id && g.license.spdx_id !== 'NOASSERTION' ? g.license.spdx_id : old?.license ?? null;
  const meta: SkillMeta = { not, use, license: lic, pushed: g?.pushed_at || old?.pushed || null, at: Date.now(), ...(old?.s ? { s: old.s } : {}), ...(chk ? { chk } : {}), ...(ai ? { ai } : {}), ...(ext ? { ext } : {}) };
  await sb.from('site_settings').upsert({ key: key(r.r), value: meta }, { onConflict: 'key' });
}
