// 관리자: 스킬 자동 검증 결과 보기·승인(딸깍 S)·버리기·새로 돌리기
import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/isadmin';
import { admin } from '@/lib/sbadmin';
import { readMeta, type SkillMeta } from '@/lib/skillmeta';

export const dynamic = 'force-dynamic';
const GH_REPO = 'seokj2/saenggakdaero';

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ ok: false }, { status: 403 });
  const { data } = await admin()!.from('skill_evals').select('*').order('created_at', { ascending: false }).limit(50);
  return NextResponse.json({ ok: true, rows: data || [], canRun: !!process.env.GH_DISPATCH_TOKEN, actions: `https://github.com/${GH_REPO}/actions/workflows/skill-eval.yml` });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ ok: false }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { id?: string; action?: string; repo?: string; task?: string };
  const sb = admin()!;
  if (b.action === 'run') {
    const t = process.env.GH_DISPATCH_TOKEN;
    if (!t) return NextResponse.json({ ok: false, error: 'GH_DISPATCH_TOKEN 없음' }, { status: 400 });
    const r = await fetch(`https://api.github.com/repos/${GH_REPO}/actions/workflows/skill-eval.yml/dispatches`, {
      method: 'POST', headers: { authorization: `Bearer ${t}`, accept: 'application/vnd.github+json', 'user-agent': 'ttalkkak' },
      body: JSON.stringify({ ref: 'main', inputs: { repo: b.repo || '', task: b.task || '0' } }),
    });
    return NextResponse.json({ ok: r.ok, status: r.status });
  }
  const { data: e } = await sb.from('skill_evals').select('*').eq('id', b.id || '').maybeSingle();
  if (!e) return NextResponse.json({ ok: false }, { status: 404 });
  if (b.action === 'reject') {
    await sb.from('skill_evals').update({ status: 'rejected' }).eq('id', e.id);
    return NextResponse.json({ ok: true });
  }
  if (b.action === 'approve') {
    const old = await readMeta(e.repo);
    const s = {
      task: e.task, kind: e.out,
      before: e.plain?.imgs?.desktop || '', after: e.skill?.imgs?.desktop || '',
      beforeM: e.plain?.imgs?.mobile || '', afterM: e.skill?.imgs?.mobile || '',
      beforeText: e.plain?.text?.slice(0, 3000), afterText: e.skill?.text?.slice(0, 3000),
      usage: { plain: e.plain?.usage, skill: e.skill?.usage }, judge: e.judge, evalId: e.id,
    };
    const meta: SkillMeta = { not: old?.not || [], use: old?.use, license: old?.license ?? null, pushed: old?.pushed ?? null, at: old?.at || 0, s };
    await sb.from('site_settings').upsert({ key: 'skillmeta:' + e.repo.toLowerCase(), value: meta }, { onConflict: 'key' });
    await sb.from('skill_evals').update({ status: 'approved' }).eq('id', e.id);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ ok: false }, { status: 400 });
}
