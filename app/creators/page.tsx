import Link from 'next/link';
import { allRecipes, counts, profileNames } from '@/lib/db';
import { serverClient } from '@/lib/supabase';
import { CREATORS } from '@/lib/seed';

export const dynamic = 'force-dynamic';
export const metadata = { title: '크리에이터 · 딸깍' };

const PERIODS = [['week', '이번 주', 7], ['month', '이번 달', 30], ['all', '전체', 0]] as const;

export default async function Creators({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const p = (await searchParams).p;
  const per = PERIODS.find((x) => x[0] === p) || PERIODS[0];
  const [list, c] = await Promise.all([allRecipes(), counts()]);
  const ddk: Record<string, number> = {};
  const sb0 = await serverClient();
  if (sb0) {
    const { data } = await sb0.rpc('open_counts_since', { days: per[2] });
    ((data as { recipe_id: string; n: number }[] | null) || []).forEach((r) => (ddk[r.recipe_id] = Number(r.n) || 0));
  }
  const handles = [...new Set(list.map((x) => x.author))];
  const names = await profileNames(handles);
  const skill: Record<string, string> = {};
  CREATORS.forEach((x) => (skill[x.handle] = x.skill));
  const sb = await serverClient();
  if (sb) {
    const { data } = await sb.from('profiles').select('handle,skill').in('handle', handles);
    (data || []).forEach((p: { handle: string; skill: string }) => p.skill && (skill[p.handle] = p.skill));
  }
  const rows = handles.map((h) => {
    const rs = list.filter((x) => x.author === h);
    return { h, n: names[h] || h, r: rs.length, f: c.followers[h] || 0, t: rs.reduce((a, x) => a + (ddk[x.id] || 0), 0) };
  }).sort((a, b) => b.t - a.t || b.f - a.f || b.r - a.r);
  return (
    <div className="wrap cols" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
      <div className="col"><section className="mod" id="makers">
        <div className="t"><h2>크리에이터</h2><span>딸깍이 많은 순</span></div>
        <div className="cats" style={{ margin: '0 14px 10px' }}>{PERIODS.map(([k, l]) => <Link key={k} href={'/creators?p=' + k} className={per[0] === k ? 'cur' : ''}>{l}</Link>)}</div>
        <div className="b scroll"><table className="tb"><thead><tr><th>이름</th><th>잘하는 것</th><th>ㄸㄲ</th><th>팔로워</th><th>딸깍</th></tr></thead><tbody>
          {rows.map((o) => (
            <tr key={o.h}><td><Link href={'/u/' + o.h}><b>{o.n}</b></Link></td><td>{skill[o.h] || ''}</td><td className="mono">{o.r}</td><td className="mono">{o.f}</td><td className="mono">{o.t}</td></tr>
          ))}
        </tbody></table></div>
      </section></div>
    </div>
  );
}
