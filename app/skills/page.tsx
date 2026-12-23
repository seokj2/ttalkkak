import Combos from '@/components/Combos';
import Rank from '@/components/Rank';
import SkillFinder from '@/components/SkillFinder';
import { starData } from '@/lib/db';
import { allSkills, slim } from '@/lib/skills';

export const dynamic = 'force-dynamic';
export const metadata = { title: '스킬 순위 · 딸깍' };

export default async function Skills() {
  const [sd, all] = await Promise.all([starData(), allSkills()]);
  const skills = slim(all);
  return (
    <div className="wrap cols skcols">
      <div className="col"><Rank full skills={skills} stars={sd.stars} growth={sd.growth} updated={sd.updated} /></div>
      <aside className="col"><SkillFinder stars={sd.stars} skills={skills} /><Combos skills={skills} /></aside>
    </div>
  );
}
