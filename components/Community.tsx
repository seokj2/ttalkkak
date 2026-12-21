'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { browserClient } from '@/lib/supabase';
import { useMe } from '@/lib/useMe';
import { fillVars, findVars } from '@/lib/vars';
import { AiButtons } from './RecipeParts';

type Step = [string, string, string[]];

// 프롬프트 단계들. 빈칸({{이름}}, [이름] 등)이 있으면 위에 입력칸을 만들어 채운 채로 열게 함
export function PromptSteps({ steps, rid, higgsRef, example, media }: { steps: Step[]; rid: string; higgsRef?: string; example?: string; media?: boolean }) {
  const vars = useMemo(() => {
    const all = steps.flatMap((s) => findVars(s[1]));
    return all.filter((v, i) => all.findIndex((w) => w.name === v.name) === i).slice(0, 8);
  }, [steps]);
  const [v, setV] = useState<Record<string, string>>({});
  const texts = steps.map((s) => (vars.length ? fillVars(s[1], v) : s[1]));
  return (
    <>
      {!!vars.length && (
        <>
          <h3>빈칸만 내 상황에 맞게 바꾸세요</h3>
          <div className="fill">
            {vars.map((x) => (
              <span key={x.name} style={{ display: 'contents' }}>
                <label htmlFor={'v-' + x.name}>{x.name}</label>
                {/원문|본문|내용|텍스트|전문|대본|기사|녹취|코드|메모|글$/.test(x.name)
                  ? <textarea id={'v-' + x.name} rows={4} placeholder={x.def || x.name} onChange={(e) => setV({ ...v, [x.name]: e.target.value })} />
                  : <input id={'v-' + x.name} maxLength={120} placeholder={x.def || x.name} onChange={(e) => setV({ ...v, [x.name]: e.target.value })} />}
              </span>
            ))}
          </div>
        </>
      )}
      <h3>{steps.length > 1 ? '순서대로 보내세요' : '이거 하나만 보내세요'}</h3>
      {steps.map(([h, , ai], i) => (
        <div className="gs" key={i}>
          <div className="gh"><span className="no mono">{i + 1}</span>{h}</div>
          <div className="gb">
            <pre className="p">{texts[i]}</pre>
            <AiButtons p={texts[i]} ai={ai} rid={rid} higgsRef={i === 0 ? higgsRef : undefined} media={media} />
            {i === 0 && example && <><b style={{ fontSize: 13, display: 'block', marginTop: 8 }}>예시 입력</b><pre className="p">{example}</pre></>}
          </div>
        </div>
      ))}
    </>
  );
}

// 추천 · 저장
export function VoteSave({ rid, votes }: { rid: string; votes: number }) {
  const me = useMe();
  const [n, setN] = useState(votes);
  const [voted, setVoted] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const sb = browserClient();
    if (!sb || !me) return;
    sb.from('recipe_votes').select('recipe_id').eq('user_id', me.id).eq('recipe_id', rid).maybeSingle().then(({ data }) => setVoted(!!data));
    sb.from('saves').select('recipe_id').eq('user_id', me.id).eq('recipe_id', rid).maybeSingle().then(({ data }) => setSaved(!!data));
  }, [me, rid]);
  const login = () => { location.href = '/login?next=' + encodeURIComponent(location.pathname); };
  const vote = async () => {
    if (!me) return login();
    const sb = browserClient()!;
    if (voted) { setVoted(false); setN(n - 1); await sb.from('recipe_votes').delete().eq('user_id', me.id).eq('recipe_id', rid); }
    else { setVoted(true); setN(n + 1); await sb.from('recipe_votes').insert({ user_id: me.id, recipe_id: rid }); }
  };
  const save = async () => {
    if (!me) return login();
    const sb = browserClient()!;
    if (saved) { setSaved(false); await sb.from('saves').delete().eq('user_id', me.id).eq('recipe_id', rid); }
    else { setSaved(true); await sb.from('saves').insert({ user_id: me.id, recipe_id: rid }); }
  };
  return (
    <div className="vs">
      <button type="button" aria-pressed={voted} onClick={vote}>추천 <b className="mono">{n}</b></button>
      <button type="button" aria-pressed={saved} onClick={save}>{saved ? '저장됨' : '저장'}</button>
    </div>
  );
}

// 내 저장함
export function SavedList() {
  const me = useMe();
  const [list, setList] = useState<{ id: string; title: string }[] | null>(null);
  useEffect(() => {
    if (me === null) { location.href = '/login?next=/saved'; return; }
    const sb = browserClient();
    if (!sb || !me) return;
    (async () => {
      const { data } = await sb.from('saves').select('recipe_id,created_at').eq('user_id', me.id).order('created_at', { ascending: false });
      const ids = (data || []).map((r: { recipe_id: string }) => r.recipe_id);
      const r = await fetch('/api/titles?ids=' + encodeURIComponent(ids.join(','))).then((x) => x.json()).catch(() => ({ list: [] }));
      const map = new Map<string, string>((r.list || []).map((x: { id: string; title: string }) => [x.id, x.title]));
      setList(ids.filter((id) => map.has(id)).map((id) => ({ id, title: map.get(id)! })));
    })();
  }, [me]);
  if (!list) return null;
  if (!list.length) return <p className="note">저장한 ㄸㄲ이 없어요.</p>;
  return <ul className="savedl">{list.map((x) => <li key={x.id}><Link href={'/r/' + x.id}>{x.title}</Link></li>)}</ul>;
}
