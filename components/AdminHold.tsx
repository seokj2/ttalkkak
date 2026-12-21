'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';

type Row = { id: string; title: string; prompt: string; reason: string; hold_note: string | null; created_at: string; profiles: { handle: string } | null };

export default function AdminHold() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const load = () => fetch('/api/admin/hold').then((r) => r.json()).then((j) => setRows(j.rows || [])).catch(() => setRows([]));
  useEffect(() => { load(); }, []);
  const act = async (id: string, action: 'ok' | 'delete') => {
    if (action === 'delete' && !confirm('이 ㄸㄲ을 삭제할까요? 되돌릴 수 없어요.')) return;
    await fetch('/api/admin/hold', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, action }) });
    load();
  };
  if (!rows) return null;
  if (!rows.length) return <p className="note">검토할 ㄸㄲ이 없어요.</p>;
  return (
    <div>
      {rows.map((r) => (
        <div key={r.id} className="holdr">
          <div className="holdh"><Link href={'/r/' + r.id}><b>{r.title}</b></Link><span className="vftag">{r.reason}</span></div>
          <div className="note" style={{ margin: '2px 0 6px' }}>{r.profiles?.handle || '?'} · {new Date(r.created_at).toLocaleString('ko-KR')}{r.hold_note ? ' · ' + r.hold_note : ''}</div>
          <pre className="p" style={{ maxHeight: 160, overflow: 'auto' }}>{r.prompt}</pre>
          <div className="acts" style={{ marginTop: 6 }}>
            <button type="button" className="btn" onClick={() => act(r.id, 'ok')}>공개</button>
            <button type="button" onClick={() => act(r.id, 'delete')}>삭제</button>
          </div>
        </div>
      ))}
    </div>
  );
}
