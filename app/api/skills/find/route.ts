import { NextResponse } from 'next/server';
import { smartFind } from '@/lib/find';
import { allSkills } from '@/lib/skills';
import { starData } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const used = new Map<string, { day: string; n: number }>();
const PER_DAY = 20;

export async function POST(req: Request) {
  const q = String(((await req.json().catch(() => ({}))) as { q?: unknown }).q || '').trim().slice(0, 200);
  if (q.length < 2) return NextResponse.json({ ok: false }, { status: 400 });
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'x';
  const day = new Date().toISOString().slice(0, 10);
  const u = used.get(ip);
  const n = u?.day === day ? u.n : 0;
  if (n >= PER_DAY) return NextResponse.json({ ok: false, limit: true }, { status: 429 });
  if (used.size > 5000) used.clear();
  used.set(ip, { day, n: n + 1 });
  const [skills, sd] = await Promise.all([allSkills(), starData()]);
  return NextResponse.json({ ok: true, ...(await smartFind(q, skills, sd.stars)) });
}
