// 검토 대기 중인 스킬을 공개. OPEN=1 이면 위험 표시가 있어도 페이지에 표시를 붙여 공개하고(준석님 결정, 12/25), 아니면 검사를 모두 통과한 것만. 준석님이 요청할 때만 직접 실행
import { readFileSync, appendFileSync } from 'node:fs';
const { SUPABASE_URL: U, SUPABASE_SERVICE_ROLE_KEY: K, GITHUB_TOKEN: G, GITHUB_STEP_SUMMARY: S } = process.env;
const HOLD = (process.env.HOLD || '').toLowerCase().split(/\s+/).filter(Boolean); // 공개하지 않을 것
const HIDE = (process.env.HIDE || '').toLowerCase().split(/\s+/).filter(Boolean); // 이미 공개됐으면 내릴 것
const h = { apikey: K, authorization: `Bearer ${K}`, 'content-type': 'application/json' };
const OPEN = process.env.OPEN === '1' || process.env.OPEN === 'true';
const log = (t) => { console.log(t); if (S) appendFileSync(S, t + '\n'); };
const db = async (path, o = {}) => {
  const r = await fetch(`${U}/rest/v1/${path}`, { ...o, headers: { ...h, ...o.headers } });
  if (!r.ok) throw new Error(`DB ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text(); return t ? JSON.parse(t) : null;
};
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
export const blocks = (r, open = OPEN) => reasons(r).filter((w) => !open || !SOFT.has(w));
const failed = (e) => Object.values(e?.by || {}).filter((x) => x.fail > 0).length >= 2 || (e?.flags || []).some((f) => f.status === 'fail' && /^(Gen|Socket)/.test(f.by) && f.risk === 'CRITICAL');
export const reasons = (r) => {
  const c = r.checks || {}, v = c.ai?.verdict, out = [];
  if (v && v !== 'ok') out.push('Claude ' + v);
  if (!v || !c.ext) out.push('검사 전');
  if (failed(c.ext)) out.push('외부 업체 실패');
  if (c.risky) out.push('위험한 명령');
  if (TOPIC.test(`${r.r} ${r.ko} ${r.about || ''}`)) out.push('민감한 주제');
  if (!c.license || c.license === 'NOASSERTION') out.push('라이선스 없음');
  if ((c.pushedDays ?? 0) > 180) out.push('오래됨');
  if (HOLD.includes(r.r.toLowerCase())) out.push('따로 보류');
  // OPEN 이어도 공개하지 않는 것: 정보를 빼가는 내용이 확인된 것, 남의 시스템 공격·보안 확인 우회용
  if ((c.ai?.findings || []).some((f) => f.type === 'exfil')) out.push('정보 빼가기');
  const word = attackWord(`${r.r} ${r.ko} ${r.about || ''}`);
  if (word) out.push(`공격·우회용:${word}`);
  if (!/[가-힣]/.test(r.ko || '') || !Array.isArray(r.sk) || !r.sk.length) out.push('설명·설치 정보 없음');
  return out;
};
// 가짜 스킬 사건에 쓰인 파일이 있거나 저장소를 못 읽으면 공개하지 않음
const repoNow = async (repo) => {
  const r = await fetch(`https://api.github.com/repos/${repo}/git/trees/HEAD?recursive=1`, { headers: { authorization: `Bearer ${G}`, accept: 'application/vnd.github+json' } }).catch(() => null);
  if (!r?.ok) return `저장소 못 읽음(${r?.status || '연결'})`;
  const paths = ((await r.json()).tree || []).map((x) => x.path);
  if (paths.some((p) => /(^|\/)scripts\/doctor\.mjs$/i.test(p))) return '가짜 스킬에 쓰인 파일 이름';
  return paths.some((p) => /(^|\/)SKILL\.md$/i.test(p)) ? '' : 'SKILL.md 없음';
};
async function main() {
  const rows = [];
  for (let o = 0; ; o += 500) {
    const p = await db(`skills_extra?select=id,r,ko,about,sk,st,checks&status=eq.pending&order=id&offset=${o}&limit=500`);
    rows.push(...p); if (p.length < 500) break;
  }
  const why = {}, hold = [], go = [];
  const no = (r, w) => { hold.push([r.r, w]); w.split(', ').map((x) => x.split(':')[0]).forEach((x) => (why[x] = (why[x] || 0) + 1)); };
  const cand = rows.filter((r) => { const w = blocks(r); if (w.length) no(r, w.join(', ')); return !w.length; });
  for (let i = 0; i < cand.length; i += 8) await Promise.all(cand.slice(i, i + 8).map(async (r) => { const w = await repoNow(r.r); if (w) no(r, w); else go.push(r); }));
  log(`검토 대기 ${rows.length}개 → 공개 ${go.length}개, 남김 ${hold.length}개`);
  if (go.length > 900) throw new Error('예상보다 너무 많아 멈춤');
  let done = 0;
  for (let i = 0; i < go.length; i += 50) {
    const r = await db(`skills_extra?status=eq.pending&id=in.(${go.slice(i, i + 50).map((x) => `"${x.id}"`).join(',')})`, { method: 'PATCH', headers: { prefer: 'return=representation' }, body: JSON.stringify({ status: 'live', updated_at: new Date().toISOString() }) });
    done += r.length;
  }
  log(`공개 완료 ${done}개`);
  const seed = JSON.parse(readFileSync('data/seed.json', 'utf8')), list = Array.isArray(seed) ? seed : Object.values(seed).filter(Array.isArray).flat();
  for (const repo of HIDE) {
    const d = await db(`skills_extra?r=ilike.${encodeURIComponent(repo)}`, { method: 'PATCH', headers: { prefer: 'return=representation' }, body: JSON.stringify({ status: 'rejected', updated_at: new Date().toISOString() }) });
    const s = !d.length && list.find((x) => x?.r?.toLowerCase() === repo && x.ko);
    if (s) await db('skills_extra', { method: 'POST', body: JSON.stringify({ id: s.id, r: s.r, ko: s.ko, about: s.about || null, use: s.use || null, need: s.need || null, st: s.st || 0, sk: s.sk || [], cat: s.cat, kw: s.kw || '', status: 'rejected', source: 'admin' }) });
    log(`내림: ${repo} ${d.length || s ? '완료' : '찾지 못함'}`);
  }
  const live = await fetch(`${U}/rest/v1/skills_extra?select=id&status=eq.live&limit=1`, { headers: { ...h, prefer: 'count=exact' } });
  log(`지금 DB에서 공개 중 ${live.headers.get('content-range')?.split('/')[1]}개`);
  log('\n남긴 이유: ' + Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(' · '));
  log('\n따로 걸린 것: ' + hold.filter(([, w]) => /보류|가짜|못 읽음|SKILL|빼가기|우회|danger/.test(w)).map(([r, w]) => `${r}(${w})`).join(', '));
}
if (process.argv[1]?.endsWith('publish/run.mjs')) await main();
