'use client';
import { useEffect, useState } from 'react';
import type { WantView } from '@/lib/want';

const TABS = [['all', '전체'], ['wait', '진행 중'], ['no', '확인 필요'], ['ok', '공개됨']] as const;
const stars = (n: number) => (n >= 1000 ? (n / 1000).toFixed(1) + 'k' : n);

function Item({ w, act, busy }: { w: WantView; act: (b: object) => void; busy: boolean }) {
  const [repo, setRepo] = useState('');
  const pick = (r: string) => act({ act: 'pick', name: w.name, r });
  return (
    <li>
      <div className="h"><b>{w.name}</b>{!!w.reels && <span>릴스 {w.reels} · {w.people}명</span>}</div>
      <div className="tags"><span className={w.tone === 'no' ? 'no' : ''}>{w.state}</span>{w.reasons.map((r) => <span key={r} className="no">{r}</span>)}</div>
      {w.r && <p><a href={'https://github.com/' + w.r} target="_blank" rel="noopener">{w.r}</a></p>}
      {!w.r && !w.skip && !!w.cands?.length && <div className="acts">{w.cands.map((c) => <button key={c.r} disabled={busy} onClick={() => pick(c.r)}>{c.r} ★{stars(c.st)}</button>)}</div>}
      {!w.r && !w.skip && (
        <form className="acts" onSubmit={(e) => { e.preventDefault(); pick(repo); }}>
          <input aria-label={w.name + ' 저장소'} placeholder="owner/repo" value={repo} onChange={(e) => setRepo(e.target.value)} />
          <button disabled={busy || !repo.trim()}>검사하기</button>
        </form>
      )}
      {w.tone !== 'ok' && (
        <div className="acts">
          {(w.skip || w.state === '검사하지 못함' || w.state === '저장소 확인 필요') && <button disabled={busy} onClick={() => act({ act: 'retry', name: w.name })}>다시</button>}
          {!w.skip && <button disabled={busy} onClick={() => act({ act: 'skip', name: w.name })}>빼기</button>}
        </div>
      )}
    </li>
  );
}

export default function AdminWant() {
  const [rows, setRows] = useState<WantView[] | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('all');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => fetch('/api/admin/want').then((r) => r.json()).then((j) => setRows(j.rows || [])).catch(() => { setRows([]); setMsg('불러오지 못했어요'); });
  useEffect(() => { load(); }, []);
  const act = async (b: object) => {
    setBusy(true); setMsg('');
    const j = await fetch('/api/admin/want', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json()).catch(() => null);
    setMsg(!j?.ok ? j?.error || '실패했어요' : j.live ? `저장소 ${j.found}개 찾음 · 공개 ${j.live.length}개` : j.error || '');
    await load();
    setBusy(false);
  };
  const shown = (rows || []).filter((w) => tab === 'all' || w.tone === tab);
  return (
    <div className="adms">
      <div className="top">
        <div className="seg" role="tablist">{TABS.map(([k, n]) => <button key={k} role="tab" aria-selected={tab === k} aria-pressed={tab === k} onClick={() => setTab(k)}>{n} <b>{rows ? rows.filter((w) => k === 'all' || w.tone === k).length : ''}</b></button>)}</div>
        <button disabled={busy} onClick={() => act({ act: 'run' })}>{busy ? '처리하는 중' : '지금 처리'}</button>
        <a href="https://github.com/seokj2/ttalkkak/actions/workflows/skill-want.yml" target="_blank" rel="noopener">검사 승인</a>
        {msg && <span className="sub">{msg}</span>}
      </div>
      {rows === null ? <p className="empty">불러오는 중</p> : shown.length ? <ul className="grid">{shown.map((w) => <Item key={w.name} w={w} act={act} busy={busy} />)}</ul> : <p className="empty">없어요.</p>}
    </div>
  );
}
