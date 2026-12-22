'use client';
import { LEVELS, LIKES } from '@/lib/likes';

export default function Likes({ likes, lv, onChange }: { likes: string[]; lv: string; onChange: (likes: string[], lv: string) => void }) {
  return (
    <div className="likes">
      <p>주로 뭐 할 때 AI를 쓰세요?</p>
      <div className="lk">{LIKES.map(([k, t]) => <button type="button" key={k} aria-pressed={likes.includes(k)} onClick={() => onChange(likes.includes(k) ? likes.filter((x) => x !== k) : [...likes, k], lv)}>{t}</button>)}</div>
      <p>AI를 어떻게 쓰세요?</p>
      <div className="lk two">{LEVELS.map(([k, t]) => <button type="button" key={k} aria-pressed={lv === k} onClick={() => onChange(likes, k)}>{t}</button>)}</div>
    </div>
  );
}
