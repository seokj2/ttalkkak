'use client';
import Link from 'next/link';
import { useMe } from '@/lib/useMe';
import { forYou } from '@/lib/likes';
import { fmtStars, type Skill } from '@/lib/seed';

export default function ForYou({ skills, stars }: { skills: Skill[]; stars: Record<string, number> }) {
  const me = useMe();
  if (!me?.likes?.length) return null;
  const list = forYou(skills, stars, me.likes, me.lv || 'app', 5);
  if (!list.length) return null;
  return (
    <section className="hotsk">
      <div className="hh"><h2>{me.name || me.handle}님에게 맞는 스킬</h2><Link href={'/u/' + me.handle}>관심사 바꾸기 →</Link></div>
      <div className="sklist">
        {list.map((k) => (
          <Link key={k.id} href={'/skills/' + k.id}>
            <strong>{k.ko}</strong>
            <span className="d">{k.r}</span>
            <span className="s">★ {fmtStars(stars[k.r] ?? k.st)}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
