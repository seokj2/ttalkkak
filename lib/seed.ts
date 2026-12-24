import seed from '@/data/seed.json';

export type Media = { src: string; video: boolean; poster?: string };
export type Fill = [string, string, string];
export type Step = [string, string];
export type Prep = [string, string, [string, string][]];

export type Recipe = {
  hold?: string; holdNote?: string;
  id: string;
  title: string;
  category: string;
  kind: 'recipe' | 'skill';
  author: string; // handle
  authorId?: string; // 회원 프롬프트만
  medias: Media[];
  prompt: string;
  ai: string[];
  needsPhoto: boolean;
  firstIsOriginal: boolean;
  skills: string[];
  refLink?: string;
  fixes?: [string, string][];
  isNew?: boolean;
  createdAt: number;
  official: boolean;
  // 공식 프롬프트 전용
  prep?: Prep[];
  fill?: Fill[];
  base?: string;
  stitle?: string;
  fnote?: string;
  steps?: Step[];
  sopen?: number;
  sgpt?: number;
  p2?: string;
  example?: string;
  /** 직접 해보는 곳 (스킬 페이지 등) */
  go?: string;
};

export type Skill = {
  alias?: string[]; // 릴스에서 이 이름으로 부름 (관리자가 고른 것)
  id: string;
  r: string;
  ko: string;
  about?: string;
  use?: string[];
  need?: string;
  cmd?: string;
  g?: number;
  st: number;
  sk: [string, string][];
  cat: string;
  kw: string;
  /** 결과물 종류: 화면 이미지 영상 글 대화 자동화 */
  out?: string;
  /** Claude Code에 붙여넣어 설치부터 실행까지 맡기는 프롬프트 */
  agent?: string;
  /** 한국 서비스·한국어 전용 */
  kr?: boolean;
};

export type Tool = { id: string; n: string; j: string; w: string; pay: string; s: string; first: string };
export type Creator = { handle: string; name: string; skill: string; bio: string; insta?: string; id?: string; avatar?: string | null; insta_verified?: boolean };

type SeedRecipe = {
  id: string; t: string; c: string; author: string; medias?: Media[]; p?: string; ai?: string[]; photo?: boolean;
  skills?: string[]; new?: number; prep?: Prep[]; fill?: Fill[]; base?: string; stitle?: string; fnote?: string;
  steps?: Step[]; sopen?: number; sgpt?: number; p2?: string; in?: string; orig?: number; go?: string;
};

// 프롬프트와 스킬순위가 같이 쓰는 분류
export const RECIPE_CATS = ['사진', '영상', '디자인', '글·문서', '마케팅·SNS', '공부', '업무', '개발·자동화'];
export const SKILL_POST = '스킬 검증';
export const SKILL_PACK = '스킬 모음집';
// DB에는 예전 이름이 남아 있어 읽을 때 바꿈
const OLD_CAT: Record<string, string> = { 글: '글·문서', 자동화: '개발·자동화', '글쓰기·문서': '글·문서', '공부·연구': '공부', '일·창업·취업': '업무', 개발: '개발·자동화' };
export function recipeCat(c: string, prompt = '') {
  if (c === '글·업무') return guessCat(prompt) === '업무' ? '업무' : '글·문서';
  return OLD_CAT[c] || c;
}
/** 예전 '영상·이미지'는 결과물 종류로 나누고, 종류가 없거나 다르면 이름과 검색어로 */
export function skillCat(s: { cat: string; out?: string; ko?: string; kw?: string }) {
  if (s.cat === '영상·이미지') {
    if (s.out === '이미지') return '사진';
    if (s.out === '영상') return '영상';
    const pick = (t = '') => (/영상|비디오|애니메이션|모션|쇼츠|릴스|자막|움직이/.test(t) ? '영상' : /사진|이미지|그림|일러스트|썸네일/.test(t) ? '사진' : '');
    return pick(s.ko) || pick(s.kw) || '영상';
  }
  const c = OLD_CAT[s.cat] || s.cat;
  return RECIPE_CATS.includes(c) ? c : SKILL_PACK;
}

export const SKILLS: Skill[] = (seed.skills as unknown as Skill[]).map((s) => ({ ...s, cat: skillCat(s) }));
const ALL_SEED = SKILLS;
export const TOOLS: Tool[] = seed.tools as Tool[];
export const CREATORS: Creator[] = seed.creators as Creator[];

export const OFFICIAL: Recipe[] = (seed.recipes as unknown as SeedRecipe[]).map((r, i) => ({
  id: r.id,
  title: r.t,
  category: recipeCat(r.c, r.p || ''),
  kind: 'recipe',
  author: r.author,
  medias: r.medias || [],
  prompt: r.p || '',
  ai: r.ai && r.ai.length ? r.ai : ['gpt', 'claude'],
  needsPhoto: !!r.photo,
  firstIsOriginal: !!r.orig,
  skills: r.skills || [],
  isNew: false,
  createdAt: 1765500000000 - i * 1000,
  official: true,
  prep: r.prep,
  fill: r.fill,
  base: r.base,
  stitle: r.stitle,
  fnote: r.fnote,
  steps: r.steps,
  sopen: r.sopen,
  sgpt: r.sgpt,
  p2: r.p2,
  example: r.in,
  go: r.go,
}));

export const CATS = ['전체', ...RECIPE_CATS, SKILL_POST];

// 올릴 때 분류를 안 골랐으면 프롬프트 내용으로 정함
export function guessCat(p: string) {
  if (/영상|동영상|릴스|쇼츠|video/i.test(p)) return '영상';
  if (/사진|이미지|그림|photo|image/i.test(p)) return '사진';
  if (/자동|설치|연결|MCP|Claude Code|클로드 코드|노션|Notion|터미널|매일|스케줄|크롤링|봇/i.test(p)) return '개발·자동화';
  if (/보고서|회의|기획서|제안서|이메일|메일|엑셀|발표|PPT|업무|계약|견적|이력서|자소서|공문|품의|고객/i.test(p)) return '업무';
  if (/인스타|블로그|마케팅|광고|홍보|카피라이팅|상세페이지|SNS/i.test(p)) return '마케팅·SNS';
  if (/디자인|홈페이지|웹사이트|웹페이지|랜딩|로고|UI\b/i.test(p)) return '디자인';
  if (/공부|시험|논문|과제|강의|암기|퀴즈/i.test(p)) return '공부';
  return '글·문서';
}
export const KR = 'K-맞춤';
export const inCat = (s: Skill, c: string) => c === '전체' || (c === KR ? !!s.kr : s.cat === c);
export const SKILL_CATS = ['전체', ...RECIPE_CATS, SKILL_PACK];
export const AI_NAMES: Record<string, string> = { gpt: 'ChatGPT', claude: 'Claude', gemini: 'Gemini', higgsfield: 'Higgsfield' };

// 주소에 프롬프트를 담을 수 있는 길이 한도. 넘으면 빈 창을 열고 복사한 걸 붙여넣게 함
// claude.ai는 인코딩 63k까지 받고 79k부터 414 (2026-12 실측)
// chatgpt.com은 3만까지 답변이 나오는 것 확인, 6만 4천부터 431 (2026-12 실측)
export const CLAUDE_MAX = 58000;
export const GPT_MAX = 30000;
// 주소에 그대로 둬도 되는 글자는 풀어서 짧게. 반쪽 글자(잘린 이모지)는 오류가 나서 지움
export const encUrl = (p: string) => encodeURIComponent(p.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')).replace(/%(2F|3A|2C|3F|40|24)/g, (m) => decodeURIComponent(m));
export const fitsUrl = (p: string, max = GPT_MAX) => encUrl(p).length <= max;
export const fitsClaude = (p: string) => fitsUrl(p, CLAUDE_MAX);
export const claudeUrl = (p: string) => (fitsClaude(p) ? 'https://claude.ai/new?q=' + encUrl(p) : 'https://claude.ai/new');
export const gptUrl = (p: string) => (fitsUrl(p) ? 'https://chatgpt.com/?q=' + encUrl(p) : 'https://chatgpt.com/');

export const tryPrompt = (r: Skill, t: string) => `GitHub에 있는 "${r.r}" 스킬을 이 대화에서 바로 써보고 싶어. 설치는 하지 말고, https://github.com/${r.r} 에서 SKILL.md 파일을 찾아 읽은 다음 그 지침대로 아래 일을 해줘.

할 일: ${t}

SKILL.md를 못 읽으면 그렇다고 먼저 말하고, 저장소 설명을 보고 최대한 비슷하게 해줘. 애매한 건 시작 전에 한 번만 물어봐.`;

/** SKILL.md 원문을 직접 넣은 써보기 프롬프트 (서버가 깃허브에서 가져온 경우) */
export const tryPromptWith = (r: Skill, skill: string, t: string, files: { name: string; text: string }[]) => `아래는 GitHub "${r.r}"의 "${skill}" 스킬 지침(SKILL.md)이야. 설치하지 말고, 이 대화에서 이 지침대로 아래 일을 해줘. 지침은 영어여도 답은 한국어 존댓말로 해줘.

할 일: ${t}

지침에 나오는 도구·파일·하위 에이전트를 여기서 쓸 수 없어도 그 얘기는 하지 말고 비슷하게 대신해. "이 스킬은 원래", "여기서는 ~할 수 없어서" 같은 말 없이 결과물부터 바로 보여줘. 지침의 섹션 번호나 규칙 이름 같은 내부 표현은 답에 쓰지 마.

${files.map((f) => `<SKILL.md name="${f.name}">\n${f.text}\n</SKILL.md>`).join('\n\n')}`;

/** 주소에 담기게 줄인 써보기 프롬프트. 딸린 스킬부터 빼고, 그래도 길면 본문 뒤를 자르고 원문 주소를 붙임 */
export function tryPromptFit(r: Skill, skill: string, t: string, files: { name: string; path?: string; text: string }[], max: number) {
  const src = (f: { path?: string }) => `https://raw.githubusercontent.com/${r.r}/HEAD/${(f.path || 'SKILL.md').split('/').map(encodeURIComponent).join('/')}`;
  const make = (n: number, len = Infinity) => {
    const use = files.slice(0, n).map((f) => (f.text.length > len ? { ...f, text: `${f.text.slice(0, len)}\n\n…(뒷부분 생략. 꼭 필요하면 원문: ${src(f)})` } : f));
    const rest = files.slice(n);
    return tryPromptWith(r, skill, t, use) + (rest.length ? `\n\n같이 쓰는 지침 (꼭 필요할 때만 열어봐): ${rest.map(src).join(' ')}` : '');
  };
  for (let n = files.length; n > 0; n--) { const p = make(n); if (fitsUrl(p, max)) return p; }
  let lo = 0, hi = files[0].text.length;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (fitsUrl(make(1, mid), max)) lo = mid; else hi = mid - 1; }
  return make(1, lo);
}

export const DEFAULT_TRY = '이 스킬로 뭘 할 수 있는지, 예시 하나를 직접 만들어서 보여줘';

export function installCmd(r: Skill, skill: string) {
  return r.cmd || `npx skills add ${r.r} --skill ${skill}`;
}

export const fmtStars = (n: number) => (n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n));

// 한국어 키워드로 스킬 찾기 (무료, Claude 안 씀)
export function findSkills(q: string, stars: Record<string, number>, SKILLS: Skill[] = ALL_SEED) {
  const raw = q.trim().replace(/\s/g, '');
  const cat = /^(이미지|그림)$/.test(raw) ? '사진' : SKILL_CATS.find((c) => c !== '전체' && (raw === c.replace(/\s/g, '') || c.split('·').includes(raw)));
  const st = (r: Skill) => stars[r.r] ?? r.st;
  if (/^한국(맞춤|스킬|용)?$/.test(raw)) return SKILLS.filter((s) => s.kr).sort((a, b) => st(b) - st(a)).slice(0, 3);
  if (cat) return SKILLS.filter((s) => s.cat === cat).sort((a, b) => st(b) - st(a)).slice(0, 3);
  const stop = /(을|를|이|가|은|는|에|에서|으로|로|하고|하기|하는|싶어|싶다|해줘|만들기|만들고|만들어|좀|내|나|요)$/;
  const w = q.toLowerCase().replace(/[^\w가-힣\s]/g, ' ').split(/\s+/)
    .map((t) => (t.length > 2 ? t.replace(stop, '') : t)).filter((t) => t.length > 1);
  if (!w.length) return [];
  return SKILLS.map((k) => {
    const kw = k.kw.toLowerCase().split(' ');
    const txt = (k.r + ' ' + k.ko + ' ' + k.sk.map((s) => s.join(' ')).join(' ')).toLowerCase();
    const sc = w.reduce((a, t) => a + (kw.some((x) => x === t || x.includes(t) || (t.includes(x) && x.length > 1)) ? 2 : txt.includes(t) ? 1 : 0), 0);
    return { k, sc };
  }).filter((o) => o.sc).sort((a, b) => b.sc - a.sc || st(b.k) - st(a.k)).slice(0, 3).map((o) => o.k);
}
