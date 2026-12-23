import { serverClient } from './supabase';
import { CREATORS, OFFICIAL, SKILL_POST, guessCat, type Creator, type Media, type Recipe } from './seed';
import { allSkills } from './skills';

type Row = {
  id: string; author: string; kind: 'recipe' | 'skill'; title: string; prompt: string; category: string; ai: string[];
  needs_photo: boolean; first_is_original: boolean; skill_id: string | null; ref_link: string | null; medias: Media[]; fixes?: unknown;
  created_at: string; profiles?: { handle: string } | null; hold?: string | null; hold_note?: string | null;
};

const STORE = (process.env.NEXT_PUBLIC_SUPABASE_URL || '') + '/storage/v1/object/public/media/';
// 우리 저장소에 올라간 파일만 보여줌 (외부 이미지·추적 픽셀 차단)
export const okMedia = (m: unknown): m is Media =>
  !!m && typeof (m as Media).src === 'string' && !!STORE && (m as Media).src.startsWith(STORE) && !/["'<>\s]/.test((m as Media).src);

// 글·업무로 저장된 예전 글을 둘 중 하나로
const guessText = (p: string) => (guessCat(p) === '업무' ? '업무' : '글');

export function fromRow(r: Row): Recipe {
  return {
    id: r.id,
    title: r.title,
    category: r.kind === 'skill' ? SKILL_POST : r.category === '글·업무' ? guessText(r.prompt) : r.category,
    kind: r.kind,
    author: r.profiles?.handle || '',
    authorId: r.author,
    medias: (Array.isArray(r.medias) ? r.medias : []).filter(okMedia).slice(0, 6),
    prompt: r.prompt,
    ai: r.ai?.length ? r.ai : ['gpt'],
    needsPhoto: r.needs_photo,
    firstIsOriginal: r.first_is_original,
    skills: r.skill_id ? [r.skill_id] : [],
    refLink: r.ref_link || undefined,
    isNew: Date.now() - Date.parse(r.created_at) < 7 * 864e5,
    createdAt: Date.parse(r.created_at),
    official: false,
    fixes: (Array.isArray(r.fixes) ? r.fixes : [])
      .filter((f): f is [string, string] => Array.isArray(f) && typeof f[0] === 'string' && typeof f[1] === 'string')
      .slice(0, 12),
    hold: r.hold || undefined,
    holdNote: r.hold_note || undefined,
  };
}

const SELECT = '*, profiles(handle)';

export async function allRecipes(): Promise<Recipe[]> {
  const sb = await serverClient();
  let user: Recipe[] = [];
  if (sb) {
    const { data } = await sb.from('recipes').select(SELECT).is('hold', null).order('created_at', { ascending: false }).limit(300);
    user = (data as Row[] | null)?.map(fromRow) || [];
  }
  return [...user, ...OFFICIAL];
}

export async function getRecipe(id: string): Promise<Recipe | null> {
  const off = OFFICIAL.find((r) => r.id === id);
  if (off) return off;
  const sb = await serverClient();
  if (!sb) return null;
  const { data } = await sb.from('recipes').select(SELECT).eq('id', id).maybeSingle();
  return data ? fromRow(data as Row) : null;
}

export type Profile = Creator & { official: boolean };

export async function getProfile(handle: string): Promise<Profile | null> {
  const sb = await serverClient();
  if (sb) {
    let { data, error } = await sb.from('profiles').select('id,handle,name,bio,skill,insta,avatar,insta_verified').eq('handle', handle).maybeSingle();
    if (error) ({ data } = await sb.from('profiles').select('id,handle,name,bio,skill,insta,avatar').eq('handle', handle).maybeSingle()); // 인증 칸이 아직 없을 때
    if (data) return { ...(data as Creator), official: CREATORS.some((c) => c.handle === handle) };
  }
  const c = CREATORS.find((x) => x.handle === handle);
  return c ? { ...c, official: true } : null;
}

export async function profileMeta(handles: string[]) {
  const names: Record<string, string> = {};
  const avatars: Record<string, string> = {};
  CREATORS.forEach((c) => (names[c.handle] = c.name));
  const sb = await serverClient();
  if (sb && handles.length) {
    const { data } = await sb.from('profiles').select('handle,name,avatar').in('handle', [...new Set(handles)]);
    (data || []).forEach((p: { handle: string; name: string; avatar: string | null }) => {
      names[p.handle] = p.name || p.handle;
      if (p.avatar) avatars[p.handle] = p.avatar;
    });
  }
  return { names, avatars };
}

export async function profileNames(handles: string[]) {
  return (await profileMeta(handles)).names;
}

// 딸깍 = ㄸㄲ을 AI에서 연 사람 수 (공개), 팔로워 수
export async function counts() {
  const sb = await serverClient();
  const ddk: Record<string, number> = {};
  const followers: Record<string, number> = {};
  if (sb) {
    const [o, f] = await Promise.all([
      sb.rpc('open_counts'),
      sb.from('follows').select('target').limit(5000),
    ]);
    ((o.data as { recipe_id: string; n: number }[] | null) || []).forEach((r) => (ddk[r.recipe_id] = Number(r.n) || 0));
    (f.data || []).forEach((r: { target: string }) => (followers[r.target] = (followers[r.target] || 0) + 1));
  }
  return { ddk, followers };
}

// 목록 카드용 숫자: 딸깍(연 횟수)·추천·후기
export async function cardStats() {
  const sb = await serverClient();
  const ddk: Record<string, number> = {}, votes: Record<string, number> = {}, reviews: Record<string, number> = {};
  if (sb) {
    const [o, v, c] = await Promise.all([sb.rpc('open_counts'), sb.rpc('vote_counts'), sb.from('comments').select('recipe_id').limit(10000)]);
    ((o.data as { recipe_id: string; n: number }[] | null) || []).forEach((r) => (ddk[r.recipe_id] = Number(r.n) || 0));
    ((v.data as { recipe_id: string; n: number }[] | null) || []).forEach((r) => (votes[r.recipe_id] = Number(r.n) || 0));
    ((c.data as { recipe_id: string }[] | null) || []).forEach((r) => (reviews[r.recipe_id] = (reviews[r.recipe_id] || 0) + 1));
  }
  return { ddk, votes, reviews };
}

export async function starData() {
  const stars: Record<string, number> = {};
  const growth: Record<string, number> = {};
  (await allSkills()).forEach((s) => (stars[s.r] = s.st));
  let updated: string | null = null;
  const sb = await serverClient();
  if (sb) {
    const { data } = await sb.from('skill_stars').select('repo,stars,updated_at');
    (data || []).forEach((r: { repo: string; stars: number; updated_at: string }) => {
      stars[r.repo] = r.stars;
      if (!updated || r.updated_at > updated) updated = r.updated_at;
    });
    const since = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
    const daily: { repo: string; stars: number }[] = [];
    // 한 번에 1000줄까지만 와서 나눠 읽음
    for (let o = 0; ; o += 1000) {
      const { data: d } = await sb.from('skill_stars_daily').select('repo,day,stars').gte('day', since).order('day').order('repo').range(o, o + 999);
      daily.push(...(d || []));
      if ((d || []).length < 1000) break;
    }
    const first: Record<string, number> = {};
    daily.forEach((r) => {
      if (first[r.repo] === undefined) first[r.repo] = r.stars;
    });
    Object.keys(first).forEach((k) => {
      if (first[k] > 0 && stars[k] !== undefined) growth[k] = Math.round(((stars[k] - first[k]) / first[k]) * 1000) / 10;
    });
  }
  return { stars, growth, updated: updated as string | null };
}

export async function settings() {
  const sb = await serverClient();
  const out: { logos: Record<string, string>; refs: Record<string, string> } = { logos: {}, refs: {} };
  if (sb) {
    const { data } = await sb.from('site_settings').select('key,value');
    (data || []).forEach((r: { key: string; value: Record<string, string> }) => {
      if (r.key === 'logos' || r.key === 'refs') out[r.key] = r.value || {};
    });
  }
  return out;
}

// 지금 뜨는 것: 최근 24시간 딸깍이 있는 ㄸㄲ + 별이 오르는 스킬. 데이터가 없으면 빈 목록.
export type HotItem = { kind: 'recipe' | 'skill'; href: string; title: string; metric: string };
export async function hotItems(list: Recipe[], growth: Record<string, number>): Promise<HotItem[]> {
  const sks = await allSkills();
  const out: HotItem[] = [];
  const sb = await serverClient();
  if (sb) {
    const { data } = await sb.rpc('hot_opens', { hours: 24 });
    ((data as { recipe_id: string; n: number }[] | null) || []).forEach((r) => {
      const x = list.find((y) => y.id === r.recipe_id);
      if (x && Number(r.n) > 0) out.push({ kind: 'recipe', href: '/r/' + x.id, title: x.title, metric: `오늘 ${Number(r.n)} 딸깍` });
    });
  }
  Object.entries(growth).filter(([, g]) => g > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).forEach(([repo, g]) => {
    const s = sks.find((k) => k.r === repo);
    if (s) out.push({ kind: 'skill', href: '/skills/' + s.id, title: s.ko || repo.split('/')[1], metric: `별 +${g}%` });
  });
  // ㄸㄲ과 스킬을 번갈아 섞어요
  const r = out.filter((o) => o.kind === 'recipe').slice(0, 6), k = out.filter((o) => o.kind === 'skill');
  const mix: HotItem[] = [];
  for (let i = 0; i < Math.max(r.length, k.length); i++) { if (r[i]) mix.push(r[i]); if (k[i]) mix.push(k[i]); }
  return mix;
}
