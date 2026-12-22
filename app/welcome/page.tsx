'use client';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { browserClient } from '@/lib/supabase';
import { resetMe } from '@/lib/useMe';
import Likes from '@/components/Likes';

const RESERVED = ['saenggakdaero', 'admin', 'official', 'support', 'help', 'login', 'upload'];

function Welcome() {
  const next = useSearchParams().get('next') || '/';
  const [h, setH] = useState('');
  const [n, setN] = useState('');
  const [msg, setMsg] = useState('');
  const [step, setStep] = useState(1);
  const [likes, setLikes] = useState<string[]>([]);
  const [lv, setLv] = useState('app');
  useEffect(() => {
    browserClient()?.auth.getUser().then(({ data }) => {
      const md = data.user?.user_metadata || {};
      setN(String(md.name || md.full_name || md.nickname || md.preferred_username || '').slice(0, 30));
      const fromMail = String(data.user?.email || '').split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24);
      if (fromMail.length >= 3 && !RESERVED.includes(fromMail)) setH((v) => v || fromMail);
    });
  }, []);
  if (step === 2) return (
    <div className="narrow">
      <section className="mod dt"><div className="b">
        <h1>맞춤 추천</h1>
        <Likes likes={likes} lv={lv} onChange={(a, b) => { setLikes(a); setLv(b); }} />
        <button type="button" className="btn wide" disabled={!likes.length} onClick={async () => {
          const { error } = await browserClient()!.auth.updateUser({ data: { tk_likes: likes, tk_lv: lv } });
          if (error) { setMsg('저장하지 못했어요. 다시 시도해 주세요.'); return; }
          resetMe();
          location.href = next;
        }}>추천받기</button>
        <button type="button" className="skipb" onClick={() => { location.href = next; }}>건너뛰기</button>
        <p className="msg err">{msg}</p>
      </div></section>
    </div>
  );
  return (
    <div className="narrow">
      <section className="mod dt"><div className="b">
        <h1>반가워요</h1>
        <form className="sh" onSubmit={async (e) => {
          e.preventDefault();
          const handle = h.trim().toLowerCase();
          if (!/^[a-z0-9_]{3,24}$/.test(handle)) { setMsg('아이디는 영문 소문자, 숫자, 밑줄로 3~24자예요.'); return; }
          if (RESERVED.includes(handle)) { setMsg('쓸 수 없는 아이디예요.'); return; }
          const sb = browserClient()!;
          const { data } = await sb.auth.getUser();
          if (!data.user) { location.href = '/login'; return; }
          const { error } = await sb.from('profiles').insert({ id: data.user.id, handle, name: n.trim().slice(0, 30) || handle });
          if (error) { setMsg(error.code === '23505' ? '이미 있는 아이디예요.' : '저장하지 못했어요. 다시 시도해 주세요.'); return; }
          resetMe();
          setMsg('');
          setStep(2);
        }}>
          <label className="f" htmlFor="wh">아이디 <span style={{ fontWeight: 400, color: 'var(--mute)' }}>내 페이지 주소가 돼요</span></label>
          <input type="text" id="wh" value={h} onChange={(e) => setH(e.target.value)} maxLength={24} placeholder="예: junseok" autoComplete="off" />
          <label className="f" htmlFor="wn">이름</label>
          <input type="text" id="wn" value={n} onChange={(e) => setN(e.target.value)} maxLength={30} />
          <button type="submit" className="btn wide">시작하기</button>
          <p className="msg err">{msg}</p>
        </form>
      </div></section>
    </div>
  );
}
export default function Page() { return <Suspense><Welcome /></Suspense>; }
