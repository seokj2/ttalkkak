export const hue = (k: string) => [...k].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
// 사진이 없을 때의 색. 아이디로 정해져서 어느 화면에서나 같음. 라임은 딸깍 공식 계정만
const PAL = ['#ffd84d', '#8fd3ff', '#ffb3c7', '#b9a5ff', '#ffa869', '#7fe0b0'];
export const tint = (k: string) => (/^ttalkkak_?official$/.test(k) ? '#c6f432' : PAL[hue(k) % PAL.length]);
const STORE = (process.env.NEXT_PUBLIC_SUPABASE_URL || '') + '/storage/v1/object/public/media/';
export const okAvatar = (u?: string | null): u is string => !!u && !!STORE && u.startsWith(STORE) && !/["'<>\s]/.test(u);
export function Avatar({ k, name, big, src }: { k: string; name: string; big?: boolean; src?: string | null }) {
  if (okAvatar(src)) return <img className={'av' + (big ? ' big' : '')} src={src} alt="" />;
  return <span className={'av' + (big ? ' big' : '')} style={{ background: tint(k) }}>{(name || '?')[0]}</span>;
}
