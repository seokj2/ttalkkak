// 외부 보안 업체 결과를 어떻게 볼지. 관리자 화면과 스킬 페이지가 같은 기준을 씀
import type { Ext } from './audits';

export const shortName = (n: string) => n.replace('Gen Agent Trust Hub', 'Gen');
export const failers = (e?: Ext) => Object.entries(e?.by || {}).filter(([, x]) => x.fail > 0).map(([n]) => shortName(n));
// 두 업체 이상이 실패로 봤거나, 악성 주소·파일 목록을 가진 Gen·Socket 이 심각하다고 하면 다시 확인
export const failed = (e?: Ext) => failers(e).length >= 2 || (e?.flags || []).some((f) => f.status === 'fail' && /^(Gen|Socket)/.test(f.by) && f.risk === 'CRITICAL');
export const noReason = (t: string) => t.startsWith('업체가 자세한 이유를 적지');
