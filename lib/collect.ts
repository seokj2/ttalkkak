// 깃허브에서 새 스킬 저장소를 모아 자동 검사 + 한국어 설명을 붙여 skills_extra 에 넣음
import { SKILLS, SKILL_CATS } from './seed';
import { admin } from './sbadmin';
import { geminiJson } from './gem';
import { getVercelOidcToken } from '@vercel/oidc';

const GH = 'https://api.github.com';
const RAW = 'https://raw.githubusercontent.com';
const TOPICS = ['claude-skills', 'agent-skills', 'claude-code-skills', 'claude-skill', 'agent-skill', 'skill-md', 'claude-code-plugin', 'claude-code-plugins', 'anthropic-skills', 'codex-skills'];
const MIN_STARS = 100;

const gh = (): Record<string, string> => {
  const h: Record<string, string> = { accept: 'application/vnd.github+json', 'user-agent': 'ttalkkak' };
  if (process.env.GITHUB_TOKEN) h.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
};

type Repo = { full_name: string; stargazers_count: number; description: string | null; license: { spdx_id?: string } | null; pushed_at: string; fork: boolean; archived: boolean; default_branch: string };

// skills.sh(설치 수 순위)에서 많이 설치된 저장소. Vercel OIDC 토큰으로 인증하고, 안 되면 빈 목록
export async function skillsShTop(n = 300): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  try {
    const token = await getVercelOidcToken();
    const r = await fetch(`https://skills.sh/api/v1/skills?view=all-time&per_page=${n}`, { headers: { authorization: `Bearer ${token}` }, cache: 'no-store' });
    if (!r.ok) { console.error('skills.sh', r.status); return out; }
    const j = (await r.json()) as { skills?: { source?: string; sourceType?: string; installs?: number; isDuplicate?: boolean }[]; data?: unknown[] };
    for (const k of (j.skills || j.data || []) as { source?: string; sourceType?: string; installs?: number; isDuplicate?: boolean }[]) {
      if (k.sourceType !== 'github' || k.isDuplicate || !k.source) continue;
      const key = k.source.toLowerCase();
      out.set(key, (out.get(key) || 0) + (k.installs || 0));
    }
  } catch (e) { console.error('skills.sh', e); }
  return out;
}

async function search(known: Set<string> = new Set()): Promise<Repo[]> {
  const out = new Map<string, Repo>();
  // 설치 수 많은 저장소 먼저
  const sh = await skillsShTop();
  for (const [name, installs] of [...sh].filter(([n]) => !known.has(n)).sort((a, b) => b[1] - a[1]).slice(0, 15)) {
    const r = await fetch(`${GH}/repos/${name}`, { headers: gh(), cache: 'no-store' });
    if (!r.ok) continue;
    const it = (await r.json()) as Repo;
    if (!it.fork && !it.archived) out.set(it.full_name.toLowerCase(), { ...it, installs } as Repo);
  }
  for (const t of TOPICS) {
    const r = await fetch(`${GH}/search/repositories?q=${encodeURIComponent(`topic:${t} stars:>=${MIN_STARS} archived:false fork:false`)}&sort=stars&per_page=100`, { headers: gh(), cache: 'no-store' });
    if (!r.ok) continue;
    const j = (await r.json()) as { items?: Repo[] };
    for (const it of j.items || []) out.set(it.full_name.toLowerCase(), it);
  }
  const score = (r: Repo) => ((r as Repo & { installs?: number }).installs || 0) / 10 + r.stargazers_count;
  return [...out.values()].sort((a, b) => score(b) - score(a));
}

const raw = async (repo: string, branch: string, path: string) => {
  const r = await fetch(`${RAW}/${repo}/${branch}/${path.split('/').map(encodeURIComponent).join('/')}`, { cache: 'no-store' });
  return r.ok ? await r.text() : '';
};

function front(md: string) {
  const m = md.match(/^---\s*\n([\s\S]*?)\n---/);
  const get = (k: string) => m?.[1].match(new RegExp(`^${k}:\\s*["']?(.+?)["']?\\s*$`, 'm'))?.[1] || '';
  return { name: get('name'), description: get('description') };
}

const RISKY = /(curl[^\n|]*\|\s*(ba)?sh|wget[^\n|]*\|\s*(ba)?sh|rm\s+-rf\s+[~/]|base64\s+-d[^\n]*\|\s*(ba)?sh|eval\s*\(\s*atob)/i;

/** 이미 있는 저장소 전부. 하나라도 빠지면 있던 것을 덮어쓰게 되므로 다 못 읽으면 null */
async function haveRepos(): Promise<string[] | null> {
  const out: string[] = [];
  for (let o = 0; ; o += 1000) {
    const { data, error } = await admin()!.from('skills_extra').select('r').order('id').range(o, o + 999);
    if (error) return null;
    out.push(...(data || []).map((x) => String(x.r).toLowerCase()));
    if ((data || []).length < 1000) return out;
  }
}

async function treePaths(repo: Repo) {
  const tr = await fetch(`${GH}/repos/${repo.full_name}/git/trees/${repo.default_branch || 'HEAD'}?recursive=1`, { headers: gh(), cache: 'no-store' });
  if (!tr.ok) return null;
  return ((((await tr.json()) as { tree?: { path: string; type: string }[] }).tree) || []).filter((t) => t.type === 'blob').map((t) => t.path);
}

async function inspect(repo: Repo, given?: string[]) {
  const branch = repo.default_branch || 'HEAD';
  const tree = given || (await treePaths(repo)) || [];
  const mds = tree.filter((p) => /(^|\/)SKILL\.md$/i.test(p)).sort((a, b) => a.split('/').length - b.split('/').length);
  const skills: { name: string; description: string; risky: boolean }[] = [];
  for (const p of mds.slice(0, 12)) {
    const t = await raw(repo.full_name, branch, p);
    const f = front(t);
    skills.push({ name: f.name || p.split('/').slice(-2, -1)[0] || repo.full_name.split('/')[1], description: f.description.slice(0, 200), risky: RISKY.test(t) });
  }
  const readme = (await raw(repo.full_name, branch, 'README.md')).slice(0, 5000);
  const days = (Date.now() - new Date(repo.pushed_at).getTime()) / 864e5;
  const checks = {
    skillMd: mds.length,
    license: repo.license?.spdx_id || null,
    pushedDays: Math.round(days),
    risky: skills.some((s) => s.risky),
    stars: repo.stargazers_count,
    installs: (repo as Repo & { installs?: number }).installs || 0,
  };
  const ok = checks.skillMd > 0 && !checks.risky && checks.pushedDays <= 180 && !!checks.license && checks.license !== 'NOASSERTION';
  return { skills, readme, checks: { ...checks, ok } };
}

async function describe(repo: Repo, skills: { name: string; description: string }[], readme: string) {
  const cats = SKILL_CATS.filter((c) => c !== '전체').join(', ');
  return geminiJson(`AI 스킬(Claude Code 등에서 쓰는 SKILL.md 묶음)을 한국 초보자에게 소개하는 사이트 "딸깍"의 목록에 넣을 설명을 써.
과장·홍보 문구 없이 사실만, 쉬운 한국어로. 개발 용어는 풀어서.

저장소: ${repo.full_name}
설명: ${repo.description || ''}
들어있는 스킬:
${skills.map((s) => `- ${s.name}: ${s.description}`).join('\n')}

README 일부:
"""${readme}"""

JSON 하나만:
{"ko": "무엇을 하는 스킬인지 25자 안쪽 한 줄", "about": "초보자용 소개 두 문장", "use": ["이럴 때 써요 3개, 각 20자 안쪽"], "need": "쓰려면 필요한 것 한 줄 (예: Claude Code 같은 개발 환경)", "cat": "${cats} 중 하나 (이미지·그림 만들기는 사진)", "kw": "검색용 한국어 키워드 6~10개를 띄어쓰기로", "sk": [["스킬 이름", "그 스킬이 하는 일 한국어 한 줄"], ...최대 12개], "beginner": 0~1 (개발자가 아니어도 쓸모 있는 정도), "out": "결과물 종류. 화면(웹페이지·슬라이드·UI), 이미지, 영상, 글, 대화(질문을 주고받으며 진행), 자동화(코드 실행·도구 조작) 중 가장 가까운 하나"}`);
}

const OUTS = ['화면', '이미지', '영상', '글', '대화', '자동화'];
const repoId = (n: string) => 'a-' + n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** 한 저장소를 검사·설명해서 저장. force 면 별 개수·초보자 점수와 상관없이 검사만 통과하면 공개 */
async function save(repo: Repo, given: string[] | undefined, force: boolean) {
  const sb = admin()!;
  const { skills, readme, checks } = await inspect(repo, given);
  const id = repoId(repo.full_name);
  if (!checks.skillMd) {
    await sb.from('skills_extra').upsert({ id, r: repo.full_name, st: repo.stargazers_count, status: 'rejected', source: 'github', checks: { ...checks, why: 'SKILL.md 없음' } }, { onConflict: 'r' });
    return 'rejected';
  }
  const d = await describe(repo, skills, readme);
  if (!d) return 'retry';
  const beginner = Number(d.beginner) || 0;
  const out = OUTS.includes(String(d.out)) ? String(d.out) : null;
  const live = force && !checks.risky;
  const cat = SKILL_CATS.includes(String(d.cat)) && d.cat !== '전체' ? String(d.cat) : '스킬 모음집';
  await sb.from('skills_extra').upsert({
    id, r: repo.full_name, st: repo.stargazers_count, source: 'github',
    ko: String(d.ko || '').slice(0, 60), about: String(d.about || '').slice(0, 400),
    use: (Array.isArray(d.use) ? d.use : []).map(String).slice(0, 3), need: String(d.need || '').slice(0, 120),
    cat, kw: String(d.kw || '').slice(0, 200),
    sk: (Array.isArray(d.sk) ? d.sk : skills.map((s) => [s.name, s.description])).slice(0, 12).map((x) => [String((x as string[])[0]), String((x as string[])[1] || '')]),
    status: live ? 'live' : 'pending', checks: { ...checks, beginner, out }, updated_at: new Date().toISOString(),
  }, { onConflict: 'r' });
  return live ? 'live' : 'pending';
}

export type Given = { name: string; meta?: Repo; paths?: string[] };

/** 관리자가 고른 저장소들을 바로 등록. 깃허브 한도에 걸리면 남은 걸 돌려줌 */
export async function collectRepos(list: Given[], force = true) {
  const sb = admin();
  if (!sb) return { error: 'no db' };
  const have = await haveRepos();
  if (!have) return { error: 'db' };
  const seed = new Set([...SKILLS.map((s) => s.r.toLowerCase()), ...have]);
  const done: { r: string; status: string }[] = [];
  const left: string[] = [];
  for (const g of list) {
    if (seed.has(g.name.toLowerCase())) { done.push({ r: g.name, status: 'have' }); continue; }
    let meta = g.meta;
    if (!meta) {
      const r = await fetch(`${GH}/repos/${g.name}`, { headers: gh(), cache: 'no-store' });
      if (r.status === 403 || r.status === 429) { left.push(g.name); continue; }
      if (!r.ok) { done.push({ r: g.name, status: 'notfound' }); continue; }
      meta = (await r.json()) as Repo;
    }
    let paths = g.paths;
    if (!paths) {
      const p = await treePaths(meta);
      if (!p) { left.push(g.name); continue; }
      paths = p;
    }
    done.push({ r: meta.full_name, status: await save(meta, paths, force) });
  }
  return { done, left };
}

/** 새 저장소를 최대 limit 개 처리. 처리 결과 요약을 돌려줌 */
export async function collect(limit = 6, ms = 230_000) {
  const sb = admin();
  if (!sb) return { error: 'no db' };
  const have = await haveRepos();
  if (!have) return { error: 'db' };
  const known = new Set([...SKILLS.map((s) => s.r.toLowerCase()), ...have]);
  const fresh = (await search(known)).filter((r) => !known.has(r.full_name.toLowerCase()));
  const done: { r: string; status: string }[] = [];
  const start = Date.now();
  for (const repo of fresh.slice(0, limit)) {
    if (Date.now() - start > ms) break; // 서버 시간 한도 전에 끊고 다음 호출로
    const { skills, readme, checks } = await inspect(repo);
    const id = repoId(repo.full_name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!checks.skillMd) {
      await sb.from('skills_extra').upsert({ id, r: repo.full_name, st: repo.stargazers_count, status: 'rejected', source: 'github', checks: { ...checks, why: 'SKILL.md 없음' } });
      done.push({ r: repo.full_name, status: 'rejected' });
      continue;
    }
    const d = await describe(repo, skills, readme);
    if (!d) continue; // 다음 실행 때 다시
    const beginner = Number(d.beginner) || 0;
    const live = false; // 새로 찾은 것은 항상 검토 대기. 공개는 관리자가 직접
    const cat = SKILL_CATS.includes(String(d.cat)) && d.cat !== '전체' ? String(d.cat) : '스킬 모음집';
    await sb.from('skills_extra').upsert({
      id, r: repo.full_name, st: repo.stargazers_count, source: 'github',
      ko: String(d.ko || '').slice(0, 60), about: String(d.about || '').slice(0, 400),
      use: (Array.isArray(d.use) ? d.use : []).map(String).slice(0, 3), need: String(d.need || '').slice(0, 120),
      cat, kw: String(d.kw || '').slice(0, 200),
      sk: (Array.isArray(d.sk) ? d.sk : skills.map((s) => [s.name, s.description])).slice(0, 12).map((x) => [String((x as string[])[0]), String((x as string[])[1] || '')]),
      status: live ? 'live' : 'pending', checks: { ...checks, beginner },
    });
    done.push({ r: repo.full_name, status: live ? 'live' : 'pending' });
  }
  return { found: fresh.length, done };
}
