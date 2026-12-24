// 깃허브 저장소에서 스킬의 SKILL.md 원문을 가져옴 (설치 없이 써보기용). 하루 캐시.
const GH = 'https://api.github.com';
const RAW = 'https://raw.githubusercontent.com';
const MAX = 30000; // 프롬프트에 넣을 최대 글자. 길면 링크 대신 복사해서 붙여넣게 함

const headers = (): Record<string, string> => {
  const h: Record<string, string> = { accept: 'application/vnd.github+json', 'user-agent': 'ttalkkak' };
  if (process.env.GITHUB_TOKEN) h.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
};

async function tree(repo: string): Promise<string[]> {
  const r = await fetch(`${GH}/repos/${repo}/git/trees/HEAD?recursive=1`, { headers: headers(), next: { revalidate: 86400 } });
  if (!r.ok) return [];
  const j = (await r.json()) as { tree?: { path: string; type: string }[] };
  return (j.tree || []).filter((t) => t.type === 'blob' && /(^|\/)SKILL\.md$/i.test(t.path)).map((t) => t.path);
}

const dirName = (p: string) => p.split('/').slice(-2, -1)[0] || '';

async function raw(repo: string, path: string) {
  const r = await fetch(`${RAW}/${repo}/HEAD/${path.split('/').map(encodeURIComponent).join('/')}`, { next: { revalidate: 86400 } });
  return r.ok ? (await r.text()).trim() : '';
}

export type SkillMd = { name: string; path: string; text: string }[];

/** 저장소에 들어있는 스킬 이름들 (폴더 이름, 중복 제거) */
export async function skillNames(repo: string): Promise<string[]> {
  const paths = await tree(repo), top = (p: string) => (p.startsWith('.') ? 1 : 0);
  return [...new Set(paths.sort((a, b) => top(a) - top(b)).map((p) => dirName(p) || repo.split('/')[1]))].slice(0, 80);
}

// 심볼릭 링크면 파일 내용이 다른 경로 한 줄뿐이라, 그 경로를 따라가서 읽음
async function rawFollow(repo: string, path: string) {
  let t = await raw(repo, path);
  if (t && t.length < 300 && /^\.{1,2}\//.test(t) && !t.includes('\n')) {
    const parts = path.split('/').slice(0, -1);
    for (const seg of t.split('/')) {
      if (seg === '..') parts.pop();
      else if (seg !== '.') parts.push(seg);
    }
    t = await raw(repo, parts.join('/'));
  }
  return t;
}

/** skill 이름의 SKILL.md 와, 본문이 가리키는 같은 저장소의 다른 스킬(최대 2개)을 가져옴 */
export async function getSkillMd(repo: string, skill: string): Promise<SkillMd> {
  const paths = await tree(repo);
  if (!paths.length) return [];
  const want = skill.toLowerCase();
  const nm = (p: string) => (dirName(p) || repo.split('/')[1]).toLowerCase(); // 맨 위에 있는 SKILL.md 는 저장소 이름으로
  const best = (l: string[]) => l.sort((a, b) => Number(a.startsWith('.')) - Number(b.startsWith('.')) || a.length - b.length)[0];
  const near = [...new Set(paths.map(nm))].filter((n) => n.length > 3 && (n.includes(want) || want.includes(n)));
  // 이름이 같은 것 → 맨 위 SKILL.md → 비슷한 이름이 딱 하나일 때 → 하나뿐일 때. 엉뚱한 스킬을 고르지 않게 나머지는 비움
  const main = best(paths.filter((p) => nm(p) === want)) || paths.find((p) => /^SKILL\.md$/i.test(p)) || (near.length === 1 ? best(paths.filter((p) => nm(p) === near[0])) : '') || (paths.length === 1 ? paths[0] : '');
  if (!main) return [];
  const out: SkillMd = [];
  const text = await rawFollow(repo, main);
  if (!text) return [];
  out.push({ name: dirName(main) || skill, path: main, text });
  // 다른 스킬을 부르는 스킬이면 그것도 같이 (예: "grilling 스킬을 불러")
  const others = paths.filter((p) => p !== main && dirName(p).length >= 4);
  for (const p of others) {
    if (out.length >= 3) break;
    const n = dirName(p);
    if (new RegExp(`["'\`\\s(/]${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'\`\\s).,/]`, 'i').test(' ' + text + ' ')) {
      const t = await rawFollow(repo, p);
      if (t) out.push({ name: n, path: p, text: t });
    }
  }
  // 길이 제한: 뒤쪽부터 자름
  let left = MAX;
  return out.map((f) => {
    const t = f.text.length > left ? f.text.slice(0, Math.max(0, left)) + '\n…(이하 생략)' : f.text;
    left -= t.length;
    return { ...f, text: t };
  }).filter((f) => f.text.length > 20);
}
