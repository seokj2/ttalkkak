// 관리자용: 최근 인스타 DM 처리 기록
import { NextResponse } from 'next/server';
import { serverClient } from '@/lib/supabase';
import { admin, TRACE } from '@/lib/reelmatch';

export const dynamic = 'force-dynamic';

export async function GET() {
  const sb = await serverClient();
  const { data } = sb ? await sb.auth.getUser() : { data: { user: null } };
  const uid = data.user?.id;
  if (!sb || !uid) return NextResponse.json({ ok: false }, { status: 401 });
  const { data: p } = await sb.from('profiles').select('is_admin').eq('id', uid).maybeSingle();
  if (!p?.is_admin) return NextResponse.json({ ok: false }, { status: 403 });
  const a = admin()!;
  const { data: log } = await a.from('ig_dm_log').select('id,created_at,sender,reel_id,analyzed,matched,send_error').order('id', { ascending: false }).limit(50);
  const ids = [...new Set((log || []).map((x) => x.reel_id).filter(Boolean))];
  const { data: reels } = ids.length ? await a.from('ig_reels').select('reel_id,caption,result').in('reel_id', ids) : { data: [] };
  const byReel = Object.fromEntries((reels || []).map((r) => [r.reel_id, r]));
  const rows = (log || []).map((l) => {
    const r = l.reel_id ? byReel[l.reel_id] : null;
    const [err, trace = ''] = String(l.send_error || '').split(TRACE);
    const m = (r?.result || {}) as { pending?: boolean; summary?: string; reason?: string; apps?: { name: string; what: string }[]; title?: string; skills?: { r: string }[]; similar?: boolean; via?: string; skillIntro?: boolean; output?: string };
    return {
      id: l.id,
      at: l.created_at,
      who: String(l.sender || '').slice(-4),
      kind: err === 'human' ? 'human' : err === 'hint' ? 'hint' : l.reel_id ? 'reel' : 'text',
      result: m.pending ? '뮤즈가 읽기를 기다리는 중' : m.apps?.length ? '앱·도구: ' + m.apps.map((x) => x.name || x.what).join(', ') : m.skillIntro ? (m.skills?.length ? (m.similar ? '비슷한 스킬: ' : '스킬: ') + m.skills.map((k) => k.r).join(', ') : '스킬 (딸깍에 없음)') : l.matched ? 'ㄸㄲ: ' + (m.title || l.matched) : m.output === 'none' ? '설명 위주' : r ? '맞는 것 없음' : '',
      summary: m.summary || '',
      reason: [m.via === 'caption' ? '영상을 못 받아 캡션만 봄' : '', m.reason].filter(Boolean).join(' / '),
      err: ['human', 'hint'].includes(err) ? '' : err,
      trace,
    };
  });
  return NextResponse.json({ ok: true, rows });
}
