import { Suspense } from 'react';
import Link from 'next/link';
import Feed from '@/components/Feed';
import { allRecipes, cardStats, profileMeta, starData } from '@/lib/db';
import { fmtStars } from '@/lib/seed';
import { allSkills, slim } from '@/lib/skills';
import { allChecks } from '@/lib/skillmeta';
import ForYou from '@/components/ForYou';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const [list, sd, SKILLS, cs, checks] = await Promise.all([allRecipes(), starData(), allSkills(), cardStats(), allChecks()]);
  const small = slim(SKILLS);
  const { names, avatars } = await profileMeta(list.map((x) => x.author));
  const top = [...SKILLS].sort((a, b) => (sd.stars[b.r] ?? b.st) - (sd.stars[a.r] ?? a.st)).slice(0, 5);
  return (
    <div className="wrap home">
      <section className="hero">
        <h1>지금 난리난 <span className="a-press">ㄸㄲ</span></h1>
        <p>딸깍. 해줘.</p>
      </section>
      <Suspense><Feed list={list} names={names} skills={small} stats={cs} checks={checks} avatars={avatars} stars={sd.stars} /></Suspense>
      <ForYou skills={small} stars={sd.stars} />
      <section className="hotsk">
        <div className="hh"><h2>요즘 뜨는 스킬</h2><Link href="/skills">전체 순위 →</Link></div>
        <div className="sklist">
          {top.map((k, i) => (
            <Link key={k.id} href={'/skills/' + k.id} className={i === 0 ? 'first' : ''}>
              <span className="n">{i + 1}</span>
              <strong>{k.r}</strong>
              <span className="d">{k.ko}</span>
              <span className="s">★ {fmtStars(sd.stars[k.r] ?? k.st)}</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
