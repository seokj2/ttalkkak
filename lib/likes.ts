// 가입할 때 고르는 관심사와 추천
import { KR, inCat, type Skill } from './seed';

export const LIKES: [string, string][] = [
  ['사진', '사진·이미지 만들기'],
  ['영상', '영상 만들기'],
  ['디자인', '디자인·웹페이지'],
  ['글·문서', '글쓰기·보고서'],
  ['마케팅·SNS', 'SNS·마케팅'],
  ['공부', '공부·과제'],
  ['업무', '취업·사업'],
  ['개발·자동화', '개발·자동화'],
  [KR, '한국 생활·서비스'],
];
export const LEVELS: [string, string][] = [
  ['app', 'ChatGPT·Claude 앱으로 대화만'],
  ['code', 'Claude Code 같은 도구도'],
];
// 예전 이름으로 저장한 관심사도 이어서 씀
const OLD: Record<string, string[]> = { '영상·이미지': ['사진', '영상'], '글쓰기·문서': ['글·문서'], '공부·연구': ['공부'], '일·창업·취업': ['업무'], 개발: ['개발·자동화'], '한국 맞춤': [KR] };
export const okLikes = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.flatMap((x) => (typeof x === 'string' && OLD[x]) || [x]))].filter((x): x is string => LIKES.some(([k]) => k === x)) : []);

/** 고른 분야에서 번갈아 하나씩. 앱만 쓰면 대화로 써볼 수 있는 것 먼저 */
export function forYou(skills: Skill[], stars: Record<string, number>, likes: string[], lv: string, n = 4): Skill[] {
  const st = (s: Skill) => stars[s.r] ?? s.st;
  const easy = (s: Skill) => (lv === 'app' && (s.out === '자동화' || (s.cat === '개발·자동화' && !likes.includes('개발·자동화'))) ? 1 : 0);
  const rows = likes.map((c) => {
    const l = skills.filter((s) => inCat(s, c)).sort((a, b) => easy(a) - easy(b) || st(b) - st(a));
    const kr = l.find((s) => s.kr);
    return kr && c !== KR ? [l.find((s) => s !== kr), kr, ...l.filter((s) => s !== kr).slice(1)].filter((s): s is Skill => !!s) : l;
  });
  const out: Skill[] = [];
  for (let i = 0; out.length < n && rows.some((r) => r[i]); i++) for (const r of rows) if (r[i] && !out.includes(r[i]) && out.length < n) out.push(r[i]);
  return out;
}
