// 관리자: 스킬 후보·수정
import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/isadmin';
import { admin } from '@/lib/sbadmin';
import { dbSkills } from '@/lib/skills';
import { SKILLS, skillCat } from '@/lib/seed';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ ok: false }, { status: 403 });
  const r = new URL(req.url).searchParams.get('r');
  const rows = await dbSkills();
  if (r) {
    // 한 스킬 고치기: DB에 있으면 그것, 없으면 처음 목록(seed) 내용
    const d = rows.find((x) => x.r.toLowerCase() === r.toLowerCase());
    const s = SKILLS.find((x) => x.r.toLowerCase() === r.toLowerCase());
    return NextResponse.json({ ok: true, row: d || (s ? { ...s, status: 'live', source: 'seed' } : null) });
  }
  return NextResponse.json({ ok: true, rows: rows.filter((x) => !(x.status === 'rejected' && (x.checks as { why?: string } | undefined)?.why)) });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ ok: false }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { row?: Record<string, unknown>; status?: string };
  const row = b.row;
  if (!row?.r || !row.id) return NextResponse.json({ ok: false }, { status: 400 });
  const sb = admin()!;
  const cat = skillCat({ cat: String(row.cat || ''), ko: String(row.ko || ''), kw: String(row.kw || '') });
  const status = ['live', 'pending', 'rejected'].includes(String(b.status)) ? b.status : 'live';
  const { error } = await sb.from('skills_extra').upsert({
    id: String(row.id), r: String(row.r), ko: String(row.ko || '').slice(0, 60), about: String(row.about || '').slice(0, 400),
    use: (Array.isArray(row.use) ? row.use : []).map(String).filter(Boolean).slice(0, 3), need: String(row.need || '').slice(0, 120),
    cat, kw: String(row.kw || '').slice(0, 200), st: Number(row.st) || 0,
    sk: Array.isArray(row.sk) ? row.sk : [], status, source: String(row.source || 'admin'), updated_at: new Date().toISOString(),
  }, { onConflict: 'r' });
  return NextResponse.json({ ok: !error, error: error?.message });
}
