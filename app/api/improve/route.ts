// 올리기 화면의 "AI로 다듬기": 회원이 붙여넣은 프롬프트를 더 잘 되게 고쳐줌 (prompts.chat의 improve-prompt를 참고)
import { NextResponse } from 'next/server';
import { serverClient } from '@/lib/supabase';
import { claude } from '@/lib/claude';
import { OFFICIAL } from '@/lib/seed';
import { similarity } from '@/lib/vars';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const used = new Map<string, { day: string; n: number }>();
const PER_DAY = 10;

const SYSTEM = `너는 한국 사용자를 위해 AI 프롬프트를 다듬는 편집자야.
- 원래 목적과 결과물은 그대로 두고, 같은 결과가 더 확실하게 나오도록만 고쳐.
- 결과물의 형식·분량·말투·꼭 지킬 점을 분명히 적어. 모호한 표현은 구체적인 기준으로 바꿔.
- 사용자가 매번 바꿔야 할 부분은 {{이름}} 형태의 빈칸으로 남겨 (예: {{주제}}, {{내 이름}}).
- 한국어로 쓰고, 원래 프롬프트가 영어면 한국어로 옮기되 모델 이름·도구 이름은 그대로 둬.
- 거절을 피하려는 꼼수나 우회 문구는 넣지 마.
- 설명 없이 고친 프롬프트만 출력해.`;

export async function POST(req: Request) {
  const sb = await serverClient();
  const { data } = sb ? await sb.auth.getUser() : { data: { user: null } };
  const uid = data.user?.id;
  if (!uid) return NextResponse.json({ ok: false, error: '로그인이 필요해요.' }, { status: 401 });
  const day = new Date().toISOString().slice(0, 10);
  const u = used.get(uid);
  const n = u?.day === day ? u.n : 0;
  if (n >= PER_DAY) return NextResponse.json({ ok: false, error: '오늘은 여기까지 다듬을 수 있어요.' }, { status: 429 });
  const b = (await req.json().catch(() => ({}))) as { prompt?: string };
  const p = String(b.prompt || '').trim().slice(0, 4000);
  if (p.length < 10) return NextResponse.json({ ok: false, error: '프롬프트를 조금 더 적어주세요.' }, { status: 400 });
  used.set(uid, { day, n: n + 1 });
  // 딸깍이 직접 써보고 올린 공식 ㄸㄲ 중 비슷한 것을 참고 자료로 (prompts.chat의 inspirations 방식)
  const refs = OFFICIAL.filter((x) => x.prompt).map((x) => ({ x, s: similarity(p, x.prompt) })).filter((r) => r.s >= 0.08).sort((a, b) => b.s - a.s).slice(0, 2);
  const ctx = refs.length ? '\n\n참고: 딸깍이 직접 써보고 검증한 비슷한 프롬프트예요. 구조와 기준을 쓰는 방식만 참고하고 내용은 베끼지 마.\n' + refs.map((r) => `<ref title="${r.x.title}">\n${r.x.prompt.slice(0, 1500)}\n</ref>`).join('\n') : '';
  const r = await claude(`다듬을 프롬프트:\n<prompt>\n${p}\n</prompt>${ctx}`, { model: 'claude-sonnet-5-5', max: 3000, system: SYSTEM });
  if (!r.ok) return NextResponse.json({ ok: false, error: '지금은 다듬을 수 없어요.' }, { status: 503 });
  return NextResponse.json({ ok: true, refs: refs.map((r) => ({ id: r.x.id, title: r.x.title })), prompt: r.text.replace(/^<prompt>\s*|\s*<\/prompt>$/g, '').trim().slice(0, 4000) });
}
