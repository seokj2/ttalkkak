// 스킬을 공개해도 되는지 보는 기준. 한꺼번에 공개(run.mjs)와 자동 공개(lib/want.ts)가 같이 씀
// components/AdminSkills.tsx 의 reasons() 와 같은 기준
const TOPIC = /trad(e|er|ing)|주식|매매|captcha|bypass|crack|(^|[^a-z])red[-_ ]?team|offensive|exploit|bug[-_ ]?hunt|ctf|scrap|공격|해킹|사주|명반|자미두수|연애/i;
const ATTACK = /captcha|bypass|crack|(^|[^a-z])red[-_ ]?team|offensive|exploit|bug[-_ ]?hunt|공격|해킹/i;
// 공격·우회용으로 걸린 말. 뜻이 분명히 다른 것만 빼고 봄: 'on crack'(아주 세다는 속어), 게임 캐릭터의 공격 동작
const GAME = /게임|스프라이트|sprite/i, MOVE = '걷기|걷는|달리기|뛰기|점프|피격|모션|동작|애니메이션';
export const attackWord = (t) => {
  let x = t.replace(/\bon[- ]crack\b/gi, ' ');
  if (GAME.test(x)) x = x.replace(new RegExp(`(${MOVE})[\\s·,/]{0,3}공격|공격(하는)?[\\s·,/]{0,3}(${MOVE})`, 'g'), ' ');
  return x.match(ATTACK)?.[0].trim() || '';
};
// 페이지에 표시만 하고 공개해도 되는 이유
const SOFT = new Set(['Claude caution', '외부 업체 실패', '위험한 명령', '민감한 주제', '라이선스 없음', '오래됨']);
export const blocks = (r, open = false, hold = []) => reasons(r, hold).filter((w) => !open || !SOFT.has(w));
const failed = (e) => Object.values(e?.by || {}).filter((x) => x.fail > 0).length >= 2 || (e?.flags || []).some((f) => f.status === 'fail' && /^(Gen|Socket)/.test(f.by) && f.risk === 'CRITICAL');
export const reasons = (r, hold = []) => {
  const c = r.checks || {}, v = c.ai?.verdict, out = [];
  if (v && v !== 'ok') out.push('Claude ' + v);
  if (!v || !c.ext) out.push('검사 전');
  if (failed(c.ext)) out.push('외부 업체 실패');
  if (c.risky) out.push('위험한 명령');
  if (TOPIC.test(`${r.r} ${r.ko} ${r.about || ''}`)) out.push('민감한 주제');
  if (!c.license || c.license === 'NOASSERTION') out.push('라이선스 없음');
  if ((c.pushedDays ?? 0) > 180) out.push('오래됨');
  if (hold.includes(r.r.toLowerCase())) out.push('따로 보류');
  // OPEN 이어도 공개하지 않는 것: 정보를 빼가는 내용이 확인된 것, 남의 시스템 공격·보안 확인 우회용
  if ((c.ai?.findings || []).some((f) => f.type === 'exfil')) out.push('정보 빼가기');
  const word = attackWord(`${r.r} ${r.ko} ${r.about || ''}`);
  if (word) out.push(`공격·우회용:${word}`);
  if (!/[가-힣]/.test(r.ko || '') || !Array.isArray(r.sk) || !r.sk.length) out.push('설명·설치 정보 없음');
  return out;
};
// 가짜 스킬 사건에 쓰인 파일이 있거나 저장소를 못 읽으면 공개하지 않음
export const repoNow = async (repo, token) => {
  const r = await fetch(`https://api.github.com/repos/${repo}/git/trees/HEAD?recursive=1`, { headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'user-agent': 'ttalkkak', accept: 'application/vnd.github+json' } }).catch(() => null);
  if (!r?.ok) return `저장소 못 읽음(${r?.status || '연결'})`;
  const paths = ((await r.json()).tree || []).map((x) => x.path);
  if (paths.some((p) => /(^|\/)scripts\/doctor\.mjs$/i.test(p))) return '가짜 스킬에 쓰인 파일 이름';
  return paths.some((p) => /(^|\/)SKILL\.md$/i.test(p)) ? '' : 'SKILL.md 없음';
};
