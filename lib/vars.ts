// 프롬프트 속 빈칸 찾기·채우기, 비슷한 프롬프트 찾기.
// prompts.chat(src/lib/variable-detection.ts, src/lib/similarity.ts, MIT License,
// Copyright (c) 2022-present Fatih Kadir Akin and contributors)을 참고해 한글 빈칸에 맞게 고침.

export type Var = { key: string; name: string; def: string };

const NAME = '[가-힣A-Za-z_][가-힣A-Za-z0-9_ ·]{0,19}';
// {{이름}} · {{이름:기본값}} · ${이름:기본값} · [[이름]] · [이름] (짧은 한 단어 묶음만)
const PATTERNS = [
  new RegExp(`\\{\\{\\s*(${NAME}?)\\s*(?::\\s*([^}]*?))?\\s*\\}\\}`, 'g'),
  new RegExp(`\\$\\{\\s*(${NAME}?)\\s*(?::\\s*([^}]*?))?\\s*\\}`, 'g'),
  new RegExp(`\\[\\[\\s*(${NAME}?)\\s*(?::\\s*([^\\]]*?))?\\s*\\]\\]`, 'g'),
  new RegExp(`(?<!\\[)\\[\\s*(${NAME}?)\\s*\\](?![\\](])`, 'g'),
];

// 한 줄에 그것만 있는 [제목]은 빈칸이 아니라 소제목
const heading = (text: string, at: number, len: number) => {
  const s = text.lastIndexOf('\n', at - 1) + 1, e = text.indexOf('\n', at + len);
  return text.slice(s, e < 0 ? undefined : e).trim().length === len;
};

// 코드 블록(```…```)과 `인라인 코드` 위치
const codeAt = (text: string) => {
  const r: [number, number][] = [];
  for (const m of text.matchAll(/```[\s\S]*?(```|$)|`[^`\n]+`/g)) r.push([m.index!, m.index! + m[0].length]);
  return r;
};

// 대괄호 꼴([이름], [[이름]])은 소제목·코드·체크박스·한 글자([x], arr[i])면 빈칸이 아님
function skip(pi: number, name: string, text: string, at: number, len: number, code: [number, number][]) {
  if (pi < 2) return false;
  if (name.length < 2) return true;
  if (code.some(([a, b]) => at >= a && at < b)) return true;
  return pi === 3 && heading(text, at, len);
}

export function findVars(text: string): Var[] {
  const out: Var[] = [];
  const code = codeAt(text);
  for (const [pi, re] of PATTERNS.entries()) {
    for (const m of text.matchAll(re)) {
      const name = m[1].trim();
      if (!name || /^\d+$/.test(name)) continue;
      if (skip(pi, name, text, m.index!, m[0].length, code)) continue;
      if (!out.some((v) => v.name === name)) out.push({ key: name, name, def: (m[2] || '').trim() });
    }
  }
  return out.slice(0, 8);
}

export function fillVars(text: string, vals: Record<string, string>) {
  let t = text;
  for (const [pi, re] of PATTERNS.entries()) {
    const code = codeAt(t);
    t = t.replace(re, (all: string, n: string, ...rest: unknown[]) => {
      const i = rest.findIndex((x) => typeof x === 'number');
      const d = i > 0 ? rest[0] : undefined, at = rest[i] as number, whole = rest[i + 1] as string;
      if (skip(pi, n.trim(), whole, at, all.length, code)) return all;
      const v = vals[n.trim()]?.trim();
      return v || (typeof d === 'string' && d.trim() ? d.trim() : all);
    });
  }
  return t;
}

const norm = (s: string) => s.replace(/\{\{[^}]*\}\}|\$\{[^}]*\}|\[[^\]]*\]/g, ' ').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

// 단어 겹침 비율 (0~1)
export function similarity(a: string, b: string) {
  const A = new Set(norm(a).split(' ').filter(Boolean)), B = new Set(norm(b).split(' ').filter(Boolean));
  if (!A.size || !B.size) return 0;
  let n = 0;
  A.forEach((w) => B.has(w) && n++);
  return n / (A.size + B.size - n);
}
