// 하루 한 번 새 스킬 저장소 수집 (Vercel 크론). 관리자는 관리 페이지에서 직접 돌릴 수 있음
import { NextResponse } from 'next/server';
import { collect } from '@/lib/collect';
import { isAdmin } from '@/lib/isadmin';
import { runWant } from '@/lib/want';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(req: Request) {
  const cron = !!process.env.CRON_SECRET && req.headers.get('authorization') === `Bearer ${process.env.CRON_SECRET}`;
  if (!cron && !(await isAdmin())) return NextResponse.json({ ok: false }, { status: 401 });
  // 릴스에 나온 없는 스킬 먼저
  const want = cron ? await runWant().catch((e) => ({ error: String(e).slice(0, 200) })) : undefined;
  return NextResponse.json({ ok: true, want, ...(await collect(cron ? 25 : 6, cron ? 150_000 : 230_000)) });
}
