// MCP용 스킬 검색. AI를 부르지 않고 후보만 넓게 뽑음 (고르는 건 유저의 Claude)
import type { Skill } from './seed';

// 같은 뜻으로 볼 말
const SAME: string[][] = [
  ['요약', '정리', '간추', '추려', '핵심', 'summary', 'summarize', '노트'],
  ['유튜브', 'youtube', '영상', '동영상', '비디오', 'video'],
  ['자막', '받아쓰', '받아써', '녹취', '스크립트', 'transcript', 'transcribe', 'transcription', 'subtitle'],
  ['녹음', '음성', '오디오', '말소리', 'audio'],
  ['엑셀', '스프레드시트', 'excel', 'xlsx', 'csv', '표'],
  ['발표', 'ppt', '피피티', '파워포인트', '슬라이드', 'slides', 'presentation', '프레젠테이션'],
  ['자소서', '자기소개서', '이력서', '취업', 'resume', '면접'],
  ['논문', 'paper', '학술', '연구'],
  ['말투', '문체', '윤문', '자연스럽', 'ai티', '사람말투', 'humanize', 'humanizer'],
  ['고치', '다듬', '교정', '첨삭', '수정'],
  ['글쓰기', '글', '문장', '작문', 'writing'],
  ['디자인', '화면', 'ui', 'design'],
  ['홈페이지', '웹사이트', '웹페이지', '랜딩', 'website', 'landing'],
  ['이미지', '사진', '그림', 'image', 'photo'],
  ['썸네일', 'thumbnail'],
  ['쇼츠', '릴스', '숏폼', 'shorts', 'reels'],
  ['인스타', '인스타그램', 'instagram'],
  ['번역', 'translate', 'translation'],
  ['회의록', '회의', 'meeting', 'minutes'],
  ['계약', '법률', '법령', 'legal', 'contract'],
  ['마케팅', '광고', 'marketing', 'ads'],
  ['주식', '투자', 'stock'],
  ['공부', '학습', '시험', 'study'],
  ['코드', '개발', '코딩', 'code', 'coding'],
  ['검색노출', 'seo', '검색'],
];
const STOP = /^(만들기|만들어|만들어줘|만들고|만드는|싶어|싶은데|하기|해줘|하는|방법|도와줘|추천|추천해줘|찾아줘|바꾸기|자동으로|스킬|딸깍|딸깍으로|딸깍에서|프롬프트|좋은|읽고|읽어서|보고|내용|자료|추출|뽑기|파일|데이터|제대로|빨리|쉽게|한국어로|해주는|정말|있어|쓰는|이거|이걸|내가|나게|안|좀|ai|the|to|for|my|me|with|make|and)$/;
const JOSA = /(으로|에서|에게|한테|하고|하기|하는|해줘|해서|할래|시켜줘|시켜|을|를|이|가|은|는|에|로|의|와|과|도|요|줘)$/;
const WEAK = 0.6; // 비슷한 말로 맞은 것은 낮게

export function terms(q: string): string[][] {
  const w = q.toLowerCase().replace(/https?:\/\/\S+/g, ' ').replace(/ai\s*(가)?\s*(쓴|만든)?\s*티/g, ' ai티 ').replace(/[^\w가-힣\s]/g, ' ').split(/\s+/)
    .filter((t) => t && !STOP.test(t)).map((t) => (/[가-힣]/.test(t) && t.length > 2 ? t.replace(JOSA, '') : t)).filter((t) => t.length > 1 && !STOP.test(t));
  const seen = new Set<string>();
  return [...new Set(w)].map((t) => {
    const g = SAME.filter((l) => l.some((x) => t === x || (/[가-힣]/.test(x) && x.length > 1 && t.startsWith(x)) || (x.length > 5 && t.startsWith(x)))).flat();
    return [...new Set([t, ...g])];
  // 뜻이 같은 말을 두 번 세지 않음 (유튜브 영상, 요약 정리)
  }).filter((g) => { const k = [...g].sort().join(); if (seen.has(k)) return false; seen.add(k); return true; });
}

// 영어는 낱말 단위로만 (video 안의 ide 같은 것에 걸리지 않게), 한글은 붙여 쓰니 포함만 되면 인정
const has = (txt: string, t: string) => {
  if (/[가-힣]/.test(t)) return t.length > 1 && txt.includes(t);
  const i = new RegExp(`(^|[^a-z0-9])${t.replace(/[^a-z0-9]/g, '')}s?($|[^a-z0-9])`);
  return i.test(txt);
};

export type Hit = { k: Skill; score: number; skills: [string, string][] };
const FOREIGN = /(중국어|일본어|스페인어|독일어|프랑스어|러시아어|포르투갈어)( 글| 문서)?(에)? ?(전용|시험|용|글|로 만)|한국어(가| 글은)? ?(아닌|지원하지|지원 대상)|중국의|중국 (공무원|옛|서비스)|중국판/;

export function searchSkills(q: string, list: Skill[], n = 10): Hit[] {
  const qs = terms(q);
  if (!qs.length) return [];
  const docs = list.map((k) => ({ k, ko: k.ko.toLowerCase(), kw: k.kw.toLowerCase(), about: ((k.about || '') + ' ' + (k.use || []).join(' ')).toLowerCase(), repo: k.r.toLowerCase().replace(/[-_/.]/g, ' '), sk: k.sk.map((s) => s.join(' ').toLowerCase().replace(/[-_]/g, ' ')) }));
  // 낱말 하나가 그 스킬에 얼마나 맞나
  const fit = (d: (typeof docs)[number], t: string) => Math.max(has(d.ko, t) ? 3 : 0, has(d.kw, t) ? 2.4 : 0, d.sk.some((s) => has(s, t)) ? (d.sk.length > 6 ? 1.6 : 2) : 0, has(d.about, t) ? 1.4 : 0, has(d.repo, t) ? 1.8 : 0);
  const best = (d: (typeof docs)[number], g: string[]) => g.reduce((m, t, i) => Math.max(m, fit(d, t) * (i ? WEAK : 1)), 0);
  const grid = docs.map((d) => qs.map((g) => best(d, g)));
  // 여기저기 나오는 말(영상, 정리)보다 드문 말(자막, 엑셀)을 더 쳐 줌
  const idf = qs.map((_, i) => Math.log(1 + list.length / (1 + grid.filter((r) => r[i] > 0).length)));
  const askForeign = /중국|일본|영어|스페인|독일|프랑스/.test(q);
  const out = docs.map((d, i) => {
    const row = grid[i], hit = row.filter((x) => x > 0).length;
    let s = row.reduce((a, x, j) => a + x * idf[j], 0) * (0.4 + 0.6 * (hit / qs.length));
    if (!askForeign && FOREIGN.test(`${d.k.ko} ${d.k.about || ''}`)) s *= 0.45;
    if (d.k.kr) s *= 1.15;
    s *= 1 + Math.min(0.12, Math.log10(1 + d.k.st) / 45); // 별은 동점일 때나 갈리게 조금만
    const skills = d.k.sk.map((x, j) => ({ x, v: qs.reduce((a, g, m) => a + Math.max(0, ...g.map((t, y) => (has(d.sk[j], t) ? (y ? WEAK : 1) : 0))) * idf[m], 0) })).sort((a, b) => b.v - a.v);
    return { k: d.k, score: s, skills: (skills[0]?.v ? skills.filter((x) => x.v > 0) : skills).slice(0, 3).map((x) => x.x) };
  }).filter((o) => o.score > 0).sort((a, b) => b.score - a.score);
  return out.filter((o) => o.score >= out[0].score * 0.25).slice(0, n);
}
