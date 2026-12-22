'use client';
import { useEffect, useState } from 'react';
import { PICKS } from '@/lib/picks';
import { SKILL_CATS } from '@/lib/seed';

type Row = {
  id: string; r: string; ko: string; about?: string; use?: string[]; need?: string; cat: string; kw: string; st: number;
  sk: [string, string][]; status: 'live' | 'pending' | 'rejected'; source?: string;
  checks?: { license?: string | null; pushedDays?: number; beginner?: number; risky?: boolean; skillMd?: number; ok?: boolean; scan?: { rec?: string; score?: number; error?: string; failed?: string[]; top?: [string, number][]; skills?: number; total?: number } };
};

const CATS = SKILL_CATS.filter((c) => c !== '전체');
const SKIP = /trad(e|er|ing)|주식|매매|captcha|bypass|crack|red ?team|offensive|exploit|bug ?hunt|ctf|scrap|공격|해킹|사주|명반|자미두수|연애/i;

// 자동 검사를 통과한 대기 스킬을 골라서 한 번에 공개
function Bulk({ rows, reload }: { rows: Row[]; reload: () => void }) {
  const [sel, setSel] = useState<Set<string>>(() => new Set(rows.filter((r) => !SKIP.test(r.r + ' ' + r.ko + ' ' + (r.about || ''))).map((r) => r.r)));
  const [busy, setBusy] = useState('');
  const go = async () => {
    const list = rows.filter((r) => sel.has(r.r));
    for (const [i, r] of list.entries()) {
      setBusy(`${i + 1}/${list.length} 공개 중`);
      await fetch('/api/admin/skills', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ row: r, status: 'live' }) });
    }
    setBusy('');
    reload();
  };
  return (
    <details className="bulk">
      <summary>자동 검사 통과 {rows.length}개 골라서 한 번에 공개</summary>
      <ul>
        {rows.map((r) => (
          <li key={r.r}><label><input type="checkbox" checked={sel.has(r.r)} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(r.r); else n.delete(r.r); setSel(n); }} /> <b>{r.r}</b> <span>{r.ko}</span></label></li>
        ))}
      </ul>
      <button className="btn" disabled={!!busy || !sel.size} onClick={go}>{busy || `선택한 ${sel.size}개 공개`}</button>
    </details>
  );
}

function Editor({ row, onDone }: { row: Row; onDone: () => void }) {
  const [v, setV] = useState(row);
  const [busy, setBusy] = useState(false);
  const save = async (status: Row['status']) => {
    setBusy(true);
    await fetch('/api/admin/skills', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ row: v, status }) });
    setBusy(false);
    onDone();
  };
  const use = [...(v.use || []), '', '', ''].slice(0, 3);
  return (
    <div className="ske">
      <label>한 줄 설명<input value={v.ko} maxLength={60} onChange={(e) => setV({ ...v, ko: e.target.value })} /></label>
      <label>소개<textarea rows={3} value={v.about || ''} maxLength={400} onChange={(e) => setV({ ...v, about: e.target.value })} /></label>
      <div className="ske3">
        {use.map((u, i) => (
          <label key={i}>쓰임새 {i + 1}<input value={u} maxLength={30} onChange={(e) => { const n = [...use]; n[i] = e.target.value; setV({ ...v, use: n }); }} /></label>
        ))}
      </div>
      <div className="ske2">
        <label>분류<select value={v.cat} onChange={(e) => setV({ ...v, cat: e.target.value })}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>필요한 것<input value={v.need || ''} maxLength={120} onChange={(e) => setV({ ...v, need: e.target.value })} /></label>
      </div>
      <label>검색 키워드<input value={v.kw} maxLength={200} onChange={(e) => setV({ ...v, kw: e.target.value })} /></label>
      <div className="acts">
        <button className="btn" disabled={busy} onClick={() => save('live')}>저장하고 공개</button>
        <button disabled={busy} onClick={onDone}>취소</button>
      </div>
    </div>
  );
}

function Card({ row, reload, open }: { row: Row; reload: () => void; open?: boolean }) {
  const [edit, setEdit] = useState(!!open);
  const set = async (status: Row['status']) => {
    await fetch('/api/admin/skills', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ row, status }) });
    reload();
  };
  const c = row.checks || {};
  return (
    <li>
      <div className="skh">
        <a href={'https://github.com/' + row.r} target="_blank" rel="noopener" className="mono">{row.r}</a>
        <span className="sub">별 {row.st.toLocaleString()}</span>
      </div>
      {edit ? <Editor row={row} onDone={() => { setEdit(false); reload(); }} /> : (
        <>
          <p className="ko">{row.ko || '-'}</p>
          {row.about && <p className="ab">{row.about}</p>}
          {row.source === 'github' && (
            <div className="chips">
              <span className={c.license ? '' : 'no'}>라이선스 {c.license || '없음'}</span>
              <span className={(c.pushedDays ?? 999) <= 180 ? '' : 'no'}>{c.pushedDays ? `${c.pushedDays}일 전 수정` : '오늘 수정'}</span>
              <span className={(c.beginner ?? 0) >= 0.5 ? '' : 'no'}>초보자 {Math.round((c.beginner ?? 0) * 10) / 10}</span>
              {c.risky && <span className="no">위험한 명령 있음</span>}
              {c.scan && (c.scan.error || c.scan.failed?.length
                ? <span className="no">보안 검사 덜 됨</span>
                : <span className={c.scan.rec === 'DO_NOT_INSTALL' ? 'no' : ''} title={(c.scan.top || []).map(([k, n]) => `${k} ${n}`).join(', ')}>보안 위험 {c.scan.score}점 ({c.scan.skills}/{c.scan.total}개 검사)</span>)}
            </div>
          )}
          <div className="acts">
            {row.status !== 'live' && <button className="btn" onClick={() => set('live')}>공개</button>}
            <button onClick={() => setEdit(true)}>고치기</button>
            {row.status === 'live' ? <button onClick={() => set('rejected')}>내리기</button> : <button onClick={() => set('rejected')}>빼기</button>}
          </div>
        </>
      )}
    </li>
  );
}

export default function AdminSkills({ focus }: { focus?: string }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [one, setOne] = useState<Row | null>(null);
  const [run, setRun] = useState('');
  const load = () => {
    fetch('/api/admin/skills').then((r) => r.json()).then((j) => setRows(j.rows || [])).catch(() => setRows([]));
    if (focus) fetch('/api/admin/skills?r=' + encodeURIComponent(focus)).then((r) => r.json()).then((j) => setOne(j.row || null));
  };
  useEffect(load, [focus]); // eslint-disable-line react-hooks/exhaustive-deps
  // 남은 게 없거나 깃허브 한도에 걸릴 때까지 계속 돌림
  const collect = async () => {
    let total = 0;
    for (;;) {
      setRun(`수집 중 ${total}개 처리`);
      const j = await fetch('/api/cron/skills').then((r) => r.json()).catch(() => null);
      if (!j?.ok) { setRun(`${total}개 처리, 중간에 실패`); break; }
      const n = j.done?.length || 0;
      total += n;
      if (!j.found || !n) { setRun(j.found ? `${total}개 처리, 깃허브 한도에 걸림. 1시간 뒤 다시` : `${total}개 처리, 새 저장소 없음`); break; }
    }
    load();
  };
  const picks = async () => {
    const have = new Set((rows || []).map((r) => r.r.toLowerCase()));
    const todo = PICKS.filter((n) => !have.has(n.toLowerCase()));
    let n = 0;
    for (let i = 0; i < todo.length; i += 4) {
      setRun(`추천 스킬 등록 중 ${n}/${todo.length}`);
      const batch = [];
      for (const name of todo.slice(i, i + 4)) {
        // 깃허브 정보는 이 기기에서 먼저 받아서 서버 한도를 아낌
        const m = await fetch('https://api.github.com/repos/' + name).catch(() => null);
        if (!m?.ok) { batch.push({ name }); continue; }
        const meta = await m.json();
        const t = await fetch(`https://api.github.com/repos/${meta.full_name}/git/trees/${meta.default_branch}?recursive=1`).catch(() => null);
        const paths = t?.ok ? ((await t.json()).tree || []).filter((x: { type: string }) => x.type === 'blob').map((x: { path: string }) => x.path) : undefined;
        batch.push({ name: meta.full_name, meta, paths });
      }
      const j = await fetch('/api/admin/skills/collect', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ repos: batch }) }).then((r) => r.json()).catch(() => null);
      n += (j?.done || []).length;
      if (j?.left?.length) { setRun(`깃허브 한도에 걸림. ${todo.length - n}개 남음, 1시간 뒤 다시`); load(); return; }
    }
    setRun(todo.length ? `추천 스킬 ${n}개 처리` : '추천 스킬 모두 등록됨');
    load();
  };
  const pending = (rows || []).filter((r) => r.status === 'pending');
  const auto = (rows || []).filter((r) => r.status === 'live' && r.source === 'github');
  const edited = (rows || []).filter((r) => r.status === 'live' && r.source !== 'github');
  return (
    <>
      <div className="skbar"><button onClick={collect} disabled={run.startsWith('수집 중')}>지금 수집</button><button onClick={picks} disabled={!rows || (!!run && run.includes('중 '))}>추천 스킬 등록</button>{run && <span className="sub">{run}</span>}</div>
      {one && <><h3 className="skt">고치는 중</h3><ul className="sklist2"><Card key={one.r} row={one} reload={() => { setOne(null); load(); }} open /></ul></>}
      {rows === null ? <p className="empty">불러오는 중</p> : (
        <>
          <h3 className="skt">확인 필요 {pending.length}</h3>
          {pending.some((r) => r.checks?.ok) && <Bulk rows={pending.filter((r) => r.checks?.ok)} reload={load} />}
          {pending.length ? <ul className="sklist2">{pending.map((r) => <Card key={r.r} row={r} reload={load} />)}</ul> : <p className="empty">없어요.</p>}
          <h3 className="skt">자동 공개됨 {auto.length}</h3>
          {auto.length ? <ul className="sklist2">{auto.map((r) => <Card key={r.r} row={r} reload={load} />)}</ul> : <p className="empty">없어요.</p>}
          {edited.length > 0 && <><h3 className="skt">직접 고친 스킬 {edited.length}</h3><ul className="sklist2">{edited.map((r) => <Card key={r.r} row={r} reload={load} />)}</ul></>}
        </>
      )}
    </>
  );
}
