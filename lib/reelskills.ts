// 릴스에서 읽은 이름으로 딸깍 스킬·도구를 찾음. 스킬이 수백 개라 AI에게 고르게 하면 놓쳐서 코드로 직접 비교
import type { Skill } from './seed';

const n = (s: string) => s.toLowerCase().replace(/[^a-z0-9가-힣]/g, '');
// "Taste Skill", "Impeccable 스킬" 처럼 붙는 말은 떼고 비교
const core = (s: string) => n(s).replace(/(claude|agent)?(skills?|스킬|plugins?|플러그인|mcp)$/, '') || n(s);
// 낱말 단위로 들어 있는지 봄. 글자만 보면 MotionSites 를 motion-skills 와 같은 것으로 착각함
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9가-힣]+/).filter(Boolean);
const holds = (long: string, short: string) => {
  const w = words(long);
  return w.some((_, i) => { let j = ''; for (const x of w.slice(i)) { j += x; if (j === short) return true; if (j.length >= short.length) return false; } return false; });
};
const GENERIC = /^(claude|agent|ai|my|awesome)*(skills?|plugins?)?$/;
// 이름만으로는 어느 스킬인지 알 수 없는 말
const VAGUE = new Set(['claude', 'claudecode', 'claudedesign', 'codex', 'chatgpt', 'gpt', 'gemini', 'cursor', 'github', 'ai', 'mcp', 'skill', 'skills', '스킬', 'design', 'designer', '디자인', 'web', 'website', 'webdesign', 'webdesigner', '웹사이트', 'agent', 'agents', 'frontend', 'code', 'tools', 'prompt', 'anthropic', 'openai', 'google', 'vercel', 'microsoft']);
// 스킬이 아니라 연결해서 쓰는 도구
const TOOL = /^(motion|figma|피그마|playwright|플레이라이트|notion|노션|canva|캔바|slack|슬랙|gmail|github|supabase|higgsfield|힉스필드|asana|granola|huggingface|허깅페이스|perplexity|퍼플렉시티|raycast|chatgpt)$/;

// 목록에는 모음 이름만 있는데 릴스에서는 속에 든 스킬 이름으로 부르는 것
const INSIDE: Record<string, string[]> = {
  'anthropics/skills': ['frontend-design', 'canvas-design', 'skill-creator', 'algorithmic-art', 'theme-factory', 'webapp-testing', 'mcp-builder', 'brand-guidelines', 'web-artifacts-builder', 'slack-gif-creator', 'doc-coauthoring', 'internal-comms'],
  'leonxlnx/taste-skill': ['design-taste-frontend'],
  'open-gsd/gsd-core': ['gsd', 'get-shit-done'],
};
const inside = (name: string) => {
  const a = core(name).replace(/^(anthropics?|앤트로픽|앤스로픽|claude|클로드)/, '');
  return Object.keys(INSIDE).find((r) => INSIDE[r].some((x) => n(x) === a));
};

// 소리 나는 대로 한글로 적힌 이름 (띄어쓰기 없이)
const KO: Record<string, string> = {
  임페커블: 'Impeccable', 임페카블: 'Impeccable', 슈퍼파워: 'Superpowers', 슈퍼파워즈: 'Superpowers', 슈퍼파워스: 'Superpowers', 테이스트: 'Taste Skill',
  지스택: 'gstack', 쥐스택: 'gstack', g스택: 'gstack', 리모션: 'Remotion', 하이퍼프레임: 'Hyperframes', 하이퍼프레임즈: 'Hyperframes', 하이퍼프레임스: 'Hyperframes',
  휴머나이저: 'Humanizer', 포니테일: 'Ponytail', 프론트엔드디자인: 'frontend-design', 스킬크리에이터: 'Skill Creator', 그릴미: 'Grill me',
  파인드스킬: 'Find skills', 파인드스킬즈: 'Find skills', 파인드스킬스: 'Find skills', 에밀코왈스키: 'Emil Kowalski', 에밀코왈스키디자인: 'Emil Kowalski Design',
  유아이유엑스프로맥스: 'UI UX Pro Max', uiux프로맥스: 'UI UX Pro Max', 지에스디: 'GSD', 모션사이트: 'MotionSites', 모션사이츠: 'MotionSites', 아스트릭스: 'Astryx', 헤드룸: 'Headroom', 매직mcp: 'Magic MCP',
};
export const enName = (s: string) => KO[n(s)] || KO[core(s)] || s;

/** 이름과 저장소 이름이 같은 것인지 엄격하게 봄. 'Claude How-To Guide' 와 claude-howto 는 같다고 봄 */
const bare = (s: string) => core(s).replace(/(guide|가이드)$/, '') || core(s);
export const sameRepo = (name: string, repo: string) => {
  if (/^[\w.-]+\/[\w.-]+$/.test(name.trim())) return name.trim().toLowerCase() === repo.toLowerCase();
  const b = bare(enName(name));
  return b.length >= 4 && !VAGUE.has(b) && b === bare(repo.split('/')[1] || '');
};
export const nameKey = (s: string) => n(enName(s)).slice(0, 60);

export type Hit = { id: string; r: string; ko: string };

/** 릴스에서 읽었지만 딸깍에 없는 스킬 이름. 앱·AI 이름처럼 스킬이 아닌 것은 뺌 */
export function missingNames(names: string[], skills: Skill[]): string[] {
  return [...new Set(names.map(enName))].filter((x) => {
    const a = n(x), c = core(x);
    if (/^(https?:\/\/|www\.)|^[\w-]+\.(sh|com|io|ai|dev|kr|org|net|studio|app)$/i.test(x.trim())) return false; // 사이트 주소
    return c.length >= 3 && !VAGUE.has(c) && !VAGUE.has(a) && !TOOL.test(c) && !matchSkills([x], skills).length;
  });
}

export function matchSkills(names: string[], skills: Skill[], max = 10): Hit[] {
  const out: Hit[] = [];
  for (const name of names.map(enName)) {
    const a = n(name), c = core(name);
    const home = skills.find((k) => k.r.toLowerCase() === inside(name));
    if (home) { if (!out.some((h) => h.id === home.id)) out.push({ id: home.id, r: home.r, ko: home.ko }); continue; }
    // owner/repo 로 적혀 있으면 똑같은 저장소만
    if (/^[\w.-]+\/[\w.-]+$/.test(name.trim())) {
      const k = skills.find((x) => x.r.toLowerCase() === name.trim().toLowerCase());
      if (k && !out.some((h) => h.id === k.id)) out.push({ id: k.id, r: k.r, ko: k.ko });
      continue;
    }
    if (c.length < 3 || VAGUE.has(c) || VAGUE.has(a) || (TOOL.test(c) && !/skill|스킬/i.test(name))) continue;
    let best: { k: Skill; v: number } | null = null;
    for (const k of skills) {
      const [owner, repo] = k.r.split('/').map(n), raw = k.r.split('/')[1] || '', rc = core(raw), who = owner.replace(/(ai|labs?|hq|dev|official|app)$/, ''), sk = [...k.sk.map((x) => x[0]), ...(k.alias || [])].map(core);
      const v =
        a === owner + repo || a === n(k.r) ? 6
        : c === rc || a === repo ? 5
        : who.length >= 7 && !VAGUE.has(who) && (c === who || a === owner || holds(name, who)) ? (VAGUE.has(rc) || GENERIC.test(rc) || holds(name, rc) ? 4.5 : 3) // "Emil Kowalski Design" → emilkowalski/skills
        : sk.includes(c) ? 4
        : rc.length >= 6 && !VAGUE.has(rc) && rc.length >= c.length * 0.6 && holds(name, rc) ? 3.5
        : c.length >= 7 && c.length >= rc.length * 0.5 && holds(raw, c) ? 3
        : 0;
      if (v && (!best || v > best.v || (v === best.v && k.st > best.k.st))) best = { k, v };
    }
    if (best && !out.some((h) => h.id === best!.k.id)) out.push({ id: best.k.id, r: best.k.r, ko: best.k.ko });
  }
  return out.slice(0, max);
}
