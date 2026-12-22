// 작업 기록용 깃허브 조회. 브라우저에서 직접 읽으면 시간당 60번 한도에 걸려 서버가 토큰으로 대신 읽음 (정해진 주소만)
import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/isadmin';

export const dynamic = 'force-dynamic';
const SHA = '[0-9a-f]{40}';
const OK = new RegExp(`^/(commits\\?per_page=30|pulls\\?state=open&sort=updated&direction=desc&per_page=10|git/matching-refs/heads/work/|compare/(main|${SHA})\\.\\.\\.${SHA}|pulls/\\d{1,6}/files\\?per_page=100)$`);

export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ ok: false }, { status: 403 });
  const path = new URL(req.url).searchParams.get('path') || '';
  if (!OK.test(path)) return NextResponse.json({ ok: false }, { status: 400 });
  const headers: Record<string, string> = { accept: 'application/vnd.github+json', 'user-agent': 'ttalkkak' };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const r = await fetch('https://api.github.com/repos/seokj2/ttalkkak' + path, { headers, cache: 'no-store', signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!r?.ok) return NextResponse.json({ ok: false }, { status: 502 });
  return new NextResponse(await r.text(), { headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store', 'x-left': r.headers.get('x-ratelimit-remaining') || '' } });
}
