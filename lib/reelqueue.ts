// 인스타가 영상을 주지 않는 릴스의 대기 목록.
// 운영자의 메타 뮤즈가 딸깍 MCP(next_reels, submit_reel)로 가져가 읽고 결과를 넣으면, 기다리던 사람에게 DM으로 답함.
// ig_reels.result 에 { pending: true, ... } 로 두었다가 결과가 오면 분석 결과로 바꿈
import type { SupabaseClient } from '@supabase/supabase-js';
import { matchReel, missingText, NEED_VIDEO, replyCard, settle, replyText, similarText, toEnglish, traceText, VERSION, type Match } from './reelmatch';
import { matchSkills } from './reelskills';
import { allSkills } from './skills';
import { send } from './igsend';

type Wait = { from: string; me?: string; at: string };
type Pending = { pending: true; url: string; wait: Wait[]; at: string; tries: number; taken?: string; rev?: string };
const isDone = (r: unknown): r is Match => !!r && (r as Match).v === VERSION && (r as Match).via === 'video';

/** 대기 중인 줄을 바꿈. 내가 읽은 뒤 다른 쪽이 먼저 바꿨으면 바꾸지 않고 false (다시 읽고 해야 함) */
async function swap(sb: SupabaseClient, reelId: string, old: Pending, next: Match | Pending | null): Promise<boolean> {
  const t = sb.from('ig_reels');
  let q = (next ? t.update({ result: 'pending' in next ? { ...next, rev: crypto.randomUUID() } : next }) : t.delete()).eq('reel_id', reelId).eq('result->>pending', 'true');
  if (old.rev) q = q.eq('result->>rev', old.rev);
  const { data, error } = await q.select('reel_id');
  if (error) console.error('reel queue', error.message);
  return !!data?.length;
}
async function read(sb: SupabaseClient, reelId: string) {
  const { data } = await sb.from('ig_reels').select('caption,result').eq('reel_id', reelId).maybeSingle();
  return { caption: String(data?.caption || ''), result: data?.result as Match | Pending | undefined };
}
const waiting = (r: unknown): r is Pending => !!(r as Pending | undefined)?.pending;

export const QUEUED = '내용을 읽고 있어요. 몇 분 걸려요. 다 되면 여기로 보내드릴게요. 급하시면 스킬 이름이 나온 화면을 캡처해서 보내주세요.';
const FAILED = '내용을 읽지 못했어요. 스킬 이름이 나온 화면을 캡처해서 보내주시면 찾아드려요.';
const LEASE = 6 * 6e4; // 뮤즈의 한 번 실행이 최대 5분이라, 가져간 릴스는 6분 동안 다시 내주지 않음 (1분마다 확인하면 읽는 중인 것을 또 가져가므로)
const DAY = 20; // 하루에 새로 넣는 릴스 수. 뮤즈로 많이 긁어 오지 않게 작게 둠
const WINDOW = 23 * 36e5; // 인스타는 마지막 메시지 뒤 24시간까지만 답장할 수 있음
const NO_LIMIT = (process.env.IG_NO_LIMIT_SENDERS || '1679362250550695').split(',').map((x) => x.trim());

/** 인스타 게시글·릴스 링크. 회원이 적은 주소는 그대로 쓰지 않고 코드만 뽑아 다시 만듦 */
export function igLink(t?: string): { id: string; url: string } | null {
  const x = (t || '').match(/https?:\/\/(?:www\.|m\.)?instagram\.com\/(?:[\w.]{1,30}\/)?(p|reels?|tv)\/([\w-]{5,40})(?![\w-])/i);
  return x ? { id: 'link:' + x[2], url: `https://www.instagram.com/${x[1].toLowerCase() === 'p' ? 'p' : 'reel'}/${x[2]}/` } : null;
}

/** 모두에게 열려 있음. IG_MUSE_OPEN=0 이면 운영자가 보낸 것만 */
export async function canQueue(sb: SupabaseClient, operator: boolean): Promise<boolean> {
  if (!operator && process.env.IG_MUSE_OPEN === '0') return false;
  const { count } = await sb.from('ig_reels').select('*', { count: 'exact', head: true }).or('result->>pending.eq.true,result->>by.eq.뮤즈').gte('created_at', new Date(Date.now() - 864e5).toISOString());
  return (count ?? 0) < DAY;
}

type Ask = { reelId: string; url: string; caption: string; from: string; me?: string };
/** 대기 목록에 넣음. 그 사이 다른 쪽이 다 읽었으면 그 결과를 돌려줌 */
export async function enqueue(sb: SupabaseClient, q: Ask): Promise<boolean | Match> {
  const u = new URL(q.url);
  for (let i = 0; i < 6; i++) {
    const { result: old } = await read(sb, q.reelId), now = new Date().toISOString();
    if (isDone(old)) return old;
    const me: Wait = { from: q.from, me: q.me, at: now };
    if (waiting(old)) {
      if (await swap(sb, q.reelId, old, { ...old, wait: [...old.wait.filter((w) => w.from !== q.from), me].slice(-50) })) return true;
      continue;
    }
    const result: Pending = { pending: true, url: u.origin + u.pathname, wait: [me], at: now, tries: 0, rev: crypto.randomUUID() };
    const { error } = await sb.from('ig_reels').upsert({ reel_id: q.reelId, caption: q.caption.slice(0, 2000), result, created_at: now });
    if (error) { console.error('reel queue', error.message); return false; }
    // 처음 넣는 두 사람이 겹치면 나중 것만 남으므로 내가 있는지 봄
    const { result: got } = await read(sb, q.reelId);
    if (waiting(got) && got.wait.some((w) => w.from === q.from)) return true;
  }
  return false;
}

export async function nextReels(sb: SupabaseClient) {
  const { data } = await sb.from('ig_reels').select('reel_id,result').eq('result->>pending', 'true').order('created_at').limit(10);
  const out: { reel_id: string; url: string }[] = [];
  for (const x of (data || []) as { reel_id: string; result: Pending }[]) {
    if (out.length >= 3) break;
    if (x.result.taken && Date.now() - new Date(x.result.taken).getTime() < LEASE) continue;
    // 여러 번 가져갔는데도 결과가 없으면 기다리는 사람에게 못 읽었다고 알리고 뺌
    if (x.result.tries >= 4) { await submitReel(sb, x.reel_id, [], '', true); continue; }
    if (await swap(sb, x.reel_id, x.result, { ...x.result, tries: x.result.tries + 1, taken: new Date().toISOString() })) out.push({ reel_id: x.reel_id, url: x.result.url });
  }
  return out;
}

/** 읽은 결과(또는 못 읽었다는 말)를 한 사람에게 보냄. 보냈으면 true */
export async function answer(from: string, me: string | undefined, m: Match | null): Promise<boolean> {
  const card = m ? replyCard(m) : null, text = m ? replyText(m) : FAILED, no = await missingText(m);
  if (card && m?.similar) await send(from, similarText(m), me);
  let err = card ? await send(from, card, me) : 'no card';
  if (err) err = await send(from, text === NEED_VIDEO ? FAILED : text, me);
  if (no) await send(from, no, me);
  if (m && NO_LIMIT.includes(from)) await send(from, traceText(m), me);
  return !err;
}

/** 기다리던 사람들에게 답함. 보낸 수를 돌려줌 */
async function answerAll(wait: Wait[], m: Match | null, except = ''): Promise<number> {
  let sent = 0;
  for (const w of wait) {
    if (w.from === except || Date.now() - new Date(w.at).getTime() > WINDOW) continue;
    if (await answer(w.from, w.me, m).catch((e) => { console.error('reel answer', e); return false; })) sent++;
  }
  return sent;
}

/** 봇이 직접 읽은 결과를 저장. 같은 릴스를 뮤즈가 읽기를 기다리던 사람이 있으면 그 사람들에게도 답함 (from 은 지금 따로 답하는 사람) */
export async function saveReel(sb: SupabaseClient, reelId: string, caption: string, m: Match, from: string): Promise<string> {
  for (let i = 0; i < 6; i++) {
    const { result: p } = await read(sb, reelId);
    if (!waiting(p)) return (await sb.from('ig_reels').upsert({ reel_id: reelId, caption: caption.slice(0, 2000), result: m })).error?.message || '';
    if (m.via !== 'video') return ''; // 캡션만 본 것으로 대기 목록을 지우지 않음
    if (await swap(sb, reelId, p, m)) { await answerAll(p.wait, m, from); return ''; }
  }
  return '대기 목록이 계속 바뀜';
}

export async function submitReel(sb: SupabaseClient, reelId: string, names: string[], script: string, failed: boolean, shows = '') {
  const data = await read(sb, reelId);
  if (!waiting(data.result)) return { error: '대기 목록에 없는 릴스예요. next_reels 결과의 reel_id 를 넣어주세요.' };
  let m: Match | null = null;
  if (!failed) {
    const caption = data.caption, all = await allSkills();
    names = await toEnglish(names);
    const hit = matchSkills(names, all);
    const base = { v: VERSION, via: 'video' as const, by: '뮤즈', names, script };
    if (hit.length) m = { ai: true, summary: caption.slice(0, 200), id: null, confidence: 0, skillIntro: true, skills: hit, reason: '읽은 이름: ' + names.join(', '), ...base };
    else {
      // 이름이 딸깍에 없으면 대본까지 읽고 ㄸㄲ이나 비슷한 스킬을 고름
      const t = await matchReel(
        `(아래는 영상을 직접 본 사람이 적은 것이라, 화면에 보인 것으로 봐도 돼)\n[화면에 보이는 것] ${shows.slice(0, 700) || '적지 않음'}\n[나온 이름] ${names.join(', ').slice(0, 200) || '없음'}\n[말한 내용] ${script.slice(0, 600) || '대사 없음'}\n[캡션] ${caption.slice(0, 350)}`, undefined, false, true);
      if (t) m = await settle({ ...t, ...base, err: undefined });
    }
  }
  if (!m && !failed) return { error: '지금은 정리하지 못했어요. 목록에 그대로 두었으니 다음에 다시 넣어주세요.' };
  // 정리하는 사이 같은 릴스를 보낸 사람까지 답하게 다시 읽고 저장. 두 번 넣어도 답장은 한 번만
  let wait: Wait[] | null = null;
  for (let i = 0; i < 6 && !wait; i++) {
    const { result: p } = await read(sb, reelId);
    if (!waiting(p)) break;
    if (await swap(sb, reelId, p, m)) wait = p.wait;
  }
  if (!wait) return { error: '이미 처리한 릴스예요.' };
  const sent = await answerAll(wait, m);
  return { ok: true, found: m?.skills?.map((k) => k.r) || [], sent };
}
