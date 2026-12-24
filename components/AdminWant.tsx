'use client';
import { useEffect, useState } from 'react';
import type { RunState } from '@/lib/approve';
import type { Group, WantView } from '@/lib/want';

const RUNS = 'https://github.com/seokj2/ttalkkak/actions/workflows/skill-want.yml';
const stars = (n: number) => (n >= 1000 ? (n / 1000).toFixed(1) + 'k' : n);
type Do = (b: object) => void;

function Item({ w, act, busy }: { w: WantView; act: Do; busy: boolean }) {
  const [repo, setRepo] = useState('');
  const pick = (r: string) => act({ act: 'pick', name: w.name, r });
  const choose = !w.r && !w.skip;
  return (
    <li>
      <div className="h"><b>{w.name}</b>{!!w.reels && <span>릴스 {w.reels}개 · {w.people}명</span>}</div>
      <div className="tags"><span>{w.state}</span>{w.reasons.map((r) => <span key={r} className="no">{r}</span>)}</div>
      {w.r && <p><a href={'https://github.com/' + w.r} target="_blank" rel="noopener">{w.r}</a></p>}
      {choose && w.group === 'todo' && w.cands?.map((c) => (
        <div className="h" key={c.r}>
          <a href={'https://github.com/' + c.r} target="_blank" rel="noopener">{c.r}</a>{!!c.st && <span>★ {stars(c.st)}</span>}
          <span className="acts"><button disabled={busy} onClick={() => pick(c.r)}>이거예요</button></span>
        </div>
      ))}
      {choose && (
        <details>
          <summary>깃허브 주소 직접 넣기</summary>
          <form className="acts" onSubmit={(e) => { e.preventDefault(); pick(repo); }}>
            <input aria-label={w.name + ' 깃허브 주소'} placeholder="https://github.com/…" value={repo} onChange={(e) => setRepo(e.target.value)} />
            <button disabled={busy || !repo.trim()}>넣기</button>
          </form>
        </details>
      )}
      {w.group !== 'live' && (
        <div className="acts">
          {w.row === 'pending' && w.group === 'todo' && w.r && <a className="btn" href={'/admin?tab=skill&r=' + encodeURIComponent(w.r)}>직접 보고 공개</a>}
          {(w.skip || (w.group === 'todo' && w.row !== 'pending')) && <button disabled={busy} onClick={() => act({ act: 'retry', name: w.name })}>{w.skip ? '되돌리기' : '다시 찾기'}</button>}
          {!w.skip && <button disabled={busy} onClick={() => act({ act: 'skip', name: w.name })}>빼기</button>}
        </div>
      )}
    </li>
  );
}

const RUN = '/api/admin/want/run';
const rest = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 검사 승인 버튼. 승인을 기다리는 것이 없으면 새로 시작해서 준비되는 대로 승인 */
function Approve({ done }: { done: () => void }) {
  const [s, set] = useState<RunState | null>(null);
  const [going, setGoing] = useState(false);
  const [msg, setMsg] = useState('');
  const get = (): Promise<RunState | null> => fetch(RUN).then((r) => r.json()).catch(() => null);
  useEffect(() => { get().then((x) => set(x || { ready: false, state: 'none' })); }, []);
  // 검사하는 동안 가끔 확인하고, 끝나면 목록을 다시 부름
  useEffect(() => {
    if (going || s?.state !== 'busy') return;
    const t = setInterval(async () => {
      const x = await get();
      if (!x || x.error || x.state === 'busy') return;
      if (x.state === 'none') { setMsg(x.last === 'success' ? '검사가 끝났어요' : '검사가 실패했어요'); done(); }
      set(x);
    }, 20e3);
    return () => clearInterval(t);
  }, [s, going]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = async () => {
    setGoing(true); setMsg('');
    let x: RunState | null = null, seen = false;
    for (let i = 0; i < 40; i++) {
      x = await fetch(RUN, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ start: i === 0 }) }).then((r) => r.json()).catch(() => null);
      if (!x || x.error || x.approved) break;
      if (i && x.state === 'busy') seen = true;
      if (i && x.state === 'none' && (seen || i > 8)) break; // 시작했는데 승인할 것 없이 끝남
      await rest(4e3);
    }
    if (!x?.approved) setMsg(x?.error || (!x ? '실패했어요' : x.state === 'none' ? '검사할 것이 없어요' : '준비가 오래 걸려요. 조금 뒤에 다시 눌러주세요'));
    if (x) set({ ...x, ready: true });
    setGoing(false);
  };
  if (!s) return null;
  if (!s.ready) return <a href={RUNS} target="_blank" rel="noopener">깃허브 열기 ↗</a>;
  const busy = !going && s.state === 'busy';
  return <><button disabled={going || busy} onClick={go}>{going ? '승인하는 중' : busy ? '검사 중' : '검사 승인'}</button>{(msg || s.error) && <span className="sub">{msg || s.error}</span>}</>;
}

export default function AdminWant() {
  const [rows, setRows] = useState<WantView[] | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => fetch('/api/admin/want').then((r) => r.json()).then((j) => setRows(j.rows || [])).catch(() => { setRows([]); setMsg('불러오지 못했어요'); });
  useEffect(() => { load(); }, []);
  const act: Do = async (b) => {
    setBusy(true); setMsg('');
    const j = await fetch('/api/admin/want', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json()).catch(() => null);
    setMsg(!j?.ok ? j?.error || '실패했어요' : j.live ? `새로 공개 ${j.live.length}개` : j.error || '');
    await load();
    setBusy(false);
  };
  const of = (g: Group) => (rows || []).filter((w) => w.group === g);
  const list = (l: WantView[]) => <ul className="grid">{l.map((w) => <Item key={w.name} w={w} act={act} busy={busy} />)}</ul>;
  const approve = of('approve'), todo = of('todo');
  return (
    <div className="adms">
      <div className="top"><button disabled={busy} onClick={() => act({ act: 'run' })}>{busy ? '확인하는 중' : '새로 확인'}</button>{msg && <span className="sub">{msg}</span>}</div>
      {rows === null ? <p className="empty">불러오는 중</p> : (
        <>
          {!approve.length && !todo.length && <p className="empty">할 일이 없어요.</p>}
          {!!approve.length && <section className="wg"><div className="wh"><h3>검사 승인하기<b>{approve.length}</b></h3><Approve done={load} /></div>{list(approve)}</section>}
          {!!todo.length && <section className="wg"><h3>확인하기<b>{todo.length}</b></h3>{list(todo)}</section>}
          {([['wait', '진행 중'], ['live', '공개됨'], ['etc', '스킬이 아니거나 뺀 것']] as [Group, string][]).map(([g, n]) => { const l = of(g); return l.length ? <details className="wg" key={g}><summary>{n}<b>{l.length}</b></summary>{list(l)}</details> : null; })}
        </>
      )}
    </div>
  );
}
