import type { SkillMeta } from '@/lib/skillmeta';
import { failed, noReason } from '@/lib/extrule';

// 설치 전 확인: 결론 한 줄 → 설치하면 생기는 일 → 볼 점
export default function SkillCheck({ meta }: { meta: SkillMeta }) {
  const c = meta.chk!, ai = meta.ai, ext = meta.ext;
  const fails = (ext?.ko || []).filter((f) => f.status === 'fail' && !noReason(f.text));
  const seen = new Set<string>();
  const why = [
    ...c.bad.map((b) => `${b}하는 명령이 들어 있어요.`),
    ...(ai && ai.verdict !== 'ok' ? ai.findings.map((f) => f.ko) : []),
    ...fails.map((f) => f.text),
  ].filter((t) => t && !seen.has(t) && seen.add(t)).slice(0, 5);
  const big = ai?.verdict === 'danger';
  const look = big || !!c.bad.length || ai?.verdict === 'caution' || (failed(ext) && !ext?.ack);
  const anyFail = Object.values(ext?.by || {}).some((x) => x.fail > 0);
  if (look && !why.length) why.push('보안 검사에서 문제가 있다고 나온 스킬이에요.');
  const title = big ? '설치하지 않는 게 좋아요' : look ? '설치하기 전에 확인하세요' : why.length || anyFail ? '검사에서 크게 위험한 점은 안 나왔어요' : '검사에서 위험한 점은 안 나왔어요';
  // 일반인이 겁먹지 않게, 무슨 일이 생기는지와 왜 그런지를 같이
  const will: [string, string][] = [
    c.scripts ? ['내 컴퓨터에서 프로그램을 실행해요', '보통 파일을 만들거나 고칠 때 써요'] : ['프로그램을 실행하지 않아요', 'AI가 읽는 설명서만 들어 있어요'],
    ...(c.net ? [['인터넷에 연결해요', '보통 자료를 찾거나 파일을 받을 때 써요'] as [string, string]] : []),
    ...(c.key ? [['API 키가 필요할 수 있어요', '다른 서비스에 연결하는 비밀번호예요. 남에게 알려주지 마세요'] as [string, string]] : []),
  ];
  const list = <ul className="why">{why.map((t) => <li key={t}>{t}</li>)}</ul>;
  return (
    <section>
      <h2>설치 전 확인</h2>
      <div className={'safe ' + (big ? 'bad' : look ? 'look' : 'ok')}>
        <p className="v">{title}</p>
        {look && !!why.length && list}
        <h3>이 스킬을 쓰면</h3>
        <ul className="will">
          {will.map(([t, d]) => <li key={t}><b>{t}</b><span>{d}</span></li>)}
        </ul>
        {!look && !!why.length && <details><summary>알아두면 좋은 점 {why.length}가지</summary>{list}</details>}
      </div>
    </section>
  );
}
