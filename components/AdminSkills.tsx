'use client';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { PICKS } from '@/lib/picks';
import { SKILL_CATS } from '@/lib/seed';
import type { AiCheck } from '@/lib/skillmeta';
import type { Ext } from '@/lib/audits';

type Row = {
  id: string; r: string; ko: string; about?: string; use?: string[]; need?: string; cat: string; kw: string; st: number;
  sk: [string, string][]; status: 'live' | 'pending' | 'rejected'; source?: string;
  checks?: { license?: string | null; pushedDays?: number; beginner?: number; risky?: boolean; skillMd?: number; ok?: boolean; ai?: AiCheck; ext?: Ext };
};
type Live = { r: string; ext?: Ext; ai?: AiCheck };
type Item = { row: Row; ai?: AiCheck; ext?: Ext; why: string[] };
type Tab = 'ready' | 'look' | 'again' | 'live';

const CATS = SKILL_CATS.filter((c) => c !== '전체');
const PER = 24;
const TOPIC = /trad(e|er|ing)|주식|매매|captcha|bypass|crack|red ?team|offensive|exploit|bug ?hunt|ctf|scrap|공격|해킹|사주|명반|자미두수|연애/i;
const VERDICT: Record<string, string> = { ok: '문제없음', caution: '주의', danger: '위험', unknown: '확인 못 함' };
const short = (n: string) => n.replace('Gen Agent Trust Hub', 'Gen');
const failers = (e?: Ext) => Object.entries(e?.by || {}).filter(([, x]) => x.fail > 0).map(([n]) => short(n));
// 두 업체 이상이 실패로 봤거나, 악성 주소·파일 목록을 가진 Gen·Socket 이 심각하다고 하면 다시 확인
const failed = (e?: Ext) => failers(e).length >= 2 || (e?.flags || []).some((f) => f.status === 'fail' && /^(Gen|Socket)/.test(f.by) && f.risk === 'CRITICAL');

// 바로 공개하지 못하는 이유. 하나도 없어야 '공개 가능'
const WHY = ['위험', '주의', '외부 업체 실패', '위험한 명령', '확인 못 함', '검사 전', '민감한 주제', '라이선스 없음', '오래됨'];
function reasons(r: Row): string[] {
  const c = r.checks || {}, v = c.ai?.verdict as string | undefined, out: string[] = [];
  if (v === 'danger') out.push('위험');
  if (v === 'caution') out.push('주의');
  if (failed(c.ext)) out.push('외부 업체 실패');
  if (c.risky) out.push('위험한 명령');
  if (v === 'unknown') out.push('확인 못 함');
  if (!v || !c.ext) out.push('검사 전');
  if (TOPIC.test(r.r + ' ' + r.ko + ' ' + (r.about || ''))) out.push('민감한 주제');
  if (!c.license || c.license === 'NOASSERTION') out.push('라이선스 없음');
  if ((c.pushedDays ?? 0) > 180) out.push('오래됨');
  return out;
}
const post = (url: string, body: unknown, method = 'POST') => fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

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

// Gen·Socket·Snyk 은 늘 보이고, 일부 스킬만 검사하는 나머지 업체는 실패일 때만
function Vendors({ ext }: { ext: Ext }) {
  const by = Object.fromEntries(Object.entries(ext.by).map(([n, x]) => [short(n), x]));
  const names = ['Gen', 'Socket', 'Snyk', ...Object.keys(by).filter((n) => !['Gen', 'Socket', 'Snyk'].includes(n) && by[n].fail).sort()];
  return (
    <dl className="vd">
      {names.map((n) => {
        const x = by[n], all = x ? x.pass + x.warn + x.fail : 0;
        const k = !x ? 'none' : x.fail ? 'fail' : x.warn ? 'warn' : 'pass';
        return <div key={n} className={k} title={x ? `스킬 ${all}개 중 통과 ${x.pass} · 주의 ${x.warn} · 실패 ${x.fail}` : undefined}><dt>{n}</dt><dd>{!x ? '결과 없음' : x.fail ? '실패' : x.warn ? '주의' : '통과'}</dd>{x && <small>{k === 'pass' ? (all > 1 ? `스킬 ${all}개 모두` : '스킬 1개') : all > 1 ? `스킬 ${all}개 중 ${x.fail || x.warn}개` : '스킬 1개'}</small>}</div>;
      })}
    </dl>
  );
}

function Card({ it, tab, sel, onSel, reload }: { it: Item; tab: Tab; sel: boolean; onSel: (on: boolean) => void; reload: () => void }) {
  const { row, ai, ext, why } = it;
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = async (status: Row['status']) => {
    setBusy(true);
    // 다시 확인할 것에는 이름만 있어서 전체 내용을 먼저 받음
    const full = row.id ? row : (await fetch('/api/admin/skills?r=' + encodeURIComponent(row.r)).then((r) => r.json()).catch(() => null))?.row;
    if (full) await post('/api/admin/skills', { row: full, status });
    setBusy(false);
    reload();
  };
  const ack = async () => { setBusy(true); await post('/api/admin/skills/audit', { r: row.r }, 'PATCH'); setBusy(false); reload(); };
  const ko = (ext?.ko || []).filter((f) => !f.text.startsWith('업체가 자세한 이유를 적지')), notes = (ai?.findings?.length || 0) + ko.length;
  if (edit) return <li className="wide"><Editor row={row} onDone={() => { setEdit(false); reload(); }} /></li>;
  return (
    <li className={sel ? 'on' : ''}>
      <div className="h">
        {tab === 'ready' && <input type="checkbox" aria-label={row.r + ' 선택'} checked={sel} onChange={(e) => onSel(e.target.checked)} />}
        <a href={'https://github.com/' + row.r} target="_blank" rel="noopener" title={row.r}>{row.r}</a>
        {!!row.st && <span>★ {row.st >= 1000 ? (row.st / 1000).toFixed(1) + 'k' : row.st}</span>}
      </div>
      {row.ko && <p>{row.ko}</p>}
      <div className="tags">
        {row.cat && <span>{row.cat}</span>}
        {ai && <span className={ai.verdict === 'ok' ? '' : 'no'}>Claude {VERDICT[ai.verdict] || ai.verdict}</span>}
        {why.filter((w) => !['주의', '위험', '확인 못 함', '외부 업체 실패'].includes(w)).map((w) => <span key={w} className="no">{w}</span>)}
      </div>
      {ext && <Vendors ext={ext} />}
      {!!notes && (
        <details>
          <summary>이유 {notes}개</summary>
          <ul className="whyl">
            {(ai?.findings || []).map((f, i) => <li key={'a' + i}><b className="warn">Claude</b>{f.ko}</li>)}
            {ko.map((f, i) => <li key={'e' + i}><b className={f.status}>{short(f.by)}</b>{f.text} <a href={f.url} target="_blank" rel="noopener">{f.skill}</a></li>)}
          </ul>
        </details>
      )}
      <div className="acts">
        {row.status === 'pending' && <button className="pri" disabled={busy} onClick={() => set('live')}>공개</button>}
        {tab === 'again' && <button disabled={busy} onClick={ack}>괜찮음</button>}
        {!!row.id && <button disabled={busy} onClick={() => setEdit(true)}>고치기</button>}
        <button disabled={busy} onClick={() => set('rejected')}>{row.status === 'live' ? '내리기' : '빼기'}</button>
      </div>
    </li>
  );
}

export default function AdminSkills({ focus }: { focus?: string }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [live, setLive] = useState<Live[]>([]);
  const [one, setOne] = useState<Row | null>(null);
  const [run, setRun] = useState('');
  const [tab, setTab] = useState<Tab>('ready');
  const [cat, setCat] = useState('');
  const [why, setWhy] = useState('');
  const [text, setText] = useState('');
  const [page, setPage] = useState(0);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const q = useDeferredValue(text.trim().toLowerCase());
  const load = () => {
    fetch('/api/admin/skills/audit').then((r) => r.json()).then((j) => setLive(j.rows || [])).catch(() => {});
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
  const reasonsKo = async () => {
    let n = 0;
    const skip: string[] = [];
    for (;;) {
      setRun(`이유 정리하는 중 ${n}개`);
      const j = await post('/api/admin/skills/audit', { explain: true, skip }).then((r) => r.json()).catch(() => null);
      if (!j?.ok) { setRun(`이유 ${n}개 정리, 중간에 실패`); break; }
      n += j.n;
      skip.push(...j.bad);
      if (!j.left || (!j.n && !j.bad.length)) { setRun(`이유 ${n}개 정리`); break; }
      if (!j.n && skip.length > 20) { setRun(`이유 ${n}개 정리, 멈춤: ${j.errors[0] || ''}`); break; }
    }
    load();
  };
  const audits = async () => {
    let n = 0;
    for (;;) {
      setRun(`외부 검사 받는 중 ${n}개`);
      const j = await fetch('/api/admin/skills/audit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then((r) => r.json()).catch(() => null);
      if (!j?.ok) { setRun(`외부 검사 ${n}개, 실패: ${j?.error || '연결'}`); break; }
      n += j.n;
      if (!j.left) { await reasonsKo(); return; }
      if (j.limited) { setRun(`외부 검사 ${n}개, 한도 대기 중`); await new Promise((r) => setTimeout(r, 61_000)); continue; }
      if (!j.n) { setRun(`외부 검사 ${n}개, 못 받은 것 ${j.left}개 (${j.errors?.[0] || ''})`); break; }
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
  const lists = useMemo(() => {
    const all = rows || [], by = new Map(live.map((x) => [x.r.toLowerCase(), x]));
    const wait = all.filter((r) => r.status === 'pending').map((row) => ({ row, ai: row.checks?.ai, ext: row.checks?.ext, why: reasons(row) }));
    const mine = new Map(all.map((r) => [r.r.toLowerCase(), r]));
    const stars = (a: Item, b: Item) => b.row.st - a.row.st;
    const pub = all.filter((r) => r.status === 'live').map((row) => { const m = by.get(row.r.toLowerCase()); return { row, ai: m?.ai, ext: m?.ext, why: [] }; });
    const again = live.filter((x) => failed(x.ext) && !x.ext?.ack && mine.get(x.r.toLowerCase())?.status !== 'rejected')
      .map((x) => ({ row: mine.get(x.r.toLowerCase()) || ({ id: '', r: x.r, ko: '', cat: '', kw: '', st: 0, sk: [], status: 'live' } as Row), ai: x.ai, ext: x.ext, why: [] }));
    return { ready: wait.filter((x) => !x.why.length).sort(stars), look: wait.filter((x) => x.why.length).sort(stars), again: again.sort(stars), live: pub.sort(stars) } as Record<Tab, Item[]>;
  }, [rows, live]);
  const base = lists[tab].filter((x) => !q || (x.row.r + ' ' + x.row.ko + ' ' + x.row.kw).toLowerCase().includes(q));
  const inWhy = tab === 'look' && why ? base.filter((x) => x.why.includes(why)) : base;
  const shown = cat ? inWhy.filter((x) => x.row.cat === cat) : inWhy;
  const pages = Math.max(1, Math.ceil(shown.length / PER)), at = Math.min(page, pages - 1);
  const view = shown.slice(at * PER, (at + 1) * PER);
  const go = (n: number) => { setPage(n); document.getElementById('adms')?.scrollIntoView({ block: 'start' }); };
  const pick = (t: Tab) => { setTab(t); setPage(0); setWhy(''); setCat(''); };
  const picked = shown.filter((x) => sel.has(x.row.r));
  const publish = async () => {
    for (const [i, x] of picked.entries()) {
      setRun(`공개하는 중 ${i + 1}/${picked.length}`);
      await post('/api/admin/skills', { row: x.row, status: 'live' });
    }
    setRun(`${picked.length}개 공개`);
    setSel(new Set());
    load();
  };
  const busy = /중 /.test(run);
  const near = Array.from({ length: pages }, (_, i) => i).filter((i) => i === 0 || i === pages - 1 || Math.abs(i - at) <= 2);
  return (
    <div className="adms" id="adms">
      {one && <ul className="grid"><li className="wide"><Editor row={one} onDone={() => { setOne(null); load(); }} /></li></ul>}
      <div className="top">
        <div className="seg" role="tablist">
          {([['ready', '공개 가능'], ['look', '확인 필요'], ['again', '공개 중 재확인'], ['live', '공개됨']] as [Tab, string][]).map(([k, n]) => (
            <button key={k} role="tab" aria-selected={tab === k} aria-pressed={tab === k} onClick={() => pick(k)}>{n} <b>{rows ? lists[k].length : ''}</b></button>
          ))}
        </div>
        <details className="run">
          <summary>가져오기</summary>
          <div><button onClick={collect} disabled={busy}>새 스킬 수집</button><button onClick={audits} disabled={busy}>외부 검사 받기</button><button onClick={picks} disabled={!rows || busy}>추천 스킬 등록</button></div>
        </details>
      </div>
      <div className="bar">
        <input type="search" placeholder="이름·설명 검색" value={text} onChange={(e) => { setText(e.target.value); setPage(0); }} />
        <select aria-label="분류" value={cat} onChange={(e) => { setCat(e.target.value); setPage(0); }}>
          <option value="">전체 분류 {inWhy.length}</option>
          {CATS.map((c) => [c, inWhy.filter((x) => x.row.cat === c).length] as const).filter(([, n]) => n).map(([c, n]) => <option key={c} value={c}>{c} {n}</option>)}
        </select>
        {tab === 'look' && (
          <select aria-label="이유" value={why} onChange={(e) => { setWhy(e.target.value); setPage(0); }}>
            <option value="">전체 이유 {base.length}</option>
            {WHY.map((w) => [w, base.filter((x) => x.why.includes(w)).length] as const).filter(([, n]) => n).map(([w, n]) => <option key={w} value={w}>{w} {n}</option>)}
          </select>
        )}
        {tab === 'ready' && !!view.length && (
          <>
            <label><input type="checkbox" checked={view.every((x) => sel.has(x.row.r))} onChange={(e) => { const n = new Set(sel); for (const x of view) if (e.target.checked) n.add(x.row.r); else n.delete(x.row.r); setSel(n); }} /> 이 페이지 전체</label>
            <button className="pri" disabled={!picked.length || busy} onClick={publish}>선택한 {picked.length}개 공개</button>
          </>
        )}
        {run && <span className="sub">{run}</span>}
      </div>
      {rows === null ? <p className="empty">불러오는 중</p> : view.length ? (
        <ul className="grid">{view.map((x) => <Card key={tab + x.row.r} it={x} tab={tab} sel={tab === 'ready' && sel.has(x.row.r)} onSel={(on) => { const n = new Set(sel); if (on) n.add(x.row.r); else n.delete(x.row.r); setSel(n); }} reload={load} />)}</ul>
      ) : <p className="empty">없어요.</p>}
      {pages > 1 && (
        <nav className="pg" aria-label="페이지">
          <button disabled={!at} onClick={() => go(at - 1)} aria-label="이전 페이지">‹</button>
          {near.map((i, k) => <span key={i}>{k > 0 && i - near[k - 1] > 1 && <i>…</i>}<button aria-current={i === at ? 'page' : undefined} onClick={() => go(i)}>{i + 1}</button></span>)}
          <button disabled={at === pages - 1} onClick={() => go(at + 1)} aria-label="다음 페이지">›</button>
        </nav>
      )}
    </div>
  );
}
