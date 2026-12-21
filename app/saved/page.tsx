import Link from 'next/link';
import { SavedList } from '@/components/Community';

export const metadata = { title: '저장함 · 딸깍' };

export default function Saved() {
  return (
    <div className="wrap cols" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
      <div className="col"><section className="mod dt"><div className="b">
        <div className="crumb"><Link href="/">홈</Link> › 저장함</div>
        <h1>저장함</h1>
        <SavedList />
      </div></section></div>
    </div>
  );
}
