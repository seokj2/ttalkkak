// 관리자: 스킬 검사 승인과 진행 상태
import { NextResponse } from 'next/server';
import { approveRun, runState } from '@/lib/approve';
import { isAdmin } from '@/lib/isadmin';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ ok: false }, { status: 403 });
  return NextResponse.json({ ok: true, ...(await runState()) });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ ok: false }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { start?: boolean };
  const s = await approveRun(b.start === true);
  return NextResponse.json({ ok: !s.error, ...s });
}
