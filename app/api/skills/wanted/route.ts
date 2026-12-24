// GitHub Actions skill-want 가 씀. GET: 검사할 저장소 이름, POST: 검사가 끝났으니 외부 검사와 공개를 이어서 함
// POST 는 매일 도는 크론과 같은 일만 하고(기준을 바꿀 수 없음), 10분에 한 번만 됨
import { NextResponse } from 'next/server';
import { admin } from '@/lib/sbadmin';
import { publishWant, toCheck } from '@/lib/want';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function GET() {
  try { return NextResponse.json({ repos: await toCheck() }); } catch { return NextResponse.json({ repos: [] }, { status: 500 }); }
}

export async function POST() {
  const sb = admin();
  if (!sb) return NextResponse.json({ ok: false }, { status: 500 });
  const { data } = await sb.from('site_settings').select('value').eq('key', 'wantrun').maybeSingle();
  if (Date.now() - Number((data?.value as { at?: number } | null)?.at || 0) < 10 * 60_000) return NextResponse.json({ ok: false }, { status: 429 });
  await sb.from('site_settings').upsert({ key: 'wantrun', value: { at: Date.now() } });
  try { return NextResponse.json({ ok: true, live: await publishWant(sb) }); } catch (e) { console.error('want', e); return NextResponse.json({ ok: false }, { status: 500 }); }
}
