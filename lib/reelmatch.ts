// 릴스(캡션·영상)를 보고 딸깍 안에서 제일 비슷한 ㄸㄲ을 고름. Gemini 사용.
import { OFFICIAL } from './seed';
import { allSkills } from './skills';
import type { Skill } from './seed';
import { SITE } from './site';

export type Match = {
  ai: boolean; // AI로 만든/AI 관련 릴스인지
  summary: string; // 릴스가 뭘 하는지 한 줄
  id: string | null; // 고른 ㄸㄲ id
  confidence: number; // 0~1
  via: 'caption' | 'video';
  title?: string;
  shows?: string; // 릴스가 실제로 보여주는 결과물
  reason?: string; // 고른 이유
  hook?: string; // 카드에 쓸 한 줄
  output?: string; // 릴스 결과물 종류 (image/video/text/automation/app/none)
  skillIntro?: boolean; // AI 스킬·도구 소개 릴스인지
  skills?: { id: string; r: string; ko: string }[]; // 맞는 딸깍 스킬 페이지
};

type Cand = { id: string; title: string; category: string; prompt: string; outcome?: string };

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
const MAX_VIDEO = 18 * 1024 * 1024; // inline 한도 안쪽
const MAX_UPLOAD = 150 * 1024 * 1024; // 이보다 크면 캡션만
export let lastError = ''; // 마지막 분석 실패 이유 (로그용)
const G = 'https://generativelanguage.googleapis.com';

/** 큰 영상은 Gemini 파일 API로 올리고 처리 끝날 때까지 기다림 */
async function uploadVideo(buf: Buffer, mime: string): Promise<string | null> {
  const key = process.env.GEMINI_API_KEY!;
  const start = await fetch(`${G}/upload/v1beta/files`, {
    method: 'POST',
    headers: { 'x-goog-api-key': key, 'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start', 'X-Goog-Upload-Header-Content-Length': String(buf.length), 'X-Goog-Upload-Header-Content-Type': mime, 'content-type': 'application/json' },
    body: JSON.stringify({ file: { display_name: 'reel' } }),
  });
  const url = start.headers.get('x-goog-upload-url');
  if (!url) { lastError = 'upload start ' + start.status; return null; }
  const up = await fetch(url, { method: 'POST', headers: { 'X-Goog-Upload-Command': 'upload, finalize', 'X-Goog-Upload-Offset': '0', 'content-length': String(buf.length) }, body: new Uint8Array(buf) });
  const f = (await up.json().catch(() => null))?.file as { name?: string; uri?: string; state?: string } | undefined;
  if (!f?.name || !f.uri) { lastError = 'upload ' + up.status; return null; }
  for (let i = 0; i < 30 && f.state !== 'ACTIVE'; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const g = await fetch(`${G}/v1beta/${f.name}`, { headers: { 'x-goog-api-key': key } }).then((r) => r.json()).catch(() => null);
    f.state = g?.state;
    if (f.state === 'FAILED') break;
  }
  if (f.state !== 'ACTIVE') { lastError = 'file ' + f.state; return null; }
  return f.uri;
}

export { admin } from './sbadmin';
import { admin } from './sbadmin';

export async function candidates(): Promise<Cand[]> {
  const out: Cand[] = OFFICIAL.map((r) => ({ id: r.id, title: r.title, category: r.category, prompt: r.prompt }));
  const sb = admin();
  if (sb) {
    const { data } = await sb.from('recipes').select('id,title,category,prompt').is('hold', null).order('created_at', { ascending: false }).limit(300);
    for (const r of (data as Cand[] | null) || []) out.push(r);
    const { data: oc } = await sb.from('ttkk_outcomes').select('id,outcome');
    const map = Object.fromEntries(((oc as { id: string; outcome: string }[] | null) || []).map((x) => [x.id, x.outcome]));
    for (const r of out) r.outcome = map[r.id];
  }
  return out;
}

const list = (c: Cand[]) =>
  c.map((r) => `- id=${r.id} | ${r.title} | 결과물: ${r.outcome || (r.prompt || '').replace(/\s+/g, ' ').slice(0, 160)}`).join('\n');

// 1단계: ㄸㄲ 목록 없이 릴스만 봄 (목록에 끌려가지 않게)
const SEE = (caption: string, withVideo: boolean) => `인스타 릴스나 게시글 하나를 분석해.${withVideo ? ' 영상이나 사진이 첨부돼 있어. 화면과 자막·음성·글자를 보고 판단해.' : ''}
- 캡션의 홍보 문구("댓글 남기면 DM", 해시태그, 계정 홍보)는 근거로 쓰지 마.
- 모든 문장 값은 한국어로 써.
- "skill_intro": Claude 스킬, Claude Code·Codex 같은 AI 에이전트용 스킬·플러그인·MCP·깃허브 도구를 소개하거나 추천하는 릴스면 true.
- "skill_names": 릴스에 나온 스킬·도구·깃허브 저장소 이름을 화면·자막·음성·캡션에서 그대로 적어. 없으면 빈 배열.
- "output"은 영상 화면에 AI로 만든 구체적인 결과물이 실제로 보일 때만 그 종류를 적어. 사람이 말로 팁·비교·후기·노하우를 설명하는 영상이면, AI 얘기를 하더라도 "none".

캡션:
"""${caption.slice(0, 2000)}"""

JSON 하나만: {"ai": AI 도구나 AI 결과물을 다루는 릴스면 true, "skill_intro": true 또는 false, "skill_names": ["이름", ...], "skill_what": "skill_intro면 소개된 스킬들이 하는 일 한 문장, 아니면 빈 문자열", "output": "image" | "video" | "text" | "automation" | "app" | "none", "shows": "output이 none이 아니면 화면에 나온 결과물의 모습 한 문장, none이면 빈 문자열", "summary": "릴스 내용 한 줄"}`;

// 스킬 소개 릴스: 딸깍 스킬 페이지 중 맞는 것 고르기
const SKILL_LIST = (SKILLS: Skill[]) => SKILLS.map((k) => `- id=${k.id} | ${k.r} | ${k.ko} | 들어있는 스킬: ${k.sk.map((x) => x[0]).slice(0, 12).join(', ')} | ${k.kw || ''}`).join('\n');
const PICK_SKILL = (SKILLS: Skill[], names: string[], what: string) => `AI 스킬 소개 사이트 "딸깍"의 매칭이야.
어떤 릴스가 소개한 스킬·도구 이름: ${names.length ? names.join(', ') : '(이름 안 나옴)'}
소개된 내용: ${what}

아래 딸깍 스킬 목록에서 릴스가 소개한 것과 "같은 스킬"을 골라. 최대 3개.
- 이름(저장소 이름, 들어있는 스킬 이름)이 같거나 분명히 같은 도구일 때만 골라.
- 이름이 안 나왔으면 고르지 마. 하는 일만 비슷한 건 다른 스킬이야.
- 없으면 빈 배열. 억지로 고르지 마.

스킬 목록:
${SKILL_LIST(SKILLS)}

JSON 하나만: {"ids": ["id", ...], "reason": "이유 한 줄"}`;

// 2단계: 1단계 설명과 ㄸㄲ 결과물 설명만 비교 (글만)
const PICK = (c: Cand[], output: string, shows: string) => `AI 프롬프트 사이트 "딸깍"의 매칭이야.
어떤 릴스가 보여준 결과물: [${output}] ${shows}

아래 ㄸㄲ 중, 이 릴스를 본 사람이 그대로 쓰면 "거의 같은 결과물"이 나오는 것을 골라.
- 결과물의 종류(이미지/영상/글/자동화/앱)가 다르면 절대 고르지 마.
- 같은 종류여도 만들어지는 내용이 다르면 고르지 마. (예: 3D 콩트 영상 ≠ 뉴스 미니어처 영상)
- 애매하면 null. 억지로 고르면 안 돼.

ㄸㄲ 목록:
${list(c)}

JSON 하나만: {"id": "고른 id 또는 null", "confidence": 0~1, "reason": "이유 한 줄", "hook": "고른 게 있으면 그 ㄸㄲ으로 뭘 만들 수 있는지 25자 안쪽 한 문장 (예: \\"내 사진으로 이런 3D 콩트 영상 만들기\\"), 없으면 빈 문자열"}`;

async function gemini(parts: unknown[], model = MODEL): Promise<Record<string, unknown> | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) { lastError = 'no key'; return null; }
  let r: Response | null = null;
  for (let i = 0; i < 2; i++) {
    r = await fetch(`${G}/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }),
    });
    if (r.ok || (r.status !== 429 && r.status < 500)) break;
    await new Promise((x) => setTimeout(x, 3000));
  }
  if (!r?.ok) { lastError = `gemini ${r?.status} ${(await r?.text().catch(() => ''))?.slice(0, 200)}`; return null; }
  const j = await r.json();
  const text: string = j?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || '';
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    const why = j?.candidates?.[0]?.finishReason || j?.promptFeedback?.blockReason || '';
    lastError = `bad json ${why} ${text.slice(0, 120)}`;
    return null;
  }
}

export async function matchReel(caption: string, videoUrl?: string): Promise<Match | null> {
  const c = await candidates();
  const ids = new Set(c.map((x) => x.id));

  const decide = async (seen: Record<string, unknown> | null, via: Match['via']): Promise<Match | null> => {
    if (!seen) return null;
    const output = String(seen.output || 'none');
    const shows = String(seen.shows || '').slice(0, 200);
    const base: Match = { ai: !!seen.ai, output, shows, summary: String(seen.summary || '').slice(0, 200), id: null, confidence: 0, via, reason: '', hook: '', skillIntro: false };
    if (seen.skill_intro) {
      const names = (Array.isArray(seen.skill_names) ? seen.skill_names : []).map(String).slice(0, 10);
      const SKILLS = await allSkills();
      const p = await gemini([{ text: PICK_SKILL(SKILLS, names, String(seen.skill_what || base.summary)) }]);
      if (!p) return null;
      const ids = (Array.isArray(p.ids) ? p.ids : []).map(String);
      // 이름이 실제로 겹치는 스킬만 남김 (하는 일만 비슷한 걸 억지로 고르는 것 방지)
      const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9가-힣]/g, '');
      const said = names.map(norm).filter((s) => s.length >= 3);
      const same = (k: Skill) => {
        const own = [k.r, k.r.split('/')[1], ...k.sk.map((x) => x[0])].map(norm).filter((s) => s.length >= 3);
        return said.some((s) => own.some((o) => o === s || (o.length >= 5 && s.includes(o)) || (s.length >= 5 && o.includes(s))));
      };
      const skills = SKILLS.filter((k) => ids.includes(k.id) && same(k)).slice(0, 3).map((k) => ({ id: k.id, r: k.r, ko: k.ko }));
      return { ...base, ai: true, skillIntro: true, skills, reason: String(p.reason || '').slice(0, 300) };
    }
    if (!base.ai || output === 'none' || !shows) return { ...base, reason: '결과물이 나오지 않는 릴스' };
    const p = await gemini([{ text: PICK(c, output, shows) }]);
    if (!p) return null;
    const id = typeof p.id === 'string' && ids.has(p.id) ? p.id : null;
    return {
      ...base,
      id,
      title: c.find((x) => x.id === id)?.title,
      confidence: Math.max(0, Math.min(1, Number(p.confidence) || 0)),
      reason: String(p.reason || '').slice(0, 300),
      hook: String(p.hook || '').slice(0, 60),
    };
  };

  lastError = '';
  const part = await videoPart(videoUrl);
  if (part) {
    const m = await decide(await gemini([part, { text: SEE(caption, true) }]), 'video');
    if (m) return m;
  }
  if (caption.trim().length < 10) { lastError ||= 'no caption'; return null; }
  return decide(await gemini([{ text: SEE(caption, false) }]), 'caption');
}

export function replyText(m: Match | null): string {
  if (!m) return '지금은 분석이 잠깐 안 돼요. 조금 뒤에 다시 보내주세요.';
  if (m.skillIntro)
    return m.skills?.length
      ? '릴스에 나온 스킬이에요\n' + m.skills.map((k) => `${k.r}\n${SITE}/skills/${k.id}`).join('\n')
      : `릴스에 나온 스킬은 아직 딸깍에 없어요. 스킬 순위에서 비슷한 걸 찾아보세요.\n${SITE}/skills`;
  if (!m.ai) return 'AI로 만든 릴스를 보내주시면 딸깍에서 비슷한 ㄸㄲ을 찾아드려요.';
  if (m.output === 'none') return '설명 위주 릴스라 따라 할 결과물을 못 찾았어요. AI로 만든 결과물이 나오는 릴스를 보내주세요.';
  if (matched(m)) return `이거랑 비슷한 ㄸㄲ이에요\n${m.title ? m.title + '\n' : ''}${SITE}/r/${m.id}`;
  return `아직 딱 맞는 ㄸㄲ이 없어요. 직접 해보고 된 프롬프트를 딸깍에 올려주세요.\n${SITE}/upload`;
}

const matched = (m: Match) => !!m.id && m.confidence >= (m.via === 'video' ? 0.75 : 0.85);

// 링크 대신 버튼 카드로 보내는 메시지. 실패하면 replyText로 대신 보냄.
export function replyCard(m: Match | null, img?: string): object | null {
  if (m?.skillIntro) {
    if (!m.skills?.length)
      return {
        attachment: { type: 'template', payload: { template_type: 'button', text: '릴스에 나온 스킬은 아직 딸깍에 없어요. 스킬 순위에서 비슷한 걸 찾아보세요.', buttons: [{ type: 'web_url', url: `${SITE}/skills`, title: '스킬 순위' }] } },
      };
    return {
      attachment: {
        type: 'template',
        payload: {
          template_type: 'generic',
          elements: m.skills.map((k) => ({
            title: k.r.slice(0, 80),
            subtitle: k.ko.slice(0, 80),
            default_action: { type: 'web_url', url: `${SITE}/skills/${k.id}` },
            buttons: [{ type: 'web_url', url: `${SITE}/skills/${k.id}`, title: '스킬 보기' }],
          })),
        },
      },
    };
  }
  if (!m || !m.ai || m.output === 'none') return null;
  if (matched(m))
    return {
      attachment: {
        type: 'template',
        payload: {
          template_type: 'generic',
          elements: [
            {
              title: (m.title || '비슷한 ㄸㄲ').slice(0, 80),
              subtitle: (m.hook || '이거랑 비슷한 ㄸㄲ이에요').slice(0, 80),
              ...(img ? { image_url: img } : {}),
              default_action: { type: 'web_url', url: `${SITE}/r/${m.id}` },
              buttons: [{ type: 'web_url', url: `${SITE}/r/${m.id}#try`, title: 'ㄸㄲ!' }],
            },
          ],
        },
      },
    };
  return {
    attachment: {
      type: 'template',
      payload: {
        template_type: 'button',
        text: '아직 딱 맞는 ㄸㄲ이 없어요. 직접 해보고 된 프롬프트를 딸깍에 올려주세요.',
        buttons: [{ type: 'web_url', url: `${SITE}/upload`, title: 'ㄸㄲ 올리기' }],
      },
    },
  };
}

// 인스타·페이스북 파일 서버만 열고, 넘겨주는 주소도 매번 다시 확인함 (내부 주소로 새는 것 방지)
export const metaHost = (u: string) => {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' && !x.port && !x.username && /(^|\.)(fbcdn\.net|cdninstagram\.com|fbsbx\.com|instagram\.com)$/.test(x.hostname);
  } catch { return false; }
};
async function fetchMeta(url: string) {
  for (let i = 0, u = url; i < 4; i++) {
    if (!metaHost(u)) { lastError = 'video host blocked ' + u.slice(0, 60); return null; }
    const r = await fetch(u, { redirect: 'manual' });
    const to = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null;
    if (!to) return r;
    u = new URL(to, u).href;
  }
  return null;
}

/** 릴스 영상·사진을 Gemini에 넣을 형태로 (작으면 그대로, 크면 파일 API) */
async function videoPart(url?: string): Promise<unknown | null> {
  if (!url) return null;
  try {
    const v = await fetchMeta(url);
    if (!v) return null;
    const len = Number(v.headers.get('content-length') || 0);
    if (!v.ok) { lastError = 'video ' + v.status; return null; }
    if (len > MAX_UPLOAD) { lastError = 'video too big ' + len; return null; }
    const buf = Buffer.from(await v.arrayBuffer());
    const mime = (v.headers.get('content-type') || 'video/mp4').split(';')[0];
    if (buf.length <= MAX_VIDEO) return { inline_data: { mime_type: mime, data: buf.toString('base64') } };
    if (buf.length <= MAX_UPLOAD) {
      const uri = await uploadVideo(buf, mime);
      if (uri) return { file_data: { mime_type: mime, file_uri: uri } };
    }
  } catch (e) {
    lastError = 'video fetch ' + String(e).slice(0, 100);
  }
  return null;
}

const DEEP = (caption: string) => `이 인스타 릴스를 "보고 똑같이 따라 하고 싶은 사람"을 위해 아주 자세히 정리해. 화면 글자, 자막, 음성, 화면에 보이는 앱·사이트·버튼 이름을 빠짐없이 봐. 영상에 없는 걸 지어내지 마. 모르면 "모름".
캡션: ${caption.slice(0, 1500) || '(없음)'}

JSON으로만 답해. 모든 문장 값은 한국어로.
{"kind": "결과물(AI로 만든 이미지·영상·글 등을 보여줌) 또는 방법(무언가 하는 법을 설명)",
 "goal": "보는 사람이 이걸로 얻고 싶은 것 한 문장",
 "result": "최종 결과물이 어떻게 생겼는지 구체적으로 (스타일, 구도, 색감, 길이, 비율 등)",
 "narration": "자막·음성 내용을 시간 순서대로 빠짐없이",
 "steps": [{"do": "할 일", "tool": "쓰는 도구", "detail": "버튼 이름·설정값·입력한 글 등 화면에 보인 그대로"}],
 "tools": [{"name": "도구 이름", "why": "어디에 쓰는지", "paid": "무료|유료|일부 유료|모름", "account": "가입·로그인 필요 여부"}],
 "prompts_shown": ["화면에 보인 프롬프트·명령어를 글자 그대로"],
 "claims": ["릴스가 약속하는 것 (예: 클릭 한 번이면 된다)"],
 "gaps": ["영상에는 안 나오지만 실제로 하려면 필요한 것"],
 "creator": "만든 사람 계정 (보이면)"}`;

const DEEP_MODELS = [process.env.GEMINI_DEEP_MODEL, 'gemini-3.1-pro', MODEL].filter(Boolean) as string[];

/** 검증용 자세한 분석. 영상 주소는 금방 만료되니 받자마자 돌림 */
export async function deepReel(caption: string, videoUrl?: string): Promise<Record<string, unknown> | null> {
  lastError = '';
  const part = await videoPart(videoUrl);
  const parts = part ? [part, { text: DEEP(caption) }] : [{ text: DEEP(caption) }];
  for (const m of DEEP_MODELS) {
    const r = await gemini(parts, m);
    if (r) return { ...r, model: m, via: part ? 'video' : 'caption', at: new Date().toISOString() };
    if (!/gemini (400|404|429)/.test(lastError)) break;
  }
  return null;
}
