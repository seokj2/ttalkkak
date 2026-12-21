// 관리자: 자동 검사에 걸린 ㄸㄲ 검토
import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/isadmin';
import { admin } from '@/lib/sbadmin';
import { HOLD_KO, type Hold } from '@/lib/quality';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ ok: false }, { status: 403 });
  const { data } = await admin()!.from('recipes').select('id,title,prompt,hold,hold_note,created_at,profiles(handle)').not('hold', 'is', null).order('created_at', { ascending: false }).limit(100);
  return NextResponse.json({ ok: true, rows: (data || []).map((r) => ({ ...r, reason: HOLD_KO[r.hold as Hold] || r.hold })) });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ ok: false }, { status: 403 });
  const { id, action } = (await req.json().catch(() => ({}))) as { id?: string; action?: 'ok' | 'delete' };
  if (!id || !action) return NextResponse.json({ ok: false }, { status: 400 });
  const sb = admin()!;
  if (action === 'ok') await sb.from('recipes').update({ hold: null, hold_note: null }).eq('id', id);
  else await sb.from('recipes').delete().eq('id', id);
  return NextResponse.json({ ok: true });
}
