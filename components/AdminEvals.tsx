'use client';
import { useEffect, useState } from 'react';

type Use = { in: number; out: number; cost: number; turns: number; ms: number };
type Side = { imgs?: { desktop: string; mobile: string }; text?: string; usage?: Use; ok?: boolean; missing?: boolean };
type Row = { id: string; repo: string; task: string; out: string; status: string; plain: Side; skill: Side; judge: { winner?: string; plain?: number; skill?: number; same?: number; total?: number; reasons?: string[]; byAge?: Record<string, { plain: number; skill: number; same: number }> }; note?: string; run_url?: string; created_at: string };

const k = (n?: number) => (n ? (n >= 1000 ? Math.round(n / 1000) + 'k' : String(n)) : '-');
const ST: Record<string, string> = { pending: '확인 대기', approved: '딸깍 S', rejected: '버림', failed: '실패' };

function UseLine({ u }: { u?: Use }) {
  if (!u) return null;
  return <span className="mono">입력 {k(u.in)} · 출력 {k(u.out)} · {u.turns}턴 · {Math.round(u.ms / 1000)}초{u.cost ? ` · API로 치면 $${u.cost}` : ''}</span>;
}

export function Ages({ by }: { by: Record<string, { plain: number; skill: number; same: number }> }) {
  const order = ['10대', '20대', '30대', '40대', '50대', '60대 이상'];
  return (
    <div className="ages">
      {order.filter((k) => by[k]).map((k) => { const v = by[k], n = v.plain + v.skill + v.same || 1; return (
        <div key={k}><span>{k}</span><div className="bar"><i className="s" style={{ width: `${(v.skill / n) * 100}%` }} /><i className="e" style={{ width: `${(v.same / n) * 100}%` }} /><i className="p" style={{ width: `${(v.plain / n) * 100}%` }} /></div><small className="mono">{v.skill}:{v.plain}</small></div>
      ); })}
      <p className="lg"><i className="s" />스킬 써서 <i className="e" />같음 <i className="p" />스킬 없이</p>
    </div>
  );
}

export default function AdminEvals() {
  const [d, setD] = useState<{ rows: Row[]; canRun: boolean; actions: string } | null>(null);
  const [repo, setRepo] = useState('');
  const [msg, setMsg] = useState('');
  const load = () => fetch('/api/admin/evals').then((r) => r.json()).then(setD).catch(() => setD({ rows: [], canRun: false, actions: '' }));
  useEffect(() => { load(); }, []);
  const post = async (body: object) => {
    const r = await fetch('/api/admin/evals', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return r.ok;
  };
  if (!d) return null;
  return (
    <div className="evals">
      <div className="evrun">
        <input value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="owner/repo (비우면 다음 차례 스킬)" />
        {d.canRun
          ? <button className="btn" onClick={async () => { setMsg((await post({ action: 'run', repo: repo.trim() })) ? '시작했어요. 20~40분 뒤 여기에 떠요.' : '시작하지 못했어요'); }}>검증 돌리기</button>
          : <a className="btn" href={d.actions} target="_blank" rel="noopener">GitHub에서 돌리기 ↗</a>}
      </div>
      {msg && <p className="note">{msg}</p>}
      {!d.rows.length && <p className="note">아직 검증 기록이 없어요.</p>}
      {d.rows.map((r) => (
        <article key={r.id} className="evr">
          <div className="evh">
            <b>{r.repo}</b>
            <span className={'evs s-' + r.status}>{ST[r.status] || r.status}</span>
            {r.judge?.winner && <span className="evw">{r.judge.total ? `가상 사용자 ${r.judge.total}명: 스킬 ${r.judge.skill} · 없이 ${r.judge.plain} · 같음 ${r.judge.same}` : `심사 점수 없이 ${r.judge.plain ?? '-'} : 스킬 ${r.judge.skill ?? '-'}`}</span>}
            <small>{new Date(r.created_at).toLocaleString('ko-KR')}{r.run_url && <> · <a href={r.run_url} target="_blank" rel="noopener">실행 기록</a></>}</small>
          </div>
          <p className="evt">{r.task}</p>
          <div className="evg">
            {(['plain', 'skill'] as const).map((s) => (
              <div key={s}>
                <h4>{s === 'plain' ? '스킬 없이' : '스킬 써서'}</h4>
                {r[s].imgs ? (
                  <div className="evimg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <a href={r[s].imgs!.desktop} target="_blank" rel="noopener"><img src={r[s].imgs!.desktop} alt="" /></a>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <a href={r[s].imgs!.mobile} target="_blank" rel="noopener"><img src={r[s].imgs!.mobile} alt="" className="m" /></a>
                  </div>
                ) : r[s].text ? <pre className="p evtx">{r[s].text}</pre> : <p className="note">결과 없음</p>}
                <UseLine u={r[s].usage} />
              </div>
            ))}
          </div>
          {r.judge?.byAge && <Ages by={r.judge.byAge} />}
          {!!r.judge?.reasons?.length && <ul className="evrs">{r.judge.reasons.map((x) => <li key={x}>{x}</li>)}</ul>}
          {r.note && <p className="note">{r.note}</p>}
          {r.status === 'pending' && (
            <div className="acts">
              <button className="btn" onClick={async () => { if (await post({ id: r.id, action: 'approve' })) load(); }}>딸깍 S 주기</button>
              <button onClick={async () => { if (await post({ id: r.id, action: 'reject' })) load(); }}>버리기</button>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}
