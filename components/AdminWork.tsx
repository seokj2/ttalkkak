'use client';
// 누가 무엇을 고치고 있는지. 공개 저장소의 깃허브 기록을 관리자 브라우저에서 바로 읽음 (키 없음, 한도 시간당 60번)
import { useCallback, useEffect, useRef, useState } from 'react';

const API = 'https://api.github.com/repos/seokj2/ttalkkak';
const EVERY = 150_000;

type Commit = { sha: string; html_url: string; commit: { message: string; author: { name: string; date: string } }; author: { login: string; avatar_url: string } | null };
type Pull = { number: number; title: string; html_url: string; draft: boolean; updated_at: string; user: { login: string; avatar_url: string }; head: { sha: string }; base: { sha: string } };
type Work = Pull & { files: string[]; clash: { file: string; who: string }[] };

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
  const files = useRef(new Map<string, string[]>()); // 바뀐 파일 목록은 한 번 읽으면 다시 안 읽음
  const wait = useRef(0);

  const load = useCallback(async () => {
    if (Date.now() < wait.current) return;
    const once = async (key: string, f: () => Promise<string[]>) => {
      if (!files.current.has(key)) files.current.set(key, await f());
      return files.current.get(key)!;
    };
    try {
      const [cs, ps] = await Promise.all([get<Commit[]>('/commits?per_page=30'), get<Pull[]>('/pulls?state=open&sort=updated&direction=desc&per_page=10')]);
      const main = cs[0]?.sha || '';
      const list = await Promise.all(ps.map(async (p) => ({
        p,
        mine: await once(p.head.sha, () => get<{ filename: string }[]>(`/pulls/${p.number}/files?per_page=100`).then((f) => f.map((x) => x.filename))),
        // 이 작업을 시작한 뒤 사이트에 먼저 반영된 파일
        moved: p.base.sha === main ? [] : await once(p.base.sha + main, () => get<{ files?: { filename: string }[] }>(`/compare/${p.base.sha}...${main}`).then((c) => (c.files || []).map((x) => x.filename))),
      })));
      setWorks(list.map(({ p, mine, moved }) => ({
        ...p, files: mine,
        clash: mine.flatMap((file) => {
          const other = list.find((o) => o.p.number !== p.number && o.mine.includes(file));
          return other ? [{ file, who: `${other.p.user.login} 작업 중` }] : moved.includes(file) ? [{ file, who: '사이트에 먼저 반영됨' }] : [];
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
                <li key={w.number}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={w.user.avatar_url} alt="" width={32} height={32} />
                  <div>
                    <a href={w.html_url} target="_blank" rel="noopener">{w.title}</a>
                    <span className="mt"><b>{w.user.login}</b> {ago(w.updated_at)} · 파일 {w.files.length}개 · {w.draft ? '작업 중' : '승인 기다림'}</span>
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
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {c.author ? <img src={c.author.avatar_url} alt="" width={32} height={32} /> : <span className="noav">{c.commit.author.name[0]}</span>}
                      <div>
                        <a href={c.html_url} target="_blank" rel="noopener">{c.commit.message.split('\n')[0]}</a>
                        <span className="mt"><b>{c.commit.author.name}</b> {ago(c.commit.author.date)}</span>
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
