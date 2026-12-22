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
  const title = big ? '설치하지 않는 게 좋아요' : look ? '설치 전에 읽어보세요' : why.length || anyFail ? '확인된 큰 위험은 없어요' : '확인된 위험이 없어요';
  const main = ['Gen Agent Trust Hub', 'Socket', 'Snyk'].flatMap((n) => (ext?.by[n] ? [ext.by[n]] : []));
  const n = { pass: main.filter((x) => !x.fail && !x.warn).length, warn: main.filter((x) => !x.fail && x.warn).length, fail: main.filter((x) => x.fail).length };
  const list = <ul className="why">{why.map((t) => <li key={t}>{t}</li>)}</ul>;
  return (
    <section>
      <h2>설치 전 확인</h2>
      <div className={'safe ' + (big ? 'bad' : look ? 'look' : 'ok')}>
        <p className="v">{title}</p>
        {look && !!why.length && list}
        <h3>설치하면</h3>
        <ul className="will">
          <li>{c.scripts ? '내 컴퓨터에서 프로그램을 실행할 수 있어요' : '따로 실행되는 프로그램은 없어요'}</li>
          <li>{c.net ? '인터넷에 접속할 수 있어요' : '인터넷에 접속하는 내용은 없었어요'}</li>
          <li>{c.key ? '계정이나 API 키를 넣어야 할 수 있어요' : '계정이나 API 키를 달라는 내용은 없었어요'}</li>
        </ul>
        {!look && !!why.length && <details><summary>참고할 점 {why.length}가지</summary>{list}</details>}
        <small>
          {!!main.length && <>보안 업체 {main.length}곳 검사: {[n.pass && `통과 ${n.pass}`, n.warn && `주의 ${n.warn}`, n.fail && `문제 지적 ${n.fail}`].filter(Boolean).join(', ')}<br /></>}
          자동으로 확인한 결과라 안전을 보증하지는 않아요
        </small>
      </div>
    </section>
  );
}
