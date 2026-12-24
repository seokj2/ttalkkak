'use client';
import { useEffect, useState } from 'react';
import { CLAUDE_MAX, DEFAULT_TRY, GPT_MAX, tryPrompt, tryPromptFit, tryPromptWith, type Skill } from '@/lib/seed';
import { AiButtons } from './RecipeParts';

type F = { name: string; path?: string; text: string };

export default function TrySkill({ r, initial }: { r: Skill; initial: string }) {
  const [t, setT] = useState(initial);
  const [skill, setSkill] = useState(r.sk[0]?.[0] || r.r.split('/')[1]);
  const [files, setFiles] = useState<Record<string, F[]>>({});
  const [names, setNames] = useState<[string, string][]>(r.sk);
  useEffect(() => {
    if (!skill || files[skill]) return;
    fetch(`/api/skill-md?id=${encodeURIComponent(r.id)}&skill=${encodeURIComponent(skill)}`, { signal: AbortSignal.timeout(8000) })
      .then((x) => x.json()).then((j) => {
        setFiles((f) => ({ ...f, [skill]: j.files || [] }));
        // 목록에 적힌 이름이 저장소와 안 맞으면 저장소에 실제로 있는 스킬로 바꿔서 다시 가져옴
        if (!j.files?.length && j.available?.length && !j.available.includes(skill)) {
          setNames(j.available.map((n: string) => [n, r.sk.find((k) => k[0] === n)?.[1] || ''] as [string, string]));
          setSkill(j.available[0]);
        }
      }).catch(() => setFiles((f) => ({ ...f, [skill]: [] })));
  }, [r.id, skill, files]);
  const got = files[skill];
  const task = t.trim() || DEFAULT_TRY;
  const p = got?.length ? tryPromptWith(r, skill, task, got) : tryPrompt(r, task);
  return (
    <>
      <div className="fill">
        {names.length > 1 && (
          <>
            <label htmlFor="trysk">스킬</label>
            <select id="trysk" value={skill} onChange={(e) => setSkill(e.target.value)}>
              {names.map(([n, d]) => <option key={n} value={n}>{d ? `${n} · ${d}` : n}</option>)}
            </select>
          </>
        )}
        <label htmlFor="tryq">하고 싶은 일</label>
        <input id="tryq" value={t} maxLength={120} onChange={(e) => setT(e.target.value)} placeholder="비워두면 예시 하나를 직접 보여줘요" />
      </div>
      <div style={{ marginTop: 10 }}><AiButtons p={p} wait={!got} {...(got?.length ? { gptP: tryPromptFit(r, skill, task, got, GPT_MAX), claudeP: tryPromptFit(r, skill, task, got, CLAUDE_MAX) } : {})} ai={['claude', 'gpt']} rid={'skill-' + r.id} /></div>
      <details className="pd"><summary>보내는 프롬프트 보기</summary><pre className="p">{p}</pre></details>
    </>
  );
}
