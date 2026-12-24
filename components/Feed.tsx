'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { CATS, SKILLS as SEED_SKILLS, findSkills, fmtStars, SKILL_POST, type Recipe, type Skill } from '@/lib/seed';
import type { Check } from '@/lib/skillmeta';
import Thumb from './Thumb';
import Shorts, { vidOf } from './Shorts';
import { Avatar } from './Avatar';

type Stats = { ddk: Record<string, number>; votes: Record<string, number>; reviews: Record<string, number> };
const SORTS = [
  { k: 'hot', t: '지금 뜨는' },
  { k: 'vote', t: '추천 많은' },
  { k: 'review', t: '후기 많은' },
  { k: 'new', t: '새로 올라온' },
] as const;

export default function Feed({ list, names, skills: SKILLS = SEED_SKILLS, stats, checks = {}, stars = {}, avatars = {} }: { avatars?: Record<string, string>; checks?: Record<string, Check>; stars?: Record<string, number>; list: Recipe[]; names: Record<string, string>; skills?: Skill[]; stats?: Stats }) {
  const [cat, setCat] = useState('전체');
  const [sort, setSort] = useState<(typeof SORTS)[number]['k']>('hot');
  const st = stats || { ddk: {}, votes: {}, reviews: {} };
  const q = (useSearchParams().get('q') || '').trim().toLowerCase();
  const shown = list.filter((x) => (cat === '전체' || x.category === cat) &&
    (!q || (x.title + x.category + x.prompt + (names[x.author] || '')).toLowerCase().includes(q)));
  // 글이 하나도 없는 분류는 숨김
  const cats = CATS.filter((c) => c === '전체' || list.some((x) => x.category === c) || (c === SKILL_POST && SKILLS.some((k) => checks[k.r.toLowerCase()])));
  const by = { hot: st.ddk, vote: st.votes, review: st.reviews, new: null }[sort];
  if (by) shown.sort((a, b) => (by[b.id] || 0) - (by[a.id] || 0)); // 같은 숫자면 최신순 그대로
  const skills = q ? [...new Map([...SKILLS.filter((k) => (k.ko + ' ' + k.r).toLowerCase().includes(q)), ...findSkills(q, {}, SKILLS)].map((k) => [k.id, k])).values()].slice(0, 4) : [];
  const checked = cat === SKILL_POST && !q ? SKILLS.filter((k) => checks[k.r.toLowerCase()]).sort((a, b) => (stars[b.r] ?? b.st) - (stars[a.r] ?? a.st)) : [];
  const vids = shown.filter((x) => vidOf(x));
  const [open, setOpen] = useState<number | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const people = q ? Object.entries(names).filter(([h, n]) => (n + h).toLowerCase().includes(q)).slice(0, 8) : [];
  return (
    <section id="recipes">
      <div>
        <div className="cats">
          {cats.map((c) => <button key={c} aria-pressed={c === cat} onClick={() => setCat(c)}>{c}</button>)}
        </div>
        {cat !== SKILL_POST && <div className="sorts">
          {SORTS.map((o) => <button key={o.k} aria-pressed={o.k === sort} onClick={() => setSort(o.k)}>{o.t}</button>)}
        </div>}
        {!!people.length && (
          <div className="uhits">
            {people.map(([h, n]) => <Link key={h} href={'/u/' + h}><Avatar k={h} name={n} src={avatars[h]} /><span><b>{n}</b><small>@{h}</small></span></Link>)}
          </div>
        )}
        {!!skills.length && (
          <div className="uhits">
            {skills.map((k) => <Link key={k.id} href={'/skills/' + k.id}><span className="skic mono">스킬</span><span><b>{k.ko}</b><small>{k.r}</small></span></Link>)}
          </div>
        )}
        {shown.length ? (
          <div className="thumbs">{shown.map((x) => <Thumb key={x.id} x={x} n={{ d: st.ddk[x.id] || 0, v: st.votes[x.id] || 0, r: st.reviews[x.id] || 0 }} onOpen={vidOf(x) ? () => setOpen(vids.indexOf(x)) : undefined} />)}</div>
        ) : !checked.length && (
          <p className="empty">이 조건의 ㄸㄲ은 아직 없어요.</p>
        )}
        {!!checked.length && (
          <div className="ckl">
            {checked.map((k) => { const c = checks[k.r.toLowerCase()]; return (
              <Link key={k.id} href={'/skills/' + k.id}>
                <b>{k.ko}</b>
                <small>{k.r} · ★ {fmtStars(stars[k.r] ?? k.st)}</small>
                <span className="tg">
                  {c.bad.length ? <i className="no">주의할 명령 있음</i> : <i className="ok">주의할 명령 못 찾음</i>}
                  {!!c.scripts && <i>실행 파일 {c.scripts}개</i>}
                  {c.net && <i>인터넷 접속</i>}
                  {c.key && <i>계정·API 키</i>}
                </span>
              </Link>
            ); })}
          </div>
        )}
      </div>
      {open !== null && <Shorts list={vids} start={open} onClose={close} />}
    </section>
  );
}
