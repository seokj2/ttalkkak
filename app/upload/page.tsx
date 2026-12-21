'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { browserClient } from '@/lib/supabase';
import { AI_NAMES, DEFAULT_TRY, SKILLS as SEED_SKILLS, tryPrompt, type Skill } from '@/lib/seed';
import { useMe } from '@/lib/useMe';
import { MEDIA_OK, uploadFile } from '@/components/RecipeParts';
import { similarity } from '@/lib/vars';

function Upload() {
  const sp = useSearchParams();
  const router = useRouter();
  const me = useMe();
  const preSkill = sp.get('skill') || '';
  const [mode, setMode] = useState<'recipe' | 'skill'>(preSkill || sp.get('type') === 'skill' ? 'skill' : 'recipe');
  const [files, setFiles] = useState<File[]>([]);
  const [prompt, setPrompt] = useState('');
  const [title, setTitle] = useState('');
  const [cat, setCat] = useState('사진');
  const [picked, setPicked] = useState(false);
  const [ai, setAi] = useState<string[]>(['gpt']);
  const [photo, setPhoto] = useState(false);
  const [orig, setOrig] = useState(false);
  const [ref, setRef] = useState('');
  const [skill, setSkill] = useState(preSkill);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [SKILLS, setSkills] = useState<Skill[]>(SEED_SKILLS);
  const [polishing, setPolishing] = useState(false);
  const [before, setBefore] = useState('');
  const [refs, setRefs] = useState<{ id: string; title: string }[]>([]);
  const [similar, setSimilar] = useState<{ id: string; title: string } | null>(null);
  const checkSimilar = async () => {
    const t = prompt.trim();
    if (t.length < 30) { setSimilar(null); return; }
    const sb = browserClient();
    if (!sb) return;
    const { data } = await sb.from('recipes').select('id,title,prompt').order('created_at', { ascending: false }).limit(500);
    const hit = (data || []).map((r: { id: string; title: string; prompt: string }) => ({ ...r, s: similarity(t, r.prompt) })).sort((a, b) => b.s - a.s)[0];
    setSimilar(hit && hit.s >= 0.6 ? { id: hit.id, title: hit.title } : null);
  };
  const polish = async () => {
    if (prompt.trim().length < 10 || polishing) return;
    setPolishing(true); setMsg('');
    const r = await fetch('/api/improve', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt }) }).then((x) => x.json()).catch(() => null);
    setPolishing(false);
    if (r?.ok) { setBefore(prompt); setPrompt(r.prompt); setRefs(r.refs || []); } else setMsg(r?.error || '지금은 다듬을 수 없어요.');
  };
  useEffect(() => { fetch('/api/skills').then((r) => r.json()).then((j) => j.list?.length && setSkills(j.list)).catch(() => {}); }, []);

  useEffect(() => { if (me === null) router.replace('/login?next=' + encodeURIComponent('/upload')); }, [me, router]);
  useEffect(() => { if (me && !me.handle) router.replace('/welcome?next=/upload'); }, [me, router]);

  const add = (fs: FileList | null) => {
    const list = [...(fs || [])];
    for (const f of list) {
      if (!MEDIA_OK.test(f.type)) { setMsg('사진(png, jpg, webp, gif)이나 영상(mp4, webm)만 올릴 수 있어요.'); return; }
      if (f.size > 32 * 1024 * 1024) { setMsg('파일마다 32MB 이하로 올려주세요.'); return; }
    }
    setFiles([...files, ...list].slice(0, 6)); setMsg('');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me) return;
    const sk = SKILLS.find((s) => s.r.toLowerCase() === skill.trim().toLowerCase());
    if (mode === 'skill' && !sk) { setMsg('소개할 스킬을 목록에서 골라주세요.'); return; }
    if (mode === 'skill' && !files.length) { setMsg('소개 영상을 올려주세요.'); return; }
    if (mode === 'recipe' && !prompt.trim()) { setMsg('프롬프트를 붙여넣어 주세요.'); return; }
    if (!title.trim()) { setMsg('제목을 적어주세요.'); return; }
    const link = ref.trim();
    if (link && !/^https:\/\/\S+$/.test(link)) { setMsg('추천 링크는 https:// 로 시작해야 해요.'); return; }
    if (link && !files.length) { setMsg('추천 링크를 넣으려면 결과물을 꼭 올려주세요.'); return; }
    setBusy(true);
    try {
      const medias = [];
      for (let i = 0; i < files.length; i++) {
        setMsg(`올리는 중… (${i + 1}/${files.length})`);
        medias.push({ src: await uploadFile(me.id, files[i]), video: files[i].type.startsWith('video') });
      }
      setMsg('저장하는 중…');
      const row = {
        author: me.id,
        kind: mode,
        title: title.trim().slice(0, 60),
        prompt: (mode === 'skill' ? tryPrompt(sk!, prompt.trim() || DEFAULT_TRY) : prompt.trim()).slice(0, 4000),
        category: mode === 'skill' ? '스킬 소개' : picked ? cat : /영상|동영상|릴스|쇼츠|video/i.test(prompt) ? '영상' : /사진|이미지|그림|photo|image/i.test(prompt) ? '사진' : '자동화',
        ai: mode === 'skill' ? ['claude', 'gpt'] : ai,
        needs_photo: mode === 'recipe' && photo,
        first_is_original: orig && medias.length > 1,
        skill_id: sk ? sk.id : null,
        ref_link: link || null,
        medias,
      };
      const { data, error } = await browserClient()!.from('recipes').insert(row).select('id').single();
      if (error) throw error;
      setMsg('확인하는 중…');
      await fetch('/api/quality', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: data.id }) }).catch(() => null);
      router.push('/r/' + data.id);
    } catch {
      setMsg('올리지 못했어요. 다시 시도해 주세요.');
      setBusy(false);
    }
  };

  return (
    <div className="wrap cols" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
      <div className="col"><section className="mod dt"><div className="b">
        <div className="crumb"><Link href="/">홈</Link> › 올리기</div>
        <h1>올리기</h1>
        <div className="cats" style={{ margin: '0 0 14px' }}>
          <button aria-pressed={mode === 'recipe'} onClick={() => setMode('recipe')}>ㄸㄲ</button>
          <button aria-pressed={mode === 'skill'} onClick={() => setMode('skill')}>스킬 소개</button>
        </div>
        <form className="sh" onSubmit={submit} noValidate>
          {mode === 'skill' && <>
            <label className="f" htmlFor="shk">소개할 스킬</label>
            <input type="text" id="shk" list="shkl" value={skill} onChange={(e) => setSkill(e.target.value)} maxLength={80} placeholder="저장소 이름 (예: pbakaus/impeccable)" autoComplete="off" />
            <datalist id="shkl">{SKILLS.map((r) => <option key={r.id} value={r.r}>{r.ko}</option>)}</datalist>
          </>}
          <label className="f" htmlFor="shm">{mode === 'skill' ? '소개 영상' : '결과물'}</label>
          <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files); }}>
            <input type="file" id="shm" multiple hidden accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm" onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
            {files.length ? `${files.length}개 골랐어요 · 눌러서 더 추가` : '눌러서 고르거나 여기로 끌어다 놓으세요'}
          </label>
          {!!files.length && <div className="acts" style={{ marginTop: 6 }}>{files.map((f, i) => <button type="button" key={i} onClick={() => setFiles(files.filter((_, k) => k !== i))}>{f.name.slice(0, 18)} ✕</button>)}</div>}

          {mode === 'recipe' ? <>
            <label className="f" htmlFor="shp">프롬프트</label>
            <textarea id="shp" value={prompt} onChange={(e) => setPrompt(e.target.value)} onBlur={checkSimilar} maxLength={4000} placeholder="잘 나왔던 프롬프트를 그대로 붙여넣으세요" />
            <div className="acts" style={{ marginTop: 6 }}>
              <button type="button" onClick={polish} disabled={polishing || prompt.trim().length < 10}>{polishing ? '다듬는 중…' : 'AI로 다듬기'}</button>
              {before && <button type="button" onClick={() => { setPrompt(before); setBefore(''); setRefs([]); }}>되돌리기</button>}
            </div>
            {before && !!refs.length && <p className="note">참고한 딸깍 ㄸㄲ: {refs.map((r, i) => <span key={r.id}>{i ? ', ' : ''}<Link href={'/r/' + r.id} target="_blank">{r.title}</Link></span>)}</p>}
            {similar && <p className="simwarn">비슷한 ㄸㄲ이 이미 있어요: <Link href={'/r/' + similar.id} target="_blank">{similar.title}</Link></p>}
          </> : <>
            <label className="f" htmlFor="shp2">이 스킬로 뭘 할 수 있나요 <span style={{ fontWeight: 400, color: 'var(--mute)' }}>선택</span></label>
            <input type="text" id="shp2" value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={200} placeholder="예: 대충 만든 홈페이지를 디자이너가 다듬은 것처럼 바꿔줘요" />
          </>}

          <label className="f" htmlFor="sht">제목</label>
          <input type="text" id="sht" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder={mode === 'skill' ? '예: 디자인 AI티 싹 빼주는 스킬' : '예: 감성 ㅈ되는 GTA 사진 만들기'} />

          <details className="pd"><summary>더 설정하기 (선택)</summary><div style={{ padding: '0 12px 12px' }}>
            {mode === 'recipe' && <>
              <label className="f">분류</label>
              <div className="chips">{['사진', '영상', '자동화'].map((c) => <button type="button" key={c} aria-pressed={cat === c} onClick={() => { setCat(c); setPicked(true); }}>{c}</button>)}</div>
              <label className="f">어디서 돌렸나요</label>
              <div className="chips">
                {Object.keys(AI_NAMES).map((k) => <button type="button" key={k} aria-pressed={ai.includes(k)} onClick={() => setAi(ai.includes(k) ? ai.filter((x) => x !== k) : [...ai, k])}>{AI_NAMES[k]}</button>)}
                <button type="button" aria-pressed={photo} onClick={() => setPhoto(!photo)}>내 사진 첨부 필요</button>
              </div>
            </>}
            <div className="chips" style={{ marginTop: 10 }}><button type="button" aria-pressed={orig} onClick={() => setOrig(!orig)}>첫 번째 파일은 원본이에요</button></div>
            <label className="f" htmlFor="shr">내 추천 링크</label>
            <input type="text" id="shr" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={300} placeholder="https://… (도구 제휴 링크가 있으면)" />
            <p className="note">넣으면 버튼 옆에 &quot;추천 링크 포함&quot;이 표시돼요.</p>
          </div></details>

          <div className="acts" style={{ marginTop: 14 }}>
            <button type="submit" className="btn" disabled={busy || !me}>올리기</button>
            <Link href="/" className="btn" style={{ background: 'var(--bar2)', color: 'var(--ink)' }}>취소</Link>
          </div>
          <p className="msg">{msg}</p>
        </form>
      </div></section></div>
    </div>
  );
}
export default function Page() { return <Suspense><Upload /></Suspense>; }
