// 인스타가 영상을 주지 않는 릴스의 대기 목록.
// 운영자의 메타 뮤즈가 딸깍 MCP(next_reels, submit_reel)로 가져가 읽고 결과를 넣으면, 기다리던 사람에게 DM으로 답함.
// ig_reels.result 에 { pending: true, ... } 로 두었다가 결과가 오면 분석 결과로 바꿈
import type { SupabaseClient } from '@supabase/supabase-js';
import { matchReel, missingText, NEED_VIDEO, replyCard, replyText, similarText, traceText, VERSION, type Match } from './reelmatch';
import { matchSkills } from './reelskills';
import { allSkills } from './skills';
import { send } from './igsend';

type Wait = { from: string; me?: string; at: string };
type Pending = { pending: true; url: string; wait: Wait[]; at: string; tries: number; taken?: string };

export const QUEUED = '영상을 읽고 있어요. 몇 분 걸려요. 다 되면 여기로 보내드릴게요. 급하시면 스킬 이름이 나온 화면을 캡처해서 보내주세요.';
const FAILED = '이 릴스는 읽지 못했어요. 스킬 이름이 나온 화면을 캡처해서 보내주시면 찾아드려요.';
const LEASE = 6 * 6e4; // 뮤즈의 한 번 실행이 최대 5분이라, 가져간 릴스는 6분 동안 다시 내주지 않음 (1분마다 확인하면 읽는 중인 것을 또 가져가므로)
const DAY = 20; // 하루에 새로 넣는 릴스 수. 뮤즈로 많이 긁어 오지 않게 작게 둠
const WINDOW = 23 * 36e5; // 인스타는 마지막 메시지 뒤 24시간까지만 답장할 수 있음
const NO_LIMIT = (process.env.IG_NO_LIMIT_SENDERS || '1679362250550695').split(',').map((x) => x.trim());

/** 시험하는 동안은 운영자가 보낸 릴스만. IG_MUSE_OPEN=1 이면 모두 */
export async function canQueue(sb: SupabaseClient, operator: boolean): Promise<boolean> {
  if (!operator && process.env.IG_MUSE_OPEN !== '1') return false;
  const { count } = await sb.from('ig_reels').select('*', { count: 'exact', head: true }).or('result->>pending.eq.true,result->>by.eq.뮤즈').gte('created_at', new Date(Date.now() - 864e5).toISOString());
  return (count ?? 0) < DAY;
}

export async function enqueue(sb: SupabaseClient, q: { reelId: string; url: string; caption: string; from: string; me?: string }): Promise<boolean> {
  const { data } = await sb.from('ig_reels').select('result').eq('reel_id', q.reelId).maybeSingle();
  const old = data?.result as Pending | undefined, now = new Date().toISOString();
  const u = new URL(q.url);
  const wait = [...(old?.pending ? old.wait.filter((w) => w.from !== q.from) : []), { from: q.from, me: q.me, at: now }].slice(-50);
  const result: Pending = { pending: true, url: u.origin + u.pathname, wait, at: old?.pending ? old.at : now, tries: old?.pending ? old.tries : 0 };
  const { error } = await sb.from('ig_reels').upsert({ reel_id: q.reelId, caption: q.caption.slice(0, 2000), result, created_at: result.at });
  if (error) console.error('reel queue', error.message);
  return !error;
}

export async function nextReels(sb: SupabaseClient) {
  const { data } = await sb.from('ig_reels').select('reel_id,result').eq('result->>pending', 'true').order('created_at').limit(10);
  const out: { reel_id: string; url: string }[] = [];
  for (const x of (data || []) as { reel_id: string; result: Pending }[]) {
    if (out.length >= 3) break;
    if (x.result.taken && Date.now() - new Date(x.result.taken).getTime() < LEASE) continue;
    // 여러 번 가져갔는데도 결과가 없으면 기다리는 사람에게 못 읽었다고 알리고 뺌
    if (x.result.tries >= 4) { await submitReel(sb, x.reel_id, [], '', true); continue; }
    out.push({ reel_id: x.reel_id, url: x.result.url });
    await sb.from('ig_reels').update({ result: { ...x.result, tries: x.result.tries + 1, taken: new Date().toISOString() } }).eq('reel_id', x.reel_id);
  }
  return out;
}

export async function submitReel(sb: SupabaseClient, reelId: string, names: string[], script: string, failed: boolean, shows = '') {
  const { data } = await sb.from('ig_reels').select('caption,result').eq('reel_id', reelId).maybeSingle();
  const p = data?.result as Pending | undefined;
  if (!p?.pending) return { error: '대기 목록에 없는 릴스예요. next_reels 결과의 reel_id 를 넣어주세요.' };
  let m: Match | null = null;
  if (!failed) {
    const caption = String(data?.caption || ''), all = await allSkills(), hit = matchSkills(names, all);
    const base = { v: VERSION, via: 'video' as const, by: '뮤즈', names, script };
    if (hit.length) m = { ai: true, summary: caption.slice(0, 200), id: null, confidence: 0, skillIntro: true, skills: hit, reason: '읽은 이름: ' + names.join(', '), ...base };
    else {
      // 이름이 딸깍에 없으면 대본까지 읽고 ㄸㄲ이나 비슷한 스킬을 고름
      const t = await matchReel(
        `(아래는 영상을 직접 본 사람이 적은 것이라, 화면에 보인 것으로 봐도 돼)\n[화면에 보이는 것] ${shows.slice(0, 700) || '적지 않음'}\n[나온 이름] ${names.join(', ').slice(0, 200) || '없음'}\n[말한 내용] ${script.slice(0, 600) || '대사 없음'}\n[캡션] ${caption.slice(0, 350)}`);
      if (t) m = { ...t, ...base, err: undefined };
    }
  }
  if (!m && !failed) return { error: '지금은 정리하지 못했어요. 목록에 그대로 두었으니 다음에 다시 넣어주세요.' };
  // 두 번 넣어도 답장은 한 번만
  const { data: took } = await (m ? sb.from('ig_reels').update({ result: m }) : sb.from('ig_reels').delete()).eq('reel_id', reelId).eq('result->>pending', 'true').select('reel_id');
  if (!took?.length) return { error: '이미 처리한 릴스예요.' };
  let sent = 0;
  const no = await missingText(m);
  for (const w of p.wait) {
    if (Date.now() - new Date(w.at).getTime() > WINDOW) continue;
    const card = m ? replyCard(m) : null, text = m ? replyText(m) : FAILED;
    if (card && m?.similar) await send(w.from, similarText(m), w.me);
    let err = card ? await send(w.from, card, w.me) : 'no card';
    if (err) err = await send(w.from, text === NEED_VIDEO ? FAILED : text, w.me);
    if (!err) sent++;
    if (no) await send(w.from, no, w.me);
    if (m && NO_LIMIT.includes(w.from)) await send(w.from, traceText(m), w.me);
  }
  return { ok: true, found: m?.skills?.map((k) => k.r) || [], sent };
}
