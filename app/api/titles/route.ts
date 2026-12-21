import { NextResponse } from 'next/server';
import { allRecipes } from '@/lib/db';

export const dynamic = 'force-dynamic';

// 저장함 등에서 id 목록 → 제목
export async function GET(req: Request) {
  const ids = (new URL(req.url).searchParams.get('ids') || '').split(',').filter(Boolean).slice(0, 200);
  if (!ids.length) return NextResponse.json({ list: [] });
  const list = (await allRecipes()).filter((r) => ids.includes(r.id)).map((r) => ({ id: r.id, title: r.title }));
  return NextResponse.json({ list });
}
