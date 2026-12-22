// 관리자: 고른 깃허브 저장소를 설명해서 검토 대기로 등록
import { NextResponse } from 'next/server';
import { collectRepos, type Given } from '@/lib/collect';
import { isAdmin } from '@/lib/isadmin';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ ok: false }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { repos?: Given[] };
  const repos = (b.repos || []).filter((g) => g && /^[\w.-]+\/[\w.-]+$/.test(g.name)).slice(0, 12);
  return NextResponse.json({ ok: true, ...(await collectRepos(repos, false)) });
}
