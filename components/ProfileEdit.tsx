'use client';
import { useEffect, useState } from 'react';
import { browserClient } from '@/lib/supabase';
import { resetMe, useMe } from '@/lib/useMe';
import Likes from './Likes';
import InstaVerify from './InstaVerify';

export default function ProfileEdit({ id, name, bio, skill, insta, verified }: { id?: string; name: string; bio: string; skill: string; insta: string; verified?: boolean }) {
  const me = useMe();
  const [v, setV] = useState({ name, bio, skill, insta });
  const [saved, setSaved] = useState(insta);
  const [ok, setOk] = useState(!!verified);
  const [msg, setMsg] = useState('');
  const [bye, setBye] = useState(0);
  const [likes, setLikes] = useState<string[]>([]);
  const [lv, setLv] = useState('app');
  const [lmsg, setLmsg] = useState('');
  useEffect(() => { if (me) { setLikes(me.likes || []); setLv(me.lv || 'app'); } }, [me]);
  if (!me || !id || me.id !== id) return null;
  return (
    <>
    <p style={{ marginTop: 12 }}><a href="/connect">Claude에 딸깍 연결하기</a></p>
    <details className="pd" open={!me.likes?.length}>
      <summary>맞춤 추천</summary>
      <div style={{ padding: '0 12px 12px' }}>
        <Likes likes={likes} lv={lv} onChange={(a, b) => { setLikes(a); setLv(b); setLmsg(''); }} />
        <button type="button" className="btn" onClick={async () => {
          const { error } = await browserClient()!.auth.updateUser({ data: { tk_likes: likes, tk_lv: lv } });
          if (!error) resetMe();
          setLmsg(error ? '저장하지 못했어요. 다시 시도해 주세요.' : '저장했어요.');
        }}>저장</button>
        <p className="msg">{lmsg}</p>
      </div>
    </details>
    <details className="pd" open={!bio && !insta}>
      <summary>프로필 편집</summary>
      <form className="sh" onSubmit={async (e) => {
        e.preventDefault();
        const ig = v.insta.trim().replace(/^@/, '');
        if (ig && !/^[A-Za-z0-9._]{1,30}$/.test(ig)) { setMsg('인스타 아이디는 영문, 숫자, 점, 밑줄만 쓸 수 있어요.'); return; }
        const { error } = await browserClient()!.from('profiles').update({
          name: v.name.trim().slice(0, 30) || me.handle, bio: v.bio.trim().slice(0, 80), skill: v.skill.trim().slice(0, 40), insta: ig,
        }).eq('id', me.id);
        setMsg(error ? '저장하지 못했어요. 다시 시도해 주세요.' : '저장했어요.');
        if (!error && ig !== saved) { setSaved(ig); setOk(false); }
      }}>
        <label className="f" htmlFor="pfn">이름</label>
        <input type="text" id="pfn" maxLength={30} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        <label className="f" htmlFor="pfb">한 줄 소개</label>
        <input type="text" id="pfb" maxLength={80} value={v.bio} onChange={(e) => setV({ ...v, bio: e.target.value })} placeholder="예: 내 사진을 게임 화면으로 바꾸는 걸 제일 잘해요" />
        <label className="f" htmlFor="pfs">잘하는 것</label>
        <input type="text" id="pfs" maxLength={40} value={v.skill} onChange={(e) => setV({ ...v, skill: e.target.value })} placeholder="예: 사진 스타일 변환, 광고 영상" />
        <label className="f" htmlFor="pfi">인스타 아이디</label>
        <input type="text" id="pfi" maxLength={31} value={v.insta} onChange={(e) => setV({ ...v, insta: e.target.value })} placeholder="아이디만, @ 없이" />
        <InstaVerify uid={me.id} insta={saved} verified={ok} />
        <div className="acts" style={{ marginTop: 12 }}><button type="submit" className="btn">저장</button></div>
        <p className="msg">{msg}</p>
      </form>
      <div className="bye">
        {bye === 0 && <button type="button" className="byeb" onClick={() => setBye(1)}>회원 탈퇴</button>}
        {bye === 1 && (
          <div className="byec">
            <p>탈퇴하면 프로필, 올린 ㄸㄲ과 사진, 댓글, 팔로우가 모두 지워지고 되돌릴 수 없어요.</p>
            <button type="button" className="byego" onClick={async () => {
              setBye(2);
              const r = await fetch('/api/account/delete', { method: 'POST' }).then((x) => x.json()).catch(() => ({ ok: false }));
              if (r.ok) location.href = '/'; else { setBye(1); setMsg('탈퇴하지 못했어요. 다시 시도해 주세요.'); }
            }}>탈퇴하기</button>
            <button type="button" onClick={() => setBye(0)}>취소</button>
          </div>
        )}
        {bye === 2 && <p>지우는 중…</p>}
      </div>
    </details>
    </>
  );
}

