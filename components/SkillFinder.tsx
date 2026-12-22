'use client';
import { Mark } from './Mark';
import Link from 'next/link';
import { useState } from 'react';
import { findSkills, fmtStars, type Skill } from '@/lib/seed';

type Hit = { s: Skill; why: string };

export default function SkillFinder({ stars, skills }: { stars: Record<string, number>; skills: Skill[] }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Hit[] | null>(null);
  const go = async (t: string) => {
    if (busy || t.trim().length < 2) return;
    setQ(t); setBusy(true); setRes(null);
    const r = await fetch('/api/skills/find', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q: t.trim() }) })
      .then((x) => (x.ok ? x.json() : null)).catch(() => null) as { list?: { id: string; why: string }[] } | null;
    const by = new Map(skills.map((s) => [s.id, s]));
    setRes(r?.list ? r.list.flatMap((x) => (by.has(x.id) ? [{ s: by.get(x.id)!, why: x.why }] : [])) : findSkills(t, stars, skills).map((s) => ({ s, why: '' })));
    setBusy(false);
  };
  return (
    <section className="mod" id="skrec">
      <div className="t"><h2>어떤 스킬을 쓸까?</h2></div>
      <div className="b">
        <form id="skf" onSubmit={(e) => { e.preventDefault(); go(q); }}>
          <label htmlFor="skq" style={{ position: 'absolute', left: -9999 }}>하고 싶은 작업</label>
          <input id="skq" value={q} onChange={(e) => setQ(e.target.value)} maxLength={200} placeholder="하고 싶은 일을 적어주세요" />
          <button type="submit" className="btn ddk" disabled={busy}><Mark size={18} bare mono />{busy ? '찾는 중' : '딸깍'}</button>
        </form>
        {!res && !busy && (
          <div className="skex">{['회의록 정리해서 공유하고 싶어요', '한글 파일로 보고서 만들기', '자소서 첨삭', '유튜브 쇼츠 대본'].map((t) => <button key={t} type="button" onClick={() => go(t)}>{t}</button>)}</div>
        )}
        <div id="skout" aria-live="polite">
          {busy && [0, 1, 2].map((i) => <div key={i} className="skp wait" />)}
          {res && (res.length ? res.map(({ s: r, why }) => (
            <Link className="skp" key={r.id} href={'/skills/' + r.id}>
              <b>{r.ko}</b>
              <span className="r">{r.r} · ★ {fmtStars(stars[r.r] ?? r.st)}</span>
              {why && <span className="why">{why}</span>}
            </Link>
          )) : <p className="note" style={{ margin: 0 }}>딱 맞는 스킬을 못 찾았어요.</p>)}
        </div>
      </div>
    </section>
  );
}
