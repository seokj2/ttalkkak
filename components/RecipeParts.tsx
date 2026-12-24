'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { browserClient } from '@/lib/supabase';
import { claudeUrl, fitsClaude, fitsUrl, gptUrl, type Media, type Recipe } from '@/lib/seed';
import { track, useMe } from '@/lib/useMe';
import { Avatar } from './Avatar';
import { RUNS, runUrl } from '@/lib/run';

// 클립보드 권한이 막힌 브라우저(앱 안 브라우저 등)에서도 되게 예전 방식으로 한 번 더
const copyText = async (t: string) => {
  try { await navigator.clipboard.writeText(t); return; } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
  } catch {}
};

export function AiButtons({ p, gptP = p, claudeP = p, wait, ai, rid, higgsRef, media }: { p: string; gptP?: string; claudeP?: string; wait?: boolean; ai: string[]; rid: string; higgsRef?: string; media?: boolean }) {
  const [msg, setMsg] = useState('');
  const open = () => track(rid, 'open');
  const say = (t: string) => { setMsg(t); setTimeout(() => setMsg(''), 2500); };
  return (
    <>
      <div className="acts" aria-busy={wait || undefined} style={wait ? { opacity: .45, pointerEvents: 'none' } : undefined}>
        {ai.includes('gpt') && <a className="btn" href={gptUrl(gptP)} target="_blank" rel="noopener" onClick={() => { open(); copyText(p); if (!fitsUrl(gptP)) say('프롬프트가 길어서 복사했어요. ChatGPT 입력창에 붙여넣으세요'); }}>ChatGPT에서 열기</a>}
        {ai.includes('claude') && (
          <a className="btn" href={claudeUrl(claudeP)} target="_blank" rel="noopener" onClick={() => { open(); copyText(p); if (!fitsClaude(claudeP)) say('프롬프트가 길어서 복사했어요. Claude 입력창에 붙여넣으세요'); }}>Claude에서 열기</a>
        )}
        {ai.includes('gemini') && (
          <a className="btn" href="https://gemini.google.com/app" target="_blank" rel="noopener" onClick={() => { open(); copyText(p); say('복사했어요. Gemini에 붙여넣으세요'); }}>복사하고 Gemini 열기</a>
        )}
        {ai.includes('higgsfield') && (
          <a className="btn" href={higgsRef || 'https://higgsfield.ai'} target="_blank" rel="noopener sponsored" onClick={() => { open(); copyText(p); say('복사했어요. Higgsfield에 붙여넣으세요'); }}>
            복사하고 Higgsfield 열기{higgsRef && <span className="badge-ref">추천 링크 포함</span>}
          </a>
        )}
        <button type="button" className={ai.some((a) => a !== 'code') ? undefined : 'btn'} onClick={() => { open(); copyText(p); say(ai.includes('code') ? '복사했어요. Claude 앱 Code 탭에 붙여넣으세요' : '복사했어요'); }}>{ai.includes('code') ? '프롬프트 복사' : '복사'}</button>
      </div>
      {(ai.includes('gpt') || ai.includes('claude') || ai.includes('code')) && (() => {
        const list = RUNS.filter((r) => (ai.includes('code') ? r.group === 'code' : r.group !== 'code') && !(ai.includes('code') && r.id === 'claude-code'));
        const link = (r: (typeof RUNS)[number]) => {
          const u = runUrl(r, p);
          return <a key={r.id} href={u.href} target="_blank" rel="noopener" onClick={() => { open(); if (!u.filled) { copyText(p); say(`복사했어요. ${r.name}에 붙여넣으세요`); } }}>{r.name}</a>;
        };
        const IMG = ['gemini', 'grok', 'copilot']; // 사진·영상은 이미지를 다루는 곳만
        const kr = media ? [] : list.filter((r) => r.group === 'kr');
        const etc = list.filter((r) => r.group !== 'kr' && (!media || IMG.includes(r.id)));
        return (
          <div className="runs">
            {!!kr.length && <div className="krrun"><span>국내 AI</span>{kr.map(link)}</div>}
            {!!etc.length && <div className="krrun"><span>{kr.length ? '해외 AI' : '다른 AI'}</span>{etc.map(link)}</div>}
          </div>
        );
      })()}
      {msg && <p className="note ok">{msg}</p>}
    </>
  );
}

export function Carousel({ medias, firstIsOriginal, tries }: { medias: Media[]; firstIsOriginal: boolean; tries: { m: Media; by: string; name: string }[] }) {
  const slides = [
    ...medias.map((m, i) => ({ m, cap: firstIsOriginal && medias.length > 1 ? (i === 0 ? '원본' : '결과') : '', by: '', name: '' })),
    ...tries.map((t) => ({ m: t.m, cap: '', by: t.by, name: t.name })),
  ];
  const tr = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  if (!slides.length) return null;
  const go = (k: number) => { const el = tr.current; if (!el) return; const n = Math.max(0, Math.min(slides.length - 1, k)); el.scrollTo({ left: n * el.clientWidth, behavior: 'smooth' }); };
  return (
    <div>
      <div className="car">
        <div className="track" ref={tr} tabIndex={0} onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          onKeyDown={(e) => { if (e.key === 'ArrowRight') go(i + 1); if (e.key === 'ArrowLeft') go(i - 1); }}>
          {slides.map((s, k) => (
            <div className="slide" key={k}>
              {s.m.video ? <video src={s.m.src} poster={s.m.poster} controls playsInline preload="metadata" />
                // eslint-disable-next-line @next/next/no-img-element
                : <img src={s.m.src} alt="" loading="lazy" />}
              {s.cap && <span className="cap">{s.cap}</span>}
              {s.by && <Link className="cap" href={'/u/' + s.by} style={{ pointerEvents: 'auto' }}>{s.name} 님 결과</Link>}
            </div>
          ))}
        </div>
        {slides.length > 1 && <>
          <button className="nav prev" aria-label="이전" onClick={() => go(i - 1)}>‹</button>
          <button className="nav next" aria-label="다음" onClick={() => go(i + 1)}>›</button>
          <span className="cnt">{i + 1}/{slides.length}</span>
        </>}
      </div>
      {slides.length > 1 && <div className="dots">{slides.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}</div>}
    </div>
  );
}

export function FillSteps({ x }: { x: Recipe }) {
  const [v, setV] = useState<Record<string, string>>({});
  const texts = useMemo(() => (x.steps || []).map((st) =>
    (x.base || '') + st[1].replace(/\{(\w+)\}/g, (_, k) => (v[k]?.trim() || (x.fill || []).find((f) => f[0] === k)?.[2] || ''))), [v, x]);
  return (
    <>
      <h3>빈칸만 내 상황에 맞게 바꾸세요</h3>
      <div className="fill">
        {(x.fill || []).map((f) => (
          <span key={f[0]} style={{ display: 'contents' }}>
            <label htmlFor={'f-' + f[0]}>{f[1]}</label>
            <input id={'f-' + f[0]} maxLength={80} placeholder={f[2]} onChange={(e) => setV({ ...v, [f[0]]: e.target.value })} />
          </span>
        ))}
      </div>
      <h3>{x.stitle || '순서대로 보내세요'}</h3>
      {(x.steps || []).map((st, i) => (
        <div className="gs" key={i}>
          <div className="gh"><span className="no mono">{i + 1}</span>{st[0]}</div>
          <div className="gb">
            <pre className="p">{texts[i]}</pre>
            <AiButtons p={texts[i]} ai={[...(x.sgpt ? ['gpt'] : []), ...(x.sopen ? ['claude'] : [])]} rid={x.id} media={/사진|이미지|그림|영상|동영상|photo|image|video/i.test(x.prompt)} />
          </div>
        </div>
      ))}
    </>
  );
}

export function Viewed({ rid }: { rid: string }) {
  useEffect(() => { track(rid, 'view'); }, [rid]);
  return null;
}

export function OwnerStats({ rid, authorId, official, tries }: { rid: string; authorId?: string; official: boolean; tries: number }) {
  const me = useMe();
  const [n, setN] = useState<{ v: number; o: number } | null>(null);
  const mine = !!me && (official ? me.isAdmin : me.id === authorId);
  useEffect(() => {
    if (!mine) return;
    const sb = browserClient();
    if (!sb) return;
    Promise.all(['view', 'open'].map((k) => sb.from('recipe_events').select('id', { count: 'exact', head: true }).eq('recipe_id', rid).eq('kind', k)))
      .then(([a, b]) => setN({ v: a.count || 0, o: b.count || 0 }));
  }, [mine, rid]);
  if (!mine || !n) return null;
  return <div className="stats rst"><span><b>{n.v}</b> 본 사람</span><span><b>{n.o}</b> 프롬프트 연 사람</span><span><b>{tries}</b> 따라 한 결과</span></div>;
}

export function FollowButton({ target }: { target: string }) {
  const me = useMe();
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    if (!me) return;
    browserClient()?.from('follows').select('target').eq('follower', me.id).eq('target', target).maybeSingle().then(({ data }) => setOn(!!data));
  }, [me, target]);
  if (me && me.handle === target) return null;
  return (
    <button className="fol" aria-pressed={!!on} onClick={async () => {
      if (!me) { location.href = '/login?next=' + encodeURIComponent(location.pathname); return; }
      const sb = browserClient(); if (!sb) return;
      if (on) { await sb.from('follows').delete().eq('follower', me.id).eq('target', target); setOn(false); }
      else { await sb.from('follows').insert({ follower: me.id, target }); setOn(true); }
    }}>{on ? '팔로잉' : '팔로우'}</button>
  );
}

type C = { id: number; body: string; created_at: string; profiles: { handle: string; name: string; avatar?: string | null } | null; author: string };
const ago = (t: string) => { const d = (Date.now() - Date.parse(t)) / 1000; if (d < 60) return '방금'; if (d < 3600) return Math.floor(d / 60) + '분 전'; if (d < 86400) return Math.floor(d / 3600) + '시간 전'; if (d < 604800) return Math.floor(d / 86400) + '일 전'; const D = new Date(t); return `${D.getMonth() + 1}월 ${D.getDate()}일`; };

type T = { id: number; media: { src: string; video?: boolean; cid?: number }; created_at: string; author: string; profiles: C['profiles'] };
type R = { key: string; at: string; author: string; profiles: C['profiles']; body?: string; cid?: number; media: T[] };

export function Comments({ rid }: { rid: string }) {
  const me = useMe();
  const [list, setList] = useState<R[]>([]);
  const [t, setT] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const load = async () => {
    const sb = browserClient(); if (!sb) return;
    const [c, m] = await Promise.all([
      sb.from('comments').select('id,body,created_at,author,profiles(handle,name,avatar)').eq('recipe_id', rid),
      sb.from('tries').select('id,media,created_at,author,profiles(handle,name,avatar)').eq('recipe_id', rid),
    ]);
    const cs = (c.data as unknown as C[]) || [], ts = (m.data as unknown as T[]) || [];
    const rows: R[] = cs.map((x) => ({ key: 'c' + x.id, at: x.created_at, author: x.author, profiles: x.profiles, body: x.body, cid: x.id, media: ts.filter((y) => y.media?.cid === x.id) }));
    ts.filter((y) => !y.media?.cid || !cs.some((x) => x.id === y.media.cid)).forEach((y) => rows.push({ key: 't' + y.id, at: y.created_at, author: y.author, profiles: y.profiles, media: [y] }));
    setList(rows.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)));
  };
  useEffect(() => { load(); }, [rid]); // eslint-disable-line react-hooks/exhaustive-deps
  const login = () => { location.href = '/login?next=' + encodeURIComponent(location.pathname); };
  return (
    <>
      <h3>해본 후기 <span className="mono" style={{ color: 'var(--rk)' }}>{list.length}</span></h3>
      <form className="rvf" onSubmit={async (e) => {
        e.preventDefault();
        const body = t.trim();
        if (!body && !file) return;
        if (!me || !me.handle) return login();
        const sb = browserClient()!;
        setBusy(true); setErr('');
        try {
          let cid: number | undefined;
          if (body) {
            const { data, error } = await sb.from('comments').insert({ recipe_id: rid, author: me.id, body: body.slice(0, 300) }).select('id').single();
            if (error) throw error;
            cid = data.id;
          }
          if (file) {
            const src = await uploadFile(me.id, file);
            const { error } = await sb.from('tries').insert({ recipe_id: rid, author: me.id, media: { src, video: file.type.startsWith('video'), ...(cid ? { cid } : {}) } });
            if (error) throw error;
          }
          setT(''); setFile(null); load();
        } catch { setErr('올리지 못했어요. 다시 시도해 주세요.'); }
        setBusy(false);
      }}>
        <label htmlFor="cmt" style={{ position: 'absolute', left: -9999 }}>후기</label>
        <textarea id="cmt" value={t} onChange={(e) => setT(e.target.value)} maxLength={300} rows={2} placeholder="해봤으면 결과랑 같이 남겨주세요" />
        <div className="rvbar">
          <label className="rvatt">
            <input type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm" onChange={(e) => {
              const f = e.target.files?.[0]; e.target.value = '';
              if (!f) return;
              if (!me || !me.handle) return login();
              if (!MEDIA_OK.test(f.type)) { setErr('사진이나 영상만 올릴 수 있어요.'); return; }
              if (f.size > 32 * 1024 * 1024) { setErr('32MB 이하로 올려주세요.'); return; }
              setErr(''); setFile(f);
            }} />
            {file ? <span className="rvfn">{file.name}</span> : '사진·영상'}
          </label>
          {file && <button type="button" className="cdel" onClick={() => setFile(null)}>빼기</button>}
          <button type="submit" className="btn" disabled={busy} style={{ marginLeft: 'auto' }}>{busy ? '올리는 중…' : '올리기'}</button>
        </div>
      </form>
      {err && <p className="note err">{err}</p>}
      {list.map((r) => (
        <div className="cm" key={r.key}>
          <Link href={'/u/' + (r.profiles?.handle || '')}><Avatar k={r.profiles?.handle || ''} name={r.profiles?.name || '?'} src={r.profiles?.avatar} /></Link>
          <div style={{ minWidth: 0 }}>
            <Link className="cn" href={'/u/' + (r.profiles?.handle || '')}>{r.profiles?.name || '회원'}</Link> <span className="ct">{ago(r.at)}</span>
            {me && me.id === r.author && <button className="cdel" onClick={async () => {
              const sb = browserClient(); if (!sb) return;
              if (r.cid) await sb.from('comments').delete().eq('id', r.cid);
              if (r.media.length) await sb.from('tries').delete().in('id', r.media.map((y) => y.id));
              load();
            }}>삭제</button>}
            {r.body && <p>{r.body}</p>}
            {!!r.media.length && <div className="rvm">{r.media.map((y) => y.media.video
              ? <video key={y.id} src={y.media.src} controls playsInline preload="metadata" />
              : <a key={y.id} href={y.media.src} target="_blank" rel="noopener"><img src={y.media.src} alt="" loading="lazy" /></a>)}</div>}
          </div>
        </div>
      ))}
    </>
  );
}

export async function uploadFile(uid: string, f: File) {
  const sb = browserClient();
  if (!sb) throw new Error('no db');
  const ext = (f.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5);
  const path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await sb.storage.from('media').upload(path, f, { contentType: f.type, upsert: false });
  if (error) throw error;
  return sb.storage.from('media').getPublicUrl(path).data.publicUrl;
}

export const MEDIA_OK = /^(image\/(png|jpeg|webp|gif)|video\/(mp4|webm))$/;

export function DeleteRecipe({ rid, authorId }: { rid: string; authorId?: string }) {
  const me = useMe();
  const [ask, setAsk] = useState(false);
  if (!me || !authorId || (me.id !== authorId && !me.isAdmin)) return null;
  return (
    <div className="acts" style={{ marginTop: 18 }}>
      <button onClick={async () => {
        if (!ask) { setAsk(true); return; }
        await browserClient()?.from('recipes').delete().eq('id', rid);
        location.href = me.id === authorId ? '/u/' + me.handle : '/';
      }}>{ask ? '정말 지울까요?' : '이 ㄸㄲ 지우기'}</button>
    </div>
  );
}

export function OwnerMediaLink({ rid, authorId, empty }: { rid: string; authorId?: string; empty: boolean }) {
  const me = useMe();
  if (!me || !authorId || me.id !== authorId) return null;
  return <p style={{ marginTop: 16 }}><Link className="btn" href={`/r/${rid}/media`}>{empty ? '결과물 올리기' : '결과물 추가·빼기'}</Link></p>;
}

export function Report({ target }: { target: string }) {
  const me = useMe();
  const [open, setOpen] = useState(false);
  const [t, setT] = useState('');
  const [done, setDone] = useState('');
  if (!me) return null;
  if (done) return <p className="note">{done}</p>;
  return open ? (
    <form className="cmf" onSubmit={async (e) => {
      e.preventDefault();
      if (!t.trim()) return;
      const { error } = await browserClient()!.from('reports').insert({ target, reason: t.trim().slice(0, 300), reporter: me.id });
      setDone(error ? '신고하지 못했어요. 다시 시도해 주세요.' : '신고했어요. 운영자가 확인할게요.');
    }}>
      <label htmlFor="rp" style={{ position: 'absolute', left: -9999 }}>신고 이유</label>
      <input id="rp" value={t} onChange={(e) => setT(e.target.value)} maxLength={300} placeholder="신고 이유 (예: 내 사진을 허락 없이 씀)" />
      <button type="submit">신고</button>
    </form>
  ) : <p style={{ marginTop: 18 }}><button type="button" className="cdel" onClick={() => setOpen(true)}>신고하기</button></p>;
}
