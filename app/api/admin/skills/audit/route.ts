// 관리자: skills.sh 외부 보안 검사 결과를 아직 없는 저장소에 붙임. 한 번에 조금씩, 화면에서 남은 게 없을 때까지 부름
import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/isadmin';
import { admin } from '@/lib/sbadmin';
import { auditMany, EXT_V, type Ext } from '@/lib/audits';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
type Has = { ext?: Ext };
const parse = (v: unknown) => { try { return (typeof v === 'string' ? JSON.parse(v) : v) as Record<string, unknown> & Has; } catch { return null; } };

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ ok: false }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { skip?: string[] };
  const skip = new Set((Array.isArray(b.skip) ? b.skip : []).map((x) => String(x).toLowerCase()));
  const sb = admin();
  if (!sb) return NextResponse.json({ ok: false }, { status: 500 });
  // 공개된 스킬은 site_settings, 대기 중인 후보는 skills_extra 에 저장
  const { data: live } = await sb.from('site_settings').select('key,value').like('key', 'skillmeta:%').limit(1000);
  const wait: { r: string; checks: unknown }[] = [];
  for (let o = 0; ; o += 1000) {
    const { data } = await sb.from('skills_extra').select('r,checks').eq('status', 'pending').order('id').range(o, o + 999);
    wait.push(...(data || []));
    if ((data || []).length < 1000) break;
  }
  const todo = [
    ...(live || []).map((x) => ({ repo: String(x.key).slice(10), live: true, ext: parse(x.value)?.ext })),
    ...wait.map((x) => ({ repo: String(x.r), live: false, ext: (x.checks as Has | null)?.ext })),
  ].filter((x) => x.ext?.v !== EXT_V && !skip.has(x.repo.toLowerCase()));
  const kind = new Map(todo.map((x) => [x.repo, x.live]));
  const tried = todo.slice(0, 40).map((x) => x.repo);
  try {
    const r = await auditMany(tried, async (repo, ext) => {
      // 저장 직전에 다시 읽어서, 그사이 다른 검사가 쓴 내용을 지우지 않음
      if (kind.get(repo)) {
        const k = 'skillmeta:' + repo;
        const { data } = await sb.from('site_settings').select('value').eq('key', k).single();
        const v = parse(data?.value);
        if (!v) throw new Error('읽기 실패');
        const { error } = await sb.from('site_settings').update({ value: { ...v, ext } }).eq('key', k);
        if (error) throw new Error(error.message);
      } else {
        const { data } = await sb.from('skills_extra').select('checks').eq('r', repo).single();
        const { error } = await sb.from('skills_extra').update({ checks: { ...((data?.checks as object) || {}), ext } }).eq('r', repo).eq('status', 'pending');
        if (error) throw new Error(error.message);
      }
    });
    return NextResponse.json({ ok: true, ...r, left: todo.length - r.n });
  } catch (e) { return NextResponse.json({ ok: false, error: String((e as Error).message).slice(0, 200) }, { status: 502 }); }
}

/** 공개된 스킬 중 외부 업체가 걸러낸 것 */
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ ok: false }, { status: 403 });
  const { data } = await admin()!.from('site_settings').select('key,value').like('key', 'skillmeta:%').limit(1000);
  const rows = (data || []).map((x) => { const v = parse(x.value); return { r: String(x.key).slice(10), ext: v?.ext, ai: v?.ai }; }).filter((x) => x.ext?.v === EXT_V);
  return NextResponse.json({ ok: true, rows });
}

/** 외부 업체 지적을 보고 괜찮다고 표시 */
export async function PATCH(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ ok: false }, { status: 403 });
  const r = String(((await req.json().catch(() => ({}))) as { r?: string }).r || '').toLowerCase();
  const sb = admin()!, key = 'skillmeta:' + r;
  const { data } = await sb.from('site_settings').select('value').eq('key', key).maybeSingle();
  const v = parse(data?.value);
  if (!v?.ext) return NextResponse.json({ ok: false }, { status: 404 });
  const { error } = await sb.from('site_settings').update({ value: { ...v, ext: { ...v.ext, ack: true } } }).eq('key', key);
  return NextResponse.json({ ok: !error });
}
