// 올린 ㄸㄲ 자동 품질 검사. prompts.chat(src/lib/ai/quality-check.ts, MIT License,
// Copyright (c) 2022-present Fatih Kadir Akin and contributors)의 방식을 딸깍에 맞게 바꿈:
// "영어 아님" 대신 홍보·광고성을 보고, 자동 삭제 대신 "검토 대기"로 숨김.
import { claude } from './claude';
import { admin } from './sbadmin';

export type Hold = 'SHORT' | 'GIBBERISH' | 'SPAM' | 'NOT_PROMPT';
export const HOLD_KO: Record<Hold, string> = { SHORT: '너무 짧음', GIBBERISH: '의미 없는 글', SPAM: '홍보·광고성', NOT_PROMPT: 'AI 지시가 아님' };

// 규칙으로 바로 알 수 있는 것
function rules(title: string, prompt: string): Hold | null {
  const t = prompt.trim();
  if (t.length < 15) return 'SHORT';
  // 글자 종류가 너무 적거나(ㅋㅋㅋㅋ, asdasd), 앞부분 단어가 거의 같은 말 반복이면
  if (new Set(t.replace(/\s/g, '')).size < 6) return 'GIBBERISH';
  const words = t.slice(0, 600).toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length >= 10 && new Set(words).size / words.length < 0.2) return 'GIBBERISH';
  const links = (t.match(/https?:\/\//g) || []).length + (title.match(/https?:\/\//g) || []).length;
  if (links >= 4 && links * 300 > t.length) return 'SPAM'; // 짧은 글에 링크가 몰려 있을 때만
  return null;
}

const SYSTEM = `너는 한국 AI 프롬프트 공유 사이트의 품질 검사기야. 올라온 글이 다음 중 하나에 "확실히" 해당하는지만 판단해.
- SPAM: 특정 서비스·제품·사이트로 유도하는 홍보나 광고가 주목적인 글 (링크·가격·가입 유도가 프롬프트보다 중심). 그냥 도구 이름이 나오는 건 홍보가 아님.
- GIBBERISH: 의미 없는 글자 나열.
- NOT_PROMPT: AI(대화·이미지·영상·음성·코딩 도구)에게 주는 지시가 아닌 글 (일기, 잡담, 질문 글 등).
매우 보수적으로 판단해. 애매하면 통과야. 잘못 숨기는 게 놓치는 것보다 나빠.
짧은 프롬프트, 반말, 초보적인 프롬프트, 영어 프롬프트는 문제가 아니야.
JSON 한 줄만 출력해: {"hold": null} 또는 {"hold": "SPAM"|"GIBBERISH"|"NOT_PROMPT", "why": "한 문장"}`;

export async function checkQuality(title: string, prompt: string): Promise<{ hold: Hold | null; why?: string }> {
  const r = rules(title, prompt);
  if (r) return { hold: r };
  const c = await claude(`제목: ${title.slice(0, 100)}\n<prompt>\n${prompt.slice(0, 4000)}\n</prompt>`, { model: 'claude-haiku-5-5', max: 200, system: SYSTEM });
  if (!c.ok) return { hold: null }; // 검사를 못 하면 통과
  try {
    const j = JSON.parse((c.text.match(/\{[\s\S]*\}/) || ['{}'])[0]) as { hold?: string; why?: string };
    const h = j.hold && ['SPAM', 'GIBBERISH', 'NOT_PROMPT'].includes(j.hold) ? (j.hold as Hold) : null;
    return { hold: h, why: j.why?.slice(0, 200) };
  } catch {
    return { hold: null };
  }
}

// 검사하고 걸리면 숨김. 결과를 돌려줌
export async function screen(id: string) {
  const sb = admin();
  if (!sb) return null;
  const { data } = await sb.from('recipes').select('title,prompt,kind').eq('id', id).maybeSingle();
  if (!data || data.kind !== 'recipe') return null;
  const q = await checkQuality(data.title, data.prompt);
  if (q.hold) await sb.from('recipes').update({ hold: q.hold, hold_note: q.why || null }).eq('id', id);
  return q;
}
