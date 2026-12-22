'use client';
// 누가 무엇을 고치고 있는지. 공개 저장소의 깃허브 기록을 관리자 브라우저에서 바로 읽음 (키 없음, 한도 시간당 60번)
import { useCallback, useEffect, useRef, useState } from 'react';

const API = 'https://api.github.com/repos/seokj2/ttalkkak';
const EVERY = 240_000;

type Commit = { sha: string; html_url: string; commit: { message: string; author: { name: string; date: string } }; author: { login: string; avatar_url: string } | null };
type Pull = { number: number; title: string; html_url: string; draft: boolean; updated_at: string; user: { login: string; avatar_url: string }; head: { sha: string }; base: { sha: string } };
type Cmp = { merge_base_commit: { sha: string }; commits: Commit[]; files?: { filename: string }[] };
type Item = { key: string; title: string; url: string; who: string; login?: string; at: string; state: string; mine: string[]; moved: string[] };
type Work = Item & { clash: { file: string; who: string }[] };

// 이름표: "준석의 Claude"처럼 누구의 Claude인지 보여줌. 이름을 나누기 전(12월 22일)에 Claude가 한 일은 전부 준석의 것
const SPLIT = Date.parse('2026-12-22T05:40:00Z');
const LOGIN: Record<string, string> = { 준석: 'seokj2' };
const label = (c: Commit) => (c.commit.author.name === 'Claude' && Date.parse(c.commit.author.date) < SPLIT ? '준석의 Claude' : c.commit.author.name);
function Face({ who, login }: { who: string; login?: string }) {
  const person = who.replace(/의 Claude$/, '');
  const id = login || LOGIN[person];
  // eslint-disable-next-line @next/next/no-img-element
  return id ? <img src={`https://github.com/${id}.png?size=64`} alt="" width={32} height={32} /> : <span className="noav">{person[0]}</span>;
}

class Limit extends Error { constructor(public until: number) { super('limit'); } }
async function get<T>(path: string): Promise<T> {
  const r = await fetch(API + path, { cache: 'no-store', headers: { accept: 'application/vnd.github+json' } });
  if (r.status === 403 || r.status === 429) throw new Limit(Number(r.headers.get('x-ratelimit-reset') || 0) * 1000 || Date.now() + 600_000);
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

const ago = (s: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(s).getTime()) / 60000));
  return m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.floor(m / 60)}시간 전` : `${Math.floor(m / 1440)}일 전`;
};
const hm = (t: number) => new Date(t).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });

export default function AdminWork() {
  const [works, setWorks] = useState<Work[] | null>(null);
  const [commits, setCommits] = useState<Commit[]>([]);
  const [at, setAt] = useState(0);
  const [err, setErr] = useState('');
  const seen = useRef(new Map<string, unknown>()); // 한 번 읽은 비교 결과는 다시 안 읽음
  const wait = useRef(0);

  const load = useCallback(async () => {
    if (Date.now() < wait.current) return;
    const once = async <T,>(key: string, f: () => Promise<T>): Promise<T> => {
      if (!seen.current.has(key)) seen.current.set(key, await f());
      return seen.current.get(key) as T;
    };
    const names = (c: { files?: { filename: string }[] }) => (c.files || []).map((x) => x.filename);
    try {
      const [cs, ps, refs] = await Promise.all([
        get<Commit[]>('/commits?per_page=30'),
        get<Pull[]>('/pulls?state=open&sort=updated&direction=desc&per_page=10'),
        get<{ ref: string; object: { sha: string } }[]>('/git/matching-refs/heads/work/'),
      ]);
      const main = cs[0]?.sha || '';
      // 작업을 시작한 뒤 사이트에 먼저 반영된 파일
      const movedSince = (base: string) => (base === main ? Promise.resolve([]) : once(`${base}..${main}`, () => get<Cmp>(`/compare/${base}...${main}`).then(names)));
      const fromPulls = ps.map(async (p): Promise<Item> => ({
        key: 'p' + p.number, title: p.title, url: p.html_url, who: p.user.login, login: p.user.login, at: p.updated_at, state: p.draft ? '작업 중' : '승인 기다림',
        mine: await once(p.head.sha, () => get<{ filename: string }[]>(`/pulls/${p.number}/files?per_page=100`).then((f) => f.map((x) => x.filename))),
        moved: await movedSince(p.base.sha),
      }));
      // work/ 로 시작하는 가지 = 요청을 안 거치고 바로 반영하는 사람(준석의 Claude)이 지금 하는 일
      const heads = new Set(ps.map((p) => p.head.sha));
      const fromWork = refs.filter((x) => !heads.has(x.object.sha)).slice(0, 5).map(async (x): Promise<Item | null> => {
        const c = await once('w' + x.object.sha, () => get<Cmp>(`/compare/main...${x.object.sha}`));
        const first = c.commits[0], last = c.commits.at(-1);
        if (!first || !last) return null;
        return { key: x.ref, title: first.commit.message.split('\n')[0], url: `https://github.com/seokj2/ttalkkak/tree/${x.ref.replace('refs/heads/', '')}`, who: label(last), at: last.commit.author.date, state: '작업 중', mine: names(c), moved: await movedSince(c.merge_base_commit.sha) };
      });
      const list = (await Promise.all([...fromWork, ...fromPulls])).filter((x): x is Item => !!x);
      setWorks(list.map((w) => ({
        ...w,
        clash: w.mine.flatMap((file) => {
          const other = list.find((o) => o.key !== w.key && o.mine.includes(file));
          return other ? [{ file, who: `${other.who} 작업 중` }] : w.moved.includes(file) ? [{ file, who: '사이트에 먼저 반영됨' }] : [];
        }),
      })));
      setCommits(cs); setAt(Date.now()); setErr('');
    } catch (e) {
      if (e instanceof Limit) { wait.current = e.until; setErr(`깃허브 조회 한도. ${hm(e.until)}에 다시 불러와요.`); } else setErr('불러오지 못했어요.');
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, EVERY);
    return () => clearInterval(t);
  }, [load]);

  const days = commits.reduce<[string, Commit[]][]>((a, c) => {
    const d = new Date(c.commit.author.date).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
    if (a.at(-1)?.[0] === d) a.at(-1)![1].push(c); else a.push([d, [c]]);
    return a;
  }, []);

  return (
    <>
      <section className="mod">
        <div className="t"><h2>작업 중</h2><button onClick={load}>{at ? `${hm(at)} 새로고침` : '새로고침'}</button></div>
        <div className="b">
          {err && <p className="note">{err}</p>}
          {!works ? !err && <p className="empty">불러오는 중</p> : !works.length ? <p className="empty">진행 중인 작업이 없어요.</p> : (
            <ul className="wk">
              {works.map((w) => (
                <li key={w.key}>
                  <Face who={w.who} login={w.login} />
                  <div>
                    <a href={w.url} target="_blank" rel="noopener">{w.title}</a>
                    <span className="mt"><b>{w.who}</b> {ago(w.at)}{!!w.mine.length && ` · 파일 ${w.mine.length}개`} · {w.state}</span>
                    {w.clash.length > 0 && <ul className="cl"><li><b>같은 파일을 고치고 있어요</b></li>{w.clash.slice(0, 5).map((c) => <li key={c.file}><span className="mono">{c.file}</span> {c.who}</li>)}</ul>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      {!!commits.length && (
        <section className="mod">
          <div className="t"><h2>사이트에 반영됨</h2></div>
          <div className="b">
            {days.map(([d, cs]) => (
              <div key={d} className="wkd">
                <h3>{d}</h3>
                <ul className="wk">
                  {cs.map((c) => (
                    <li key={c.sha}>
                      <Face who={label(c)} login={c.author && c.author.login !== 'claude' ? c.author.login : undefined} />
                      <div>
                        <a href={c.html_url} target="_blank" rel="noopener">{c.commit.message.split('\n')[0]}</a>
                        <span className="mt"><b>{label(c)}</b> {ago(c.commit.author.date)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
