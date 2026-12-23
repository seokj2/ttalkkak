import Link from 'next/link';
import { liveCombos, nameOf } from '@/lib/combos';
import { type Skill } from '@/lib/seed';

export default function Combos({ skills }: { skills: Skill[] }) {
  const by = new Map(skills.map((s) => [s.id, s]));
  const list = liveCombos((id) => by.has(id));
  if (!list.length) return null;
  return (
    <section className="mod" id="combos">
      <div className="t"><h2>같이 쓰면 좋은 스킬</h2></div>
      <div className="b cbl">
        {list.map((c, i) => (
          <details key={c.id} open={i === 0}>
            <summary>{c.t}</summary>
            <ol>
              {c.steps.map(([id, role]) => (
                <li key={id}><Link href={'/skills/' + id}><b>{nameOf(by.get(id)!.r)}</b><span>{role}</span></Link></li>
              ))}
            </ol>
          </details>
        ))}
      </div>
    </section>
  );
}
