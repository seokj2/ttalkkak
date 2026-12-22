import Link from 'next/link';
import { after } from 'next/server';
import { notFound } from 'next/navigation';
import Thumb from '@/components/Thumb';
import Copy from '@/components/Copy';
import TrySkill from '@/components/TrySkill';
import { AiButtons } from '@/components/RecipeParts';
import AdminSkillLink from '@/components/AdminSkillLink';
import { Ages } from '@/components/AdminEvals';
import { allRecipes, counts, profileNames, starData } from '@/lib/db';
import { fmtStars, installCmd } from '@/lib/seed';
import { allSkills } from '@/lib/skills';
import { CHK_V, buildMeta, readMeta, stale } from '@/lib/skillmeta';
import { combosFor } from '@/lib/combos';

const GENERIC = /^(\.?claude|skills?|agent-?skills|claude-?skills|claude-?code-?skills|awesome-.*)$/i;
const nameOf = (r: string) => { const [o, n] = r.split('/'); return !n || GENERIC.test(n) ? `${o} 스킬 모음` : n; };

export const dynamic = 'force-dynamic';
export const maxDuration = 60;


const tok = (u: { in: number; out: number }) => `${Math.round((u.in + u.out) / 1000).toLocaleString('ko-KR')}k`;

export default async function SkillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const all = await allSkills();
  const r = all.find((s) => s.id === id);
  if (!r) notFound();
  const [list, sd, c, meta] = await Promise.all([allRecipes(), starData(), counts(), readMeta(r.r)]);
  if (stale(meta, !!r.use?.length)) after(() => buildMeta(r, meta));
  const intros = list.filter((x) => x.skills.includes(r.id))
    .sort((a, b) => (c.ddk[b.id] || 0) - (c.ddk[a.id] || 0) || b.createdAt - a.createdAt);
  const names = await profileNames(intros.map((x) => x.author));
  const stars = (k: { r: string; st: number }) => sd.stars[k.r] ?? k.st;
  const uses = r.use?.length ? r.use : meta?.use || [];

  const [owner, repo] = r.r.split('/');
  const title = nameOf(r.r);
  const byId = new Map(all.map((k) => [k.id, k]));
  const combos = combosFor(r.id, (k) => byId.has(k));
  const related = all.filter((k) => k.id !== r.id && k.cat === r.cat).sort((a, b) => stars(b) - stars(a)).slice(0, 3);
  const facts: [string, React.ReactNode][] = [
    ['GitHub 별', <span key="s" className="mono">★ {fmtStars(stars(r))}</span>],
  ];
  return (
    <div className="wrap skpg">
      <div className="skh">
        <div className="skttl">
          <h1>{title}</h1>
          {meta?.s && <span className="grade g-s">딸깍 S</span>}
        </div>
        <p className="by">
          <a className="au" href={'https://github.com/' + owner} target="_blank" rel="noopener">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`https://github.com/${owner}.png?size=48`} alt="" width={22} height={22} />
            {owner}
          </a>
          <span>{r.cat}</span>
        </p>
        <AdminSkillLink repo={r.r} />
      </div>

      <div className="skgrid">
        <div className="skmain">
          <p className="lead">{r.about || r.ko}</p>

          {meta?.s && (
            <section>
              <h2>스킬 없이 vs 스킬 써서</h2>
              <p className="task">같은 요청: {meta.s.task}</p>
              {meta.s.before ? (
                <div className="vs2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <figure><img src={meta.s.before} alt="" /><figcaption>스킬 없이</figcaption></figure>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <figure><img src={meta.s.after} alt="" /><figcaption>스킬 써서</figcaption></figure>
                </div>
              ) : (
                <div className="vs2">
                  <figure><pre className="p vstx">{meta.s.beforeText}</pre><figcaption>스킬 없이</figcaption></figure>
                  <figure><pre className="p vstx">{meta.s.afterText}</pre><figcaption>스킬 써서</figcaption></figure>
                </div>
              )}
              {meta.s.judge?.total ? (
                <div className="panel">
                  <p className="pv">AI 가상 사용자 {meta.s.judge.total}명 중 <b>{meta.s.judge.skill}명</b>이 스킬 쪽을 골랐어요</p>
                  {meta.s.judge.byAge && <Ages by={meta.s.judge.byAge} />}
                  {meta.s.judge.quotes && <div className="qs">{[...meta.s.judge.quotes.skill.slice(0, 2), ...meta.s.judge.quotes.plain.slice(0, 2)].map((q) => <p key={q}>“{q}”</p>)}</div>}
                </div>
              ) : !!meta.s.judge?.reasons?.length && <ul className="vsr">{meta.s.judge.reasons.map((x) => <li key={x}>{x}</li>)}</ul>}
              {meta.s.usage?.plain && meta.s.usage?.skill && (
                <div className="scroll"><table className="vsu"><thead><tr><th></th><th>스킬 없이</th><th>스킬 써서</th></tr></thead><tbody>
                  <tr><th>쓴 토큰</th><td>{tok(meta.s.usage.plain)}</td><td>{tok(meta.s.usage.skill)}</td></tr>
                  <tr><th>걸린 시간</th><td>{Math.round(meta.s.usage.plain.ms / 60000)}분</td><td>{Math.round(meta.s.usage.skill.ms / 60000)}분</td></tr>
                </tbody></table></div>
              )}
            </section>
          )}

          {(!!uses.length || !!meta?.not.length) && (
            <section className="fit">
              {!!uses.length && <div><h2>이럴 때 써요</h2><ul className="yes">{uses.map((u) => <li key={u}>{u}</li>)}</ul></div>}
              {!!meta?.not.length && <div><h2>이럴 땐 안 맞아요</h2><ul className="no">{meta.not.map((u) => <li key={u}>{u}</li>)}</ul></div>}
            </section>
          )}

          {!!combos.length && (
            <section>
              <h2>같이 쓰면 좋은 스킬</h2>
              <div className="combos">
                {combos.map((cb) => (
                  <div key={cb.id} className="combo">
                    <b>{cb.t}</b>
                    <ol>
                      {cb.steps.map(([sid, role]) => { const k = byId.get(sid)!; return (
                        <li key={sid} className={sid === r.id ? 'me' : undefined}>
                          {sid === r.id ? <span className="cn">{nameOf(k.r)}</span> : <Link className="cn" href={'/skills/' + sid}>{nameOf(k.r)}</Link>}
                          <span>{role}</span>
                        </li>
                      ); })}
                    </ol>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section>
            {r.agent ? (
              <>
                <h2 id="agent">Claude Code에 맡기기</h2>
                {r.need && <p className="note">{r.need}</p>}
                <AiButtons p={r.agent} ai={['code']} rid="skill-agent" />
                <details className="pd"><summary>프롬프트 보기</summary><pre className="p">{r.agent}</pre></details>
              </>
            ) : (
              <>
                <h2>설치 없이 바로 써보기</h2>
                <TrySkill r={r} initial={r.use?.[0] || ''} />
              </>
            )}
          </section>

          {!!intros.length && (
            <section>
              <h2>이 스킬로 만든 ㄸㄲ</h2>
              <div className="thumbs">{intros.map((x) => <Thumb key={x.id} x={x} by={names[x.author]} />)}</div>
            </section>
          )}

          {r.sk.length > 0 && (
            <section>
              <h2>설치해서 계속 쓰기</h2>
              <div className="sklines">
                {r.sk.map(([n, d]) => { const cmd = installCmd(r, n); return (
                  <div key={n} className="skl">
                    <div><b>{n}</b>{d && <span>{d}</span>}</div>
                    <div className="cmd"><code className="mono">{cmd}</code><Copy text={cmd} /></div>
                  </div>
                ); })}
              </div>
            </section>
          )}
        </div>

        <div className="skside">
          {meta?.chk?.v === CHK_V && !!meta.chk.skills && (
            <div className={'chk' + (meta.chk.bad.length ? ' warn' : '')}>
              <h2>설치 전 확인</h2>
              <ul>
                <li><span>주의할 명령</span><b>{meta.chk.bad.length ? '있음' : '못 찾음'}</b></li>
                {meta.chk.bad.map((b) => <li key={b} className="b">{b}</li>)}
                <li><span>실행 파일</span><b>{meta.chk.scripts ? `${meta.chk.scripts}개` : '없음'}</b></li>
                <li><span>인터넷 접속</span><b>{meta.chk.net ? '있음' : '못 찾음'}</b></li>
                <li><span>계정·API 키</span><b>{meta.chk.key ? '필요할 수 있음' : '못 찾음'}</b></li>
              </ul>
              <small>{meta.chk.all > meta.chk.skills ? `스킬 ${meta.chk.all}개 중 ${meta.chk.skills}개` : meta.chk.all > 1 ? `스킬 ${meta.chk.all}개 전부` : ''} 자동 확인 · 안전 보증은 아니에요</small>
            </div>
          )}
          <dl className="facts">
            {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            {r.need && <div className="wide"><dt>필요한 것</dt><dd>{r.need}</dd></div>}
          </dl>
          <a className="btn gh" href={'https://github.com/' + r.r} target="_blank" rel="noopener">GitHub에서 보기 ↗</a>
          {!intros.length && <Link className="mini" href={'/upload?skill=' + encodeURIComponent(r.r)}>이 스킬로 만든 결과 올리기</Link>}
        </div>
      </div>

      {!!related.length && (
        <section className="rel">
          <h2>{r.cat} 다른 스킬</h2>
          <div className="relg">
            {related.map((k) => (
              <Link key={k.id} href={'/skills/' + k.id}>
                <b>{nameOf(k.r)}</b>
                <span>{k.ko}</span>
                <small className="mono">★ {fmtStars(stars(k))}</small>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
