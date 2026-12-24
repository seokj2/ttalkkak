// 관리자: 릴스에 나왔는데 딸깍에 없는 스킬
import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/isadmin';
import { editWant, listWant, runWant } from '@/lib/want';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ ok: false }, { status: 403 });
  return NextResponse.json({ ok: true, rows: await listWant() });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ ok: false }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { act?: string; name?: string; r?: string };
  if (b.act === 'run') return NextResponse.json({ ok: true, ...(await runWant()) });
  if (b.act !== 'pick' && b.act !== 'skip' && b.act !== 'retry') return NextResponse.json({ ok: false }, { status: 400 });
  const error = await editWant(String(b.name || ''), b.act, String(b.r || '').trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').split(/[?#]/)[0].split('/').slice(0, 2).join('/').replace(/\.git$/, ''));
  return NextResponse.json({ ok: !error, error });
}
