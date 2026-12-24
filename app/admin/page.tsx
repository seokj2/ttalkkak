'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMe } from '@/lib/useMe';
import AdminSkills from '@/components/AdminSkills';
import AdminVerify from '@/components/AdminVerify';
import AdminEvals from '@/components/AdminEvals';
import AdminHold from '@/components/AdminHold';
import AdminWork from '@/components/AdminWork';
import AdminWant from '@/components/AdminWant';

type Row = { id: number; at: string; who: string; kind: 'reel' | 'text' | 'hint' | 'human'; result: string; summary: string; reason: string; err: string; trace: string };

const KIND = { reel: '릴스', text: '글', hint: '안내', human: '운영자 답장' };
const when = (s: string) => { const d = new Date(s); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getMonth() + 1}.${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`; };

export default function Page() {
  return <Suspense><Admin /></Suspense>;
}

function Admin() {
  const me = useMe();
  const sp = useSearchParams();
  const [tab, setTab] = useState<'dm' | 'want' | 'skill' | 'verify' | 'hold' | 'eval' | 'work'>((['want', 'skill', 'verify', 'hold', 'eval', 'work'].includes(sp.get('tab') || '') ? sp.get('tab') : 'dm') as 'dm' | 'want' | 'skill' | 'verify' | 'hold' | 'eval' | 'work');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [all, setAll] = useState(false);
  const load = () => {
    setRows(null);
    fetch('/api/ig/log').then((r) => r.json()).then((j) => setRows(j.rows || [])).catch(() => setRows([]));
  };
  useEffect(() => { if (me?.isAdmin) load(); }, [me]); // eslint-disable-line react-hooks/exhaustive-deps
  if (me === undefined) return null;
  if (!me?.isAdmin) return <div className="narrow"><section className="mod dt"><div className="b"><p>관리자만 볼 수 있어요.</p></div></section></div>;
  const shown = (rows || []).filter((r) => all || r.kind === 'reel');
  const tone = (r: Row) => (r.err && r.err !== 'text ok' ? 'bad' : r.result.startsWith('ㄸㄲ') || (r.result.startsWith('스킬:')) ? 'ok' : 'none');
  return (
    <div className="wrap cols" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}><div className="col">
      <div className="admtabs" role="tablist">
        <button role="tab" aria-selected={tab === 'dm'} onClick={() => setTab('dm')}>인스타 DM</button>
        <button role="tab" aria-selected={tab === 'verify'} onClick={() => setTab('verify')}>릴스 검증</button>
        <button role="tab" aria-selected={tab === 'want'} onClick={() => setTab('want')}>없는 스킬</button>
        <button role="tab" aria-selected={tab === 'skill'} onClick={() => setTab('skill')}>스킬</button>
        <button role="tab" aria-selected={tab === 'hold'} onClick={() => setTab('hold')}>검토 대기</button>
        <button role="tab" aria-selected={tab === 'eval'} onClick={() => setTab('eval')}>스킬 검증</button>
        <button role="tab" aria-selected={tab === 'work'} onClick={() => setTab('work')}>작업 기록</button>
      </div>
      {tab === 'work' ? <AdminWork /> : tab === 'want' ? <section className="mod"><div className="b"><AdminWant /></div></section> : tab === 'eval' ? <section className="mod"><div className="b"><AdminEvals /></div></section> : tab === 'hold' ? <section className="mod"><div className="b"><AdminHold /></div></section> : tab === 'verify' ? <AdminVerify /> : tab === 'skill' ? (
        <section className="mod"><div className="b"><AdminSkills focus={sp.get('r') || undefined} /></div></section>
      ) : (
      <section className="mod">
        <div className="t"><h2>인스타 DM</h2><button onClick={load}>새로고침</button></div>
        <div className="b">
          <div className="tabs"><button aria-pressed={!all} onClick={() => setAll(false)}>릴스·게시글</button><button aria-pressed={all} onClick={() => setAll(true)}>전체</button></div>
          {rows === null ? <p className="empty">불러오는 중</p> : shown.length ? (
            <ul className="dmlog">
              {shown.map((r) => (
                <li key={r.id}>
                  <div className="meta"><span>{when(r.at)}</span><span>{KIND[r.kind]}</span><span className="mono">{r.who}</span></div>
                  <p className={'dmres ' + tone(r)}>{r.err && r.err !== 'text ok' ? r.err : r.result || KIND[r.kind]}</p>
                  {(r.summary || r.reason) && (
                    <div className="two">
                      <div><b>릴스 내용</b><p>{r.summary || '-'}</p></div>
                      <div><b>판단 이유</b><p>{r.reason || '-'}</p></div>
                    </div>
                  )}
                  {r.trace && <details><summary>분석 기록</summary><p>{r.trace}</p></details>}
                </li>
              ))}
            </ul>
          ) : <p className="empty">기록이 없어요.</p>}
        </div>
      </section>
      )}
    </div></div>
  );
}
