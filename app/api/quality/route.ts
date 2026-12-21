// 올린 직후 자동 품질 검사 (작성자 본인 요청만)
import { NextResponse } from 'next/server';
import { serverClient } from '@/lib/supabase';
import { HOLD_KO, screen } from '@/lib/quality';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function POST(req: Request) {
  const sb = await serverClient();
  const { data } = sb ? await sb.auth.getUser() : { data: { user: null } };
  const uid = data.user?.id;
  const { id } = (await req.json().catch(() => ({}))) as { id?: string };
  if (!sb || !uid || !id) return NextResponse.json({ ok: false }, { status: 400 });
  const { data: r } = await sb.from('recipes').select('author').eq('id', id).maybeSingle();
  if (r?.author !== uid) return NextResponse.json({ ok: false }, { status: 403 });
  const q = await screen(id);
  return NextResponse.json({ ok: true, hold: q?.hold ? HOLD_KO[q.hold] : null });
}
