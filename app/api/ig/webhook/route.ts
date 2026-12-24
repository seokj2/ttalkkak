// 인스타 DM 웹훅: 릴스를 공유받으면 비슷한 ㄸㄲ 링크로 답장.
// 필요한 환경변수: IG_VERIFY_TOKEN, IG_APP_SECRET, IG_ACCESS_TOKEN, GEMINI_API_KEY, SUPABASE_SERVICE_ROLE_KEY
import { createHmac, timingSafeEqual } from 'crypto';
import { after, NextResponse } from 'next/server';
import { admin, candidates, deepReel, FIRST_ONLY, lastError, matchReel, metaHost, missingText, NEED_VIDEO, NOT_SKILL, refresh, settle, replyCard, replyText, SIMILAR, similarText, traceText, UNREAD, VERSION, type Match } from '@/lib/reelmatch';
import { SITE } from '@/lib/site';
import { send } from '@/lib/igsend';
import { answer, canQueue, enqueue, igLink, QUEUED, saveReel } from '@/lib/reelqueue';
import { getRecipe } from '@/lib/db';
import { fillMissing } from '@/lib/outcomes';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const PER_USER_DAY = 5;
// 운영자·테스트 계정은 하루 한도 없음 (인스타 사용자 ID, 쉼표로 구분)
const NO_LIMIT = (process.env.IG_NO_LIMIT_SENDERS || '1679362250550695').split(',').map((x) => x.trim());
const ALL_DAY = 200;
const GRAPH = 'https://graph.instagram.com/v24.0';

// 메타의 주소 확인
export async function GET(req: Request) {
  const u = new URL(req.url);
  const ok = u.searchParams.get('hub.mode') === 'subscribe' && !!process.env.IG_VERIFY_TOKEN && u.searchParams.get('hub.verify_token') === process.env.IG_VERIFY_TOKEN;
  return ok ? new NextResponse(u.searchParams.get('hub.challenge') || '', { status: 200 }) : new NextResponse('forbidden', { status: 403 });
}

function signed(raw: string, sig: string | null) {
  // 메타 앱 시크릿 / 인스타 앱 시크릿 중 맞는 쪽으로 확인
  const secrets = [process.env.IG_APP_SECRET, process.env.META_APP_SECRET].filter((x): x is string => !!x);
  if (!secrets.length || !sig?.startsWith('sha256=')) return false;
  const got = Buffer.from(sig);
  return secrets.some((secret) => {
    const want = Buffer.from('sha256=' + createHmac('sha256', secret).update(raw).digest('hex'));
    return want.length === got.length && timingSafeEqual(want, got);
  });
}

type Att = { type?: string; payload?: { url?: string; title?: string; reel_video_id?: string; id?: string | number } };
type Msg = { sender?: { id?: string }; recipient?: { id?: string }; postback?: { payload?: string; title?: string }; message?: { mid?: string; is_echo?: boolean; text?: string; attachments?: Att[] } };

// DM 첫 화면 버튼. 인스턴스마다 한 번 등록 (같은 값이면 그대로 덮어씀)
const ICE = [
  { question: '릴스로 프롬프트 찾기', payload: 'HOW' },
  { question: '오늘의 ㄸㄲ', payload: 'TODAY' },
  { question: '딸깍 사이트 가기', payload: 'SITE' },
];
let iceDone = false;
async function ensureIce(me?: string) {
  const token = process.env.IG_ACCESS_TOKEN;
  if (iceDone || !token || !me) return;
  const body = JSON.stringify({ platform: 'instagram', ice_breakers: [{ locale: 'default', call_to_actions: ICE }] });
  for (const host of ['https://graph.facebook.com/v24.0', GRAPH]) {
    try {
      const r = await fetch(`${host}/${me}/messenger_profile`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body });
      if (r.ok) { iceDone = true; return; }
      console.error('ice breakers', host, r.status, (await r.text()).slice(0, 300));
    } catch (e) {
      console.error('ice breakers', host, String(e).slice(0, 100));
    }
  }
}

const card = (title: string, subtitle: string, url: string, button: string) => ({
  attachment: { type: 'template', payload: { template_type: 'generic', elements: [{ title: title.slice(0, 80), subtitle, buttons: [{ type: 'web_url', url, title: button }] }] } },
});

// 공식 계정 게시물 중 캡션에 /r/<id> 가 적힌 것: ㄸㄲ id → 게시물 id (10분 캐시)
let posts: { at: number; map: Record<string, string> } = { at: 0, map: {} };
async function officialPost(id: string, me?: string): Promise<string | null> {
  const token = process.env.IG_ACCESS_TOKEN;
  if (!token || !me) return null;
  if (Date.now() - posts.at > 6e5) {
    const map: Record<string, string> = {};
    try {
      const r = await fetch(`https://graph.facebook.com/v24.0/${me}/media?fields=id,caption&limit=100`, { headers: { authorization: `Bearer ${token}` } });
      const j = (await r.json()) as { data?: { id: string; caption?: string }[] };
      // 최신 글이 먼저 오므로, 같은 ㄸㄲ이 여러 번 올라오면 최신 것 사용
      for (const p of j.data || []) for (const x of (p.caption || '').matchAll(/\/r\/([\w-]+)/g)) map[x[1]] ??= p.id;
      posts = { at: Date.now(), map };
    } catch {
      return null;
    }
  }
  return posts.map[id] || null;
}

async function postback(from: string, payload: string, me?: string) {
  if (payload === 'HOW') return send(from, '보고 따라 하고 싶은 AI 릴스에서 공유 버튼을 눌러 이 DM으로 보내주세요. 비슷한 ㄸㄲ을 찾아드려요.', me);
  if (payload === 'SITE') return send(from, card('딸깍', 'AI 잘 쓰는 사람이 만든 걸 그대로 딸깍', SITE, '딸깍 열기'), me);
  if (payload === 'TODAY') {
    const c = await candidates();
    if (!c.length) return send(from, SITE, me);
    const x = c[Math.floor(Date.now() / 864e5) % c.length];
    return send(from, card(x.title, '오늘의 ㄸㄲ', `${SITE}/r/${x.id}`, 'ㄸㄲ 보기'), me);
  }
}

// 봇이 보내는 문장 앞부분. 에코 중 이걸로 시작하지 않는 글은 운영자가 직접 쓴 것
const HINT = '인스타에서 AI 릴스를 이 DM으로 공유해 주시면, 딸깍에서 비슷한 ㄸㄲ을 찾아 링크로 보내드려요.';
const BOT = [HINT, '보고 따라 하고 싶은', '오늘은 여기까지', '오늘 요청이 많아서', '설명 위주 릴스라', '릴스에 나온 스킬', SIMILAR, UNREAD, NEED_VIDEO, NOT_SKILL, FIRST_ONLY, QUEUED, '영상을 읽고 있어요', '이 릴스는 읽지', '내용을 읽지 못했어요', '아직 딸깍에 없는 것', '[분석 기록]', '이거랑 비슷한', '아직 딱 맞는', 'AI로 만든 릴스를', '지금은 분석이', 'https://'].map((t) => t.slice(0, 8));
const HUMAN_HOLD = 12 * 36e5; // 운영자가 직접 답하면 12시간 동안 봇 글 답장 멈춤

async function recent(sb: ReturnType<typeof admin>, who: string, mark: string, ms: number) {
  if (!sb) return false;
  const { count } = await sb.from('ig_dm_log').select('*', { count: 'exact', head: true }).eq('sender', who).eq('send_error', mark).gte('created_at', new Date(Date.now() - ms).toISOString());
  return (count ?? 0) > 0;
}

// 공유한 릴스의 파일 주소를 대화 조회로 한 번 더 찾음 (웹훅에는 릴스 페이지 주소만 올 때가 있음)
const isPage = (u: string) => /^https:\/\/(www\.)?instagram\.com\//.test(u);
async function shareUrls(mid?: string): Promise<{ urls: string[]; note: string }> {
  const token = process.env.IG_ACCESS_TOKEN;
  if (!token || !mid) return { urls: [], note: '조회 못 함' };
  let note = '';
  for (const host of ['https://graph.facebook.com/v24.0', GRAPH]) {
    try {
      const r = await fetch(`${host}/${encodeURIComponent(mid)}?fields=shares,attachments`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15e3) });
      const t = await r.text();
      if (!r.ok) { note += `${r.status} ${t.match(/"code":\s*\d+/)?.[0] || ''} `; continue; }
      const all: string[] = [];
      JSON.stringify(JSON.parse(t), (_k, v) => { if (typeof v === 'string' && v.startsWith('https://')) all.push(v); return v; });
      const urls = [...new Set(all)].filter((u) => metaHost(u) && !isPage(u));
      if (urls.length) return { urls, note: '조회로 파일 ' + urls.length + '개' };
      note += all.length ? '페이지 주소만 ' : '빈 응답 ';
    } catch (e) {
      note += String(e).slice(0, 40) + ' ';
    }
  }
  return { urls: [], note: '조회: ' + note.trim() };
}

// 영상까지 보고 나온 결과만 저장본으로 인정함. 캡션만 본 실패는 다시 분석
const done = (r?: Match | null) => !!r && r.v === VERSION && r.via === 'video';

// 하루 한도를 넘었으면 안내 문장, 아니면 ''
async function overLimit(sb: NonNullable<ReturnType<typeof admin>>, from: string) {
  const day = new Date(Date.now() - 864e5).toISOString();
  const [{ count: mine }, { count: all }] = await Promise.all([
    sb.from('ig_dm_log').select('*', { count: 'exact', head: true }).eq('sender', from).eq('analyzed', true).gte('created_at', day),
    sb.from('ig_dm_log').select('*', { count: 'exact', head: true }).eq('analyzed', true).gte('created_at', day),
  ]);
  if ((mine ?? 0) >= PER_USER_DAY && !NO_LIMIT.includes(from)) return '오늘은 여기까지 찾아드릴 수 있어요. 내일 다시 보내주세요.';
  return (all ?? 0) >= ALL_DAY ? '오늘 요청이 많아서 잠깐 쉬어요. 내일 다시 보내주세요.' : '';
}

// 저장된 결과를 다시 씀. 앱 소개인지 새로 봤으면 저장해서 다음에는 AI를 부르지 않음
async function reuse(sb: NonNullable<ReturnType<typeof admin>>, reelId: string, old: Match): Promise<Match> {
  const m = await refresh(old);
  if (m.appSeen && !old.appSeen) {
    const { error } = await sb.from('ig_reels').update({ result: m }).eq('reel_id', reelId);
    if (error) console.error('ig save', error.message);
  }
  return m;
}

// 게시글·릴스 링크: 이미 읽은 것이면 바로 답하고, 아니면 뮤즈가 모든 장을 읽도록 대기 목록에 넣음
async function byLink(sb: NonNullable<ReturnType<typeof admin>>, from: string, me: string | undefined, l: { id: string; url: string }, caption = '') {
  const { data } = await sb.from('ig_reels').select('result').eq('reel_id', l.id).maybeSingle();
  if (data?.result && done(data.result as Match)) return void (await answer(from, me, await reuse(sb, l.id, data.result as Match)));
  const over = await overLimit(sb, from);
  if (over) return void (await send(from, over, me));
  const ok = (await canQueue(sb, NO_LIMIT.includes(from))) && (await enqueue(sb, { reelId: l.id, url: l.url, caption, from, me }));
  if (typeof ok === 'object') await answer(from, me, ok);
  else await send(from, ok ? QUEUED : NEED_VIDEO, me);
  await sb.from('ig_dm_log').insert({ sender: from, reel_id: l.id, analyzed: !!ok, send_error: ok ? 'queued' : 'queue full' });
}

async function handle(m: Msg) {
  const from = m.sender?.id;
  const me = m.recipient?.id;
  await ensureIce(me);
  if (from && m.postback?.payload) return void (await postback(from, m.postback.payload, me));
  const msg = m.message;
  if (msg?.is_echo) {
    // 운영자가 앱에서 직접 쓴 메시지면 그 상대와의 대화는 사람이 맡음
    const to = m.recipient?.id, t = msg.text?.trim();
    if (to && t && !BOT.some((b) => t.startsWith(b))) await admin()?.from('ig_dm_log').insert({ sender: to, analyzed: false, send_error: 'human' });
    return;
  }
  if (!from || !msg) return;
  // 릴스, 또는 공유된 게시글(사진·영상). 게시글은 형식이 확실치 않아 첫 시도 때 기록을 남김
  const reel =
    msg.attachments?.find((a) => a.type === 'ig_reel' || a.type === 'reel') ||
    msg.attachments?.find((a) => ['share', 'ig_post', 'post', 'image', 'video'].includes(String(a.type)) && a.payload?.url);
  if (msg.attachments?.length && !msg.attachments.some((a) => a.type === 'ig_reel' || a.type === 'reel'))
    console.error('ig attachment', JSON.stringify(msg.attachments).slice(0, 500));
  if (!reel) {
    // 글만 보낸 경우: 사람이 대화 중이거나, 하루 안에 이미 안내했으면 조용히
    if (!msg.text) return;
    const sb0 = admin();
    if (await recent(sb0, from, 'human', HUMAN_HOLD)) return;
    const l = igLink(msg.text);
    if (sb0 && l) return byLink(sb0, from, me, l);
    if (await recent(sb0, from, 'hint', 864e5)) return;
    await send(from, HINT, me);
    await sb0?.from('ig_dm_log').insert({ sender: from, analyzed: false, send_error: 'hint' });
    return;
  }
  const sb = admin();
  const reelId = String(reel.payload?.reel_video_id || reel.payload?.id || '');
  const caption = reel.payload?.title || '';

  // 같은 릴스는 저장된 결과 재사용
  let result: Match | null = null;
  if (sb && reelId) {
    const { data } = await sb.from('ig_reels').select('caption,result').eq('reel_id', reelId).maybeSingle();
    // 12/25 이전에 게시글 결과가 바로 앞 릴스에 잘못 저장된 것은 쓰지 않음 (캡션이 비어 있고, 뮤즈나 녹화로 읽은 표시가 없음)
    const wrong = !!caption && !data?.caption && !/^(뮤즈|녹화)/.test((data?.result as Match | undefined)?.by || '');
    if (data?.result && !wrong && done(data.result as Match)) result = await reuse(sb, reelId, data.result as Match); // 옛 방식 결과는 다시 분석
  }
  if (!result && sb) {
    const over = await overLimit(sb, from);
    if (over) return void (await send(from, over, me));
  }
  const fresh = !result;
  let note = '';
  // 오래 걸려서 함수가 끊기면 답장이 안 나가므로, 200초 넘으면 실패로 보고 답장
  if (fresh) {
    const own = (msg.attachments || []).filter((a) => a === reel || (reel.type === 'image' && a.type === 'image')).map((a) => a.payload?.url).filter((u): u is string => !!u);
    const isReel = reel.type === 'ig_reel' || reel.type === 'reel';
    let urls = own;
    if (isReel) { const s = await shareUrls(msg.mid); note = s.note + ' / 받은 주소: ' + (!own[0] ? '없음' : isPage(own[0]) ? '인스타 페이지' : '파일'); urls = [...own.filter((u) => !isPage(u)), ...s.urls, ...own.filter(isPage)]; }
    result = await Promise.race([matchReel(caption, urls, isReel).catch((e) => { console.error('ig match', e); return null; }), new Promise<null>((r) => setTimeout(() => r(null), 200e3))]);
  }
  if (fresh && result) result = await settle(result);
  if (fresh && !result) console.error('ig analyze failed', reelId, lastError, 'url:', !!reel.payload?.url, 'caption:', caption.length);
  if (sb) {
    if (fresh && result && reelId && (result.via === 'video' || !reel.payload?.url)) {
      const e = await saveReel(sb, reelId, caption, result, from);
      if (e) console.error('ig save', e);
    }
  }
  // 운영자가 영상을 못 받은 릴스를 공유한 뒤 바로 녹화·캡처를 보내면, 그 결과를 릴스에 저장해 다음부터 공유만 해도 답함
  if (sb && fresh && !reelId && ['image', 'video'].includes(String(reel.type)) && NO_LIMIT.includes(from) && result?.via === 'video' && !result.similar && (result.skills?.length || result.id)) {
    const { data: last } = await sb.from('ig_dm_log').select('reel_id,created_at').eq('sender', from).order('id', { ascending: false }).limit(1).maybeSingle();
    if (last?.reel_id && Date.now() - new Date(last.created_at).getTime() < 36e5) {
      const { data: had } = await sb.from('ig_reels').select('result').eq('reel_id', last.reel_id).maybeSingle();
      if (!done(had?.result as Match | undefined)) {
        const error = await saveReel(sb, last.reel_id, '', { ...result, by: '녹화: ' + (result.by || '') }, from);
        note = error ? '릴스에 저장 실패: ' + error.slice(0, 60) : '바로 앞에 공유한 릴스에 저장함';
      }
    }
  }
  let img: string | undefined;
  const post = result?.id && result.ai ? await officialPost(result.id, me) : null;
  if (post) {
    // 공식 릴스를 먼저 보내고, 카드는 이미지 없이
    const e = await send(from, { attachment: { type: 'MEDIA_SHARE', payload: { id: post } } }, me);
    if (e) console.error('ig media share', e);
  } else if (result?.id) {
    try {
      const r = await getRecipe(result.id);
      const s = r?.medias.find((x) => !x.video)?.src || r?.medias[0]?.poster;
      if (s) img = s.startsWith('http') ? s : SITE + s;
    } catch {}
  }
  // 게시글은 첫 장만 받으므로, 확실한 것을 못 찾았으면 짐작해서 보내지 않고 나머지 장을 캡처로 받음
  const isPost = ['share', 'ig_post', 'post'].includes(String(reel.type));
  const sure = !!result && ((!!result.skillIntro && !!result.skills?.length && !result.similar) || (!!result.id && result.confidence >= 0.75) || !!result.off || !!result.apps?.length);
  const ask = isPost && !sure;
  const link = ask ? igLink(reel.payload?.url) : null;
  if (sb && link) return byLink(sb, from, me, link, caption);
  const card = ask ? null : replyCard(result, img);
  // 인스타가 영상을 안 줬거나 분석이 실패한 릴스는 뮤즈가 읽도록 대기 목록에 넣음
  const page = (reel.payload?.url && isPage(reel.payload.url) && reel.payload.url) || '';
  const queued = !!sb && !!reelId && !!page && !card && (!result || replyText(result) === NEED_VIDEO) && (await canQueue(sb, NO_LIMIT.includes(from))) && (await enqueue(sb, { reelId, url: page, caption, from, me }));
  if (typeof queued === 'object') { // 넣으려는 사이 다른 쪽이 다 읽음
    const good = await answer(from, me, queued);
    await sb?.from('ig_dm_log').insert({ sender: from, reel_id: reelId, analyzed: true, matched: queued.id ?? null, send_error: good ? null : 'answer failed' });
    return;
  }
  if (card && result?.similar) await send(from, similarText(result), me);
  let err = queued ? await send(from, QUEUED, me) : ask ? await send(from, FIRST_ONLY, me) : card ? await send(from, card, me) : 'no card';
  if (err && !queued && !ask) err = (card ? 'card: ' + err + ' / ' : '') + ((await send(from, replyText(result), me)) || 'text ok');
  const no = card ? await missingText(result) : '';
  if (no) await send(from, no, me);
  if (NO_LIMIT.includes(from)) await send(from, traceText(result) + (note ? '\n' + note : ''), me);
  // 관리자 검증 화면용 자세한 분석. 제미나이를 써서 평소에는 끔. IG_DEEP=1 이면 켜짐 (영상 주소가 만료되기 전에)
  if (process.env.IG_DEEP === '1' && sb && reelId && result && done(result) && !(result as Match & { deep?: unknown }).deep) {
    const url = reel.payload?.url;
    after(async () => {
      const deep = await deepReel(caption, url);
      if (deep) await sb.from('ig_reels').update({ result: { ...result, deep } }).eq('reel_id', reelId);
      else console.error('ig deep failed', reelId, lastError);
    });
  }
  if (sb) await sb.from('ig_dm_log').insert({ sender: from, reel_id: reelId || null, analyzed: fresh && (!!result || queued), matched: result?.id ?? null, send_error: [result ? '' : 'analyze: ' + (lastError || '?'), err].filter(Boolean).join(' / ') || null });
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (!signed(raw, req.headers.get('x-hub-signature-256'))) return new NextResponse('bad signature', { status: 401 });
  let body: { object?: string; entry?: { messaging?: Msg[] }[] };
  try {
    body = JSON.parse(raw);
  } catch {
    return new NextResponse('bad json', { status: 400 });
  }
  const msgs = (body.entry || []).flatMap((e) => e.messaging || []);
  after(async () => {
    // 여러 릴스가 한 번에 오면 하나씩 하다 시간 초과로 뒤엣것들이 답장을 못 받으므로 동시에 처리
    await Promise.all(msgs.map((m) =>
      handle(m).catch(async (e) => {
        console.error('ig handle failed', e);
        // 분석 중 오류가 나도 아무 답이 없으면 안 되니 짧게라도 답장
        if (m.sender?.id && !m.message?.is_echo && m.message?.attachments?.length)
          await send(m.sender.id, '지금은 분석이 잠깐 안 돼요. 조금 뒤에 다시 보내주세요.', m.recipient?.id).catch(() => {});
      })));
    await fillMissing(3).catch(() => {}); // 새로 올라온 ㄸㄲ 설명 채우기
  });
  return NextResponse.json({ ok: true });
}
