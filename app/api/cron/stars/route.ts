import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { allSkills } from '@/lib/skills';

export const maxDuration = 300;

// Vercel 크론이 하루 한 번 부름. GitHub 별 수를 가져와 저장해요.
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`)
    return NextResponse.json({ ok: false }, { status: 401 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ ok: false, error: 'supabase env missing' }, { status: 500 });
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const headers: Record<string, string> = { accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const day = new Date().toISOString().slice(0, 10);
  const SKILLS = await allSkills();
  const rows: { repo: string; stars: number }[] = [];
  // 몇백 개라 열 개씩 같이
  for (let i = 0; i < SKILLS.length; i += 10) await Promise.all(SKILLS.slice(i, i + 10).map(async (s) => {
    const r = await fetch(`https://api.github.com/repos/${s.r}`, { headers, cache: 'no-store' }).catch(() => null);
    if (!r?.ok) return;
    const j = await r.json();
    if (typeof j.stargazers_count === 'number') rows.push({ repo: s.r, stars: j.stargazers_count });
  }));
  if (rows.length) {
    await sb.from('skill_stars').upsert(rows.map((r) => ({ ...r, updated_at: new Date().toISOString() })));
    await sb.from('skill_stars_daily').upsert(rows.map((r) => ({ ...r, day })));
  }
  return NextResponse.json({ ok: true, updated: rows.length, of: SKILLS.length });
}
