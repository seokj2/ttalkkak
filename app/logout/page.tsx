'use client';
import { useEffect } from 'react';
import { browserClient } from '@/lib/supabase';
import { resetMe } from '@/lib/useMe';

export default function Logout() {
  useEffect(() => { (browserClient()?.auth.signOut({ scope: 'local' }) || Promise.resolve()).finally(() => { resetMe(); location.href = '/'; }); }, []);
  return <div className="wrap"><p className="empty">로그아웃하는 중…</p></div>;
}
