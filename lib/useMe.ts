'use client';
import { useEffect, useState } from 'react';
import { browserClient } from './supabase';
import { okLikes } from './likes';

export type Me = { id: string; handle: string; name: string; isAdmin: boolean; avatar?: string | null; likes?: string[]; lv?: string } | null;

let cache: Promise<Me> | null = null;

async function load(): Promise<Me> {
  const sb = browserClient();
  if (!sb) return null;
  const { data } = await sb.auth.getUser();
  if (!data.user) return null;
  const { data: p } = await sb.from('profiles').select('handle,name,is_admin,avatar').eq('id', data.user.id).maybeSingle();
  if (!p) return { id: data.user.id, handle: '', name: '', isAdmin: false };
  return { id: data.user.id, handle: p.handle, name: p.name, isAdmin: !!p.is_admin, avatar: p.avatar, likes: okLikes(data.user.user_metadata?.tk_likes), lv: String(data.user.user_metadata?.tk_lv || '') };
}

export function useMe() {
  const [me, setMe] = useState<Me | undefined>(undefined);
  useEffect(() => {
    if (!cache) cache = load();
    cache.then(setMe);
  }, []);
  return me; // undefined = 확인 중, null = 로그인 안 함
}

export function resetMe() {
  cache = null;
}

export function visitorId() {
  try {
    let v = localStorage.getItem('sgd_v');
    if (!v) {
      v = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem('sgd_v', v);
    }
    return v;
  } catch {
    return 'anon-' + Math.random().toString(16).slice(2, 12);
  }
}

export function track(rid: string, kind: 'view' | 'open') {
  const src = (() => {
    try {
      const u = new URL(location.href);
      return (u.searchParams.get('from') || (document.referrer ? new URL(document.referrer).hostname : '')).slice(0, 40);
    } catch {
      return '';
    }
  })();
  fetch('/api/track', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ rid, kind, visitor: visitorId(), source: src }),
    keepalive: true,
  }).catch(() => {});
}
