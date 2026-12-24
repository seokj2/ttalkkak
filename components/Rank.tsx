'use client';
import Link from 'next/link';
import { useState } from 'react';
import { SKILLS as SEED, SKILL_CATS, KR, inCat, fmtStars, type Skill } from '@/lib/seed';

export default function Rank({ skills: SKILLS = SEED, stars, growth, updated, full }: {
  skills?: Skill[]; stars: Record<string, number>; growth: Record<string, number>; updated: string | null; full?: boolean;
}) {
  const [tab, setTab] = useState<'st' | 'h'>('st');
  const [cat, setCat] = useState('전체');
  const [n, setN] = useState(50);
  const hasGrowth = Object.keys(growth).length > 0;
  const val = (r: (typeof SKILLS)[number]) => (tab === 'st' ? stars[r.r] ?? r.st : growth[r.r] ?? -1);
  const list = SKILLS.filter((r) => inCat(r, cat)).sort((a, b) => val(b) - val(a));
  const shown = full ? list.slice(0, n) : list.slice(0, 10);
  // 서버와 브라우저가 같은 날짜를 그리게 한국 시간(UTC+9)으로 고정
  const day = updated ? new Date(Date.parse(updated) + 9 * 3600_000) : null;
  return (
    <section className={'mod' + (full ? '' : ' side-rank')} id="rank">
      <div className="t"><h2>스킬 순위</h2><span>GitHub 별 기준</span></div>
      <div className="b">
        <div className="tabs" role="group" aria-label="정렬 기준">
          <button aria-pressed={tab === 'st'} onClick={() => setTab('st')}>GitHub 별</button>
          <button aria-pressed={tab === 'h'} onClick={() => setTab('h')}>급상승</button>
        </div>
        <div className="rcats">
          {[SKILL_CATS[0], KR, ...SKILL_CATS.slice(1)].filter((c) => SKILLS.some((s) => inCat(s, c))).map((c) => <button key={c} className={c === cat ? 'on' : ''} onClick={() => { setCat(c); setN(50); }}>{c}</button>)}
        </div>
        {tab === 'h' && !hasGrowth ? (
          <p className="empty">별 수 기록이 이틀 쌓이면 급상승 순위가 떠요.</p>
        ) : (
          <div id="list">
            {shown.map((r, k) => (
              <Link className="row" key={r.id} href={'/skills/' + r.id}>
                <span className="rk mono">{k + 1}</span>
                <span><span className="nm">{r.r}</span><span className="ko">{r.ko}</span></span>
                <span className="val mono">{tab === 'h' ? <><span className="up">▲</span> {growth[r.r] ?? 0}%</> : '★ ' + fmtStars(stars[r.r] ?? r.st)}</span>
              </Link>
            ))}
          </div>
        )}
        {full && list.length > n && <button type="button" className="btn" onClick={() => setN(n + 50)} style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}>더 보기</button>}
        {!full && list.length > 10 && <Link className="btn" href="/skills" style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}>{list.length}개 전체 보기</Link>}
        {day && <p className="note">{day.getUTCMonth() + 1}월 {day.getUTCDate()}일 기준</p>}
      </div>
    </section>
  );
}
