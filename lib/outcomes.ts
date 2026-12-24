// ㄸㄲ마다 "이걸 쓰면 결과물이 뭐가 나오는지"를 미리 만들어 저장. 릴스 매칭은 이걸 기준으로 비교함.
import { OFFICIAL, recipeCat } from './seed';
import { SITE } from './site';
import type { Media } from './seed';
import { okMedia } from './db';
import { admin } from './reelmatch';

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
const MAX_IMG = 4 * 1024 * 1024;

type R = { id: string; title: string; category: string; prompt: string; medias: Media[] };

async function all(): Promise<R[]> {
  const out: R[] = OFFICIAL.map((r) => ({ id: r.id, title: r.title, category: r.category, prompt: r.prompt, medias: r.medias }));
  const sb = admin();
  if (sb) {
    const { data } = await sb.from('recipes').select('id,title,category,prompt,medias').is('hold', null).order('created_at', { ascending: false }).limit(300);
    for (const r of (data as R[] | null) || []) out.push({ ...r, category: recipeCat(r.category, r.prompt), medias: Array.isArray(r.medias) ? r.medias : [] });
  }
  return out;
}

export async function outcomeMap(): Promise<Record<string, string>> {
  const sb = admin();
  if (!sb) return {};
  const { data } = await sb.from('ttkk_outcomes').select('id,outcome');
  return Object.fromEntries(((data as { id: string; outcome: string }[] | null) || []).map((x) => [x.id, x.outcome]));
}

async function image(m: Media[]): Promise<{ mime: string; data: string } | null> {
  const src = m.find((x) => !x.video)?.src || m.find((x) => x.poster)?.poster;
  if (!src) return null;
  try {
    // 회원이 저장한 주소라서 우리 저장소·우리 사이트 파일만 열고, 다른 주소로 넘기는 것도 막음 (SSRF 방지)
    const ours = src.startsWith('/') && !src.startsWith('//') ? SITE + src : okMedia({ src }) && !src.includes('..') ? src : null;
    if (!ours) return null;
    const r = await fetch(ours, { redirect: 'error' });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    const mime = (r.headers.get('content-type') || '').split(';')[0];
    return buf.length <= MAX_IMG && mime.startsWith('image/') ? { mime, data: buf.toString('base64') } : null;
  } catch {
    return null;
  }
}

export async function describe(r: R): Promise<string | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const img = await image(r.medias);
  const ask = `AI 프롬프트 공유 사이트의 프롬프트 하나야.${img ? ' 첨부 이미지는 이 프롬프트로 실제로 만든 결과물 예시야.' : ''}
이 프롬프트를 AI에 넣으면 "어떤 결과물"이 나오는지 한국어 두 문장으로 적어.
- 첫 문장: 결과물의 형태와 모습 (예: "내 사진 속 인물을 3D 애니메이션 캐릭터로 바꾼 짧은 콩트 영상")
- 둘째 문장: 무엇을 넣어야 하고 어떤 AI·도구를 쓰는지 (예: "인물 사진 한 장이 필요하고, 이미지 생성 후 영상 AI로 움직임")
- 홍보 문구, "~할 수 있어요" 같은 말투 없이 사실만.

제목: ${r.title}
분류: ${r.category}
프롬프트:
"""${(r.prompt || '').slice(0, 6000)}"""

JSON 하나만: {"outcome": "두 문장"}`;
  const parts: unknown[] = [{ text: ask }];
  if (img) parts.unshift({ inline_data: { mime_type: img.mime, data: img.data } });
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }),
  });
  if (!res.ok) return null;
  const j = await res.json();
  const text: string = j?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || '';
  try {
    const o = JSON.parse(text);
    return String(o.outcome || '').trim().slice(0, 400) || null;
  } catch {
    return null;
  }
}

/** 설명이 없는 ㄸㄲ을 limit개까지 채움. 채운 개수와 남은 개수를 돌려줌 */
export async function fillMissing(limit = 10, redo = false) {
  const sb = admin();
  if (!sb) return { done: 0, left: -1 };
  const have = redo ? {} : await outcomeMap();
  const todo = (await all()).filter((r) => !have[r.id]);
  let done = 0;
  for (const r of todo.slice(0, limit)) {
    const o = await describe(r);
    if (o) {
      await sb.from('ttkk_outcomes').upsert({ id: r.id, outcome: o, updated_at: new Date().toISOString() });
      done++;
    }
  }
  return { done, left: Math.max(0, todo.length - done) };
}
