// 같이 쓰면 좋은 스킬 흐름. 순서대로 쓰는 묶음이고, 각 단계에 그 스킬이 맡는 일을 적음
export type Combo = { id: string; t: string; steps: [string, string][] };

export const COMBOS: Combo[] = [
  { id: 'startup', t: '사업 아이디어를 서비스 화면까지', steps: [
    ['g-jakeschincariol-founder-skill', '아이디어가 될 사업인지 검증'],
    ['mattpocock-skills', 'grill-me로 기획의 빈틈 질문받기'],
    ['g-pbakaus-impeccable', '첫 화면 디자인'],
  ] },
  { id: 'code', t: 'AI 코딩을 실수 없이', steps: [
    ['g-obra-superpowers', '계획 → 테스트 → 구현 순서로 만들기'],
    ['g-garrytan-gstack', '만든 코드 검토하고 PR 정리'],
    ['g-cloudflare-security-audit-skill', '배포 전 보안 점검'],
  ] },
  { id: 'design', t: 'AI 티 안 나는 웹페이지', steps: [
    ['g-leonxlnx-taste-skill', '디자인 방향 잡기'],
    ['g-pbakaus-impeccable', '화면 다듬고 어색한 곳 잡기'],
    ['g-emilkowalski-skills', '움직임(애니메이션) 넣기'],
  ] },
  { id: 'job', t: '공고 고르기부터 자소서까지', steps: [
    ['g-career-ops-hq-career-ops', '공고와 내 이력서 맞는지 점수 매기기'],
    ['g-ai-job-search-dev-ai-job-search', '이력서 맞춤 수정, 자기소개서 초안'],
    ['g-blader-humanizer', 'AI가 쓴 티 나는 문장 고치기'],
  ] },
  { id: 'insta', t: '반응 조사해서 인스타 글 쓰기', steps: [
    ['g-mvanhorn-last30days-skill', '최근 30일 사람들 반응 조사'],
    ['ig-agent', '인스타 게시물·캡션 만들기'],
    ['g-blader-humanizer', '사람 말투로 다듬기'],
  ] },
  { id: 'paper', t: '논문 쓰기', steps: [
    ['g-imbad0202-academic-research-skills', '자료 조사하고 초안 쓰기'],
    ['g-yuan1z0825-nature-skills', '학술 문장으로 다듬기'],
    ['g-cathrynlavery-diagram-design', '논문에 넣을 그림 그리기'],
  ] },
  { id: 'deck', t: '발표 자료 만들기', steps: [
    ['g-mvanhorn-last30days-skill', '발표 주제 최근 동향 조사'],
    ['g-cathrynlavery-diagram-design', '핵심 내용을 그림으로'],
    ['g-hugohe3-ppt-master', '파워포인트 파일로 만들기'],
  ] },
  { id: 'promo', t: '만든 서비스 홍보 영상', steps: [
    ['g-latent-spaces-brag', '프로젝트로 짧은 홍보 영상 만들기'],
    ['g-kajisho5-ffmpeg-skill', '자르고 자막 넣고 편집하기'],
  ] },
];

// 내려간 스킬은 단계에서 빼고, 두 개 이상 남은 조합만 보여줌
export const liveCombos = (has: (id: string) => boolean) =>
  COMBOS.map((c) => ({ ...c, steps: c.steps.filter(([s]) => has(s)) })).filter((c) => c.steps.length > 1);

export const combosFor = (id: string, has: (id: string) => boolean) =>
  liveCombos(has).filter((c) => c.steps.some(([s]) => s === id));

// 저장소 이름이 뜻 없는 낱말이면 만든 사람 이름으로
const GENERIC = /^(\.?claude|skills?|agent-?skills|claude-?skills|claude-?code-?skills|awesome-.*)$/i;
export const nameOf = (r: string) => { const [o, n] = r.split('/'); return !n || GENERIC.test(n) ? `${o} 스킬 모음` : n; };
