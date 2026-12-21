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
import { fmtStars, installCmd, SKILLS as SEED } from '@/lib/seed';
import { allSkills } from '@/lib/skills';
import { buildMeta, readMeta, stale } from '@/lib/skillmeta';

export const dynamic = 'force-dynamic';

const ago = (iso: string | null) => {
  if (!iso) return null;
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  return d < 1 ? '오늘' : d < 30 ? `${d}일 전` : d < 365 ? `${Math.floor(d / 30)}달 전` : `${Math.floor(d / 365)}년 전`;
};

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
  const picked = SEED.some((s) => s.r.toLowerCase() === r.r.toLowerCase());
  const grade = meta?.s ? { k: 's', t: '딸깍 S', d: '딸깍이 직접 써봤어요' } : picked ? { k: 'a', t: '딸깍 선정', d: '딸깍이 골랐어요' } : { k: 'b', t: '자동 검사 통과', d: '직접 써보지는 않았어요' };
  const [owner, repo] = r.r.split('/');
  const related = all.filter((k) => k.id !== r.id && k.cat === r.cat).sort((a, b) => stars(b) - stars(a)).slice(0, 3);
  const facts: [string, React.ReactNode][] = [
    ['GitHub 별', <span key="s" className="mono">★ {fmtStars(stars(r))}</span>],
    ...(meta?.pushed ? [['최근 업데이트', ago(meta.pushed)] as [string, React.ReactNode]] : []),
    ...(meta?.license ? [['라이선스', <span key="l" className="mono">{meta.license}</span>] as [string, React.ReactNode]] : []),
    ...(r.sk.length ? [['들어있는 스킬', `${r.sk.length}개`] as [string, React.ReactNode]] : []),
  ];
  return (
    <div className="wrap skp">
      <div className="skh">
        <div className="skt">
          <h1>{repo || r.r}</h1>
          <span className={'grade g-' + grade.k}>{grade.t}</span>
        </div>
        <p className="by">{owner} · {r.cat} · <span>{grade.d}</span></p>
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
                  <p className="pv"><b>가상 한국인 사용자 {meta.s.judge.total}명</b> 중 <b>{meta.s.judge.skill}명</b>이 스킬 쪽, {meta.s.judge.plain}명이 스킬 없는 쪽을 골랐어요{meta.s.judge.same ? ` (${meta.s.judge.same}명은 차이 없음)` : ''}.</p>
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
                <b>{k.r.split('/')[1] || k.r}</b>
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
