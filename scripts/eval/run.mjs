// 스킬 자동 검증: 같은 요청을 "스킬 없이"와 "스킬 써서" 따로 실행하고, 결과물을 찍어 AI가 눈가림 심사한 뒤 딸깍 DB에 올림.
// GitHub Actions(.github/workflows/skill-eval.yml)에서 돌아감. Claude Code는 구독 토큰(CLAUDE_CODE_OAUTH_TOKEN)으로 실행.
// 사용: node scripts/eval/run.mjs [owner/repo] [과제 번호]
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';

const SB = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!process.env.EVAL_DRY && (!SB || !KEY || !process.env.CLAUDE_CODE_OAUTH_TOKEN)) { console.error('SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, CLAUDE_CODE_OAUTH_TOKEN 이 필요해요'); process.exit(1); }
const H = { apikey: KEY, authorization: `Bearer ${KEY}` };
const ROOT = process.cwd();
const TASKS = JSON.parse(readFileSync(join(ROOT, 'scripts/eval/tasks.json'), 'utf8'));
const MODEL = process.env.EVAL_MODEL || 'sonnet';
const RUN_URL = process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : null;

const rest = async (path, init = {}) => {
  const r = await fetch(`${SB}/rest/v1/${path}`, { ...init, headers: { ...H, 'content-type': 'application/json', ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`${path} ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
};

// 1. 어떤 스킬을 볼지 정하기
async function pick(arg) {
  if (process.env.EVAL_DRY) return { r: arg, out: '화면' };
  const seed = JSON.parse(readFileSync(join(ROOT, 'data/seed.json'), 'utf8')).skills.map((s) => ({ r: s.r, out: s.out, st: s.st }));
  const extra = (await rest('skills_extra?select=r,st,checks,status&status=eq.live')).map((s) => ({ r: s.r, out: s.checks?.out, st: s.st }));
  const all = [...seed, ...extra.filter((e) => !seed.some((s) => s.r.toLowerCase() === e.r.toLowerCase()))];
  if (arg) {
    const s = all.find((x) => x.r.toLowerCase() === arg.toLowerCase());
    return { r: s?.r || arg, out: process.env.EVAL_OUT || s?.out || '화면' };
  }
  const done = new Set((await rest('skill_evals?select=repo')).map((x) => x.repo.toLowerCase()));
  const next = all.filter((s) => TASKS[s.out] && !done.has(s.r.toLowerCase())).sort((a, b) => b.st - a.st)[0];
  if (!next) throw new Error('검증할 스킬이 남아 있지 않아요');
  return next;
}

// 2. 스킬 저장소에서 SKILL.md 가 있는 폴더를 .claude/skills 로 복사
function install(repo, dest) {
  const src = `/tmp/src-${randomUUID()}`;
  execFileSync('git', ['clone', '--depth', '1', `https://github.com/${repo}.git`, src], { stdio: 'inherit' });
  const found = [];
  const walk = (d, depth) => {
    if (depth > 6 || basename(d) === '.git' || basename(d) === 'node_modules') return;
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (f === 'SKILL.md') found.push(d);
      else if (statSync(p).isDirectory()) walk(p, depth + 1);
    }
  };
  walk(src, 0);
  // 같은 이름은 경로가 짧은 것(원본)만
  const byName = new Map();
  for (const d of found.sort((a, b) => a.length - b.length)) {
    const name = basename(d) === basename(src) ? repo.split('/')[1] : basename(d);
    if (!byName.has(name)) byName.set(name, d);
  }
  if (!byName.size) throw new Error('SKILL.md 를 찾지 못했어요');
  for (const [name, d] of [...byName].slice(0, 30)) cpSync(d, join(dest, '.claude/skills', name), { recursive: true });
  rmSync(src, { recursive: true, force: true });
  return [...byName.keys()];
}

// 3. Claude Code 한 번 실행 (구독 토큰). 결과 JSON 에서 토큰·시간을 꺼냄
function claude(cwd, prompt, maxTurns = 80) {
  const t = Date.now();
  const r = spawnSync('claude', ['-p', prompt, '--output-format', 'json', '--model', MODEL, '--dangerously-skip-permissions', '--max-turns', String(maxTurns), '--no-session-persistence'], {
    cwd, encoding: 'utf8', timeout: 25 * 60 * 1000, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, ANTHROPIC_API_KEY: '' },
  });
  let j = {};
  try { j = JSON.parse(r.stdout); } catch { console.error('claude 출력 읽기 실패', r.status, r.error?.message, r.stdout?.slice(-1500), r.stderr?.slice(-1500)); }
  console.log(`claude 실행 끝 (${cwd.split('/').pop()}): 종료코드 ${r.status}, ${Math.round((Date.now() - t) / 1000)}초, 턴 ${j.num_turns ?? '-'}, 오류 ${j.is_error ? String(j.result || '').slice(0, 300) : '없음'}`);
  const u = j.usage || {};
  return {
    text: String(j.result || ''),
    usage: {
      in: (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0),
      out: u.output_tokens || 0,
      cost: Math.round((j.total_cost_usd || 0) * 100) / 100,
      turns: j.num_turns || 0,
      ms: Date.now() - t,
    },
    ok: r.status === 0 && !j.is_error,
  };
}

const findHtml = (d) => {
  if (existsSync(join(d, 'index.html'))) return join(d, 'index.html');
  const f = readdirSync(d).find((x) => x.endsWith('.html'));
  return f ? join(d, f) : null;
};

async function shoot(html, outDir, tag) {
  const { chromium } = await import('playwright');
  const b = await chromium.launch();
  const res = {};
  for (const [w, h, k] of [[1280, 800, 'desktop'], [390, 844, 'mobile']]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    p.on('dialog', (d) => d.dismiss());
    await p.goto('file://' + html);
    await p.waitForTimeout(1500);
    const file = join(outDir, `${tag}-${k}.png`);
    await p.screenshot({ path: file, fullPage: k === 'mobile' });
    await p.screenshot({ path: join(outDir, `${tag}-${k}-first.png`) });
    res[k] = file;
    await p.close();
  }
  await b.close();
  return res;
}

async function upload(file, path) {
  const r = await fetch(`${SB}/storage/v1/object/media/${path}`, { method: 'POST', headers: { ...H, 'content-type': 'image/png', 'x-upsert': 'true' }, body: readFileSync(file) });
  if (!r.ok) throw new Error('upload ' + r.status + ' ' + (await r.text()));
  return `${SB}/storage/v1/object/public/media/${path}`;
}

// 4. 눈가림 심사: 고정된 한국인 가상 사용자 100명이 A/B(어느 쪽이 스킬인지 모름)를 보고 하나씩 고름. 10명씩 묶어 10번 실행
const PERSONAS = JSON.parse(readFileSync(join(ROOT, 'scripts/eval/personas.json'), 'utf8'));
const who = (p) => `${p.id}. ${p.age}세 ${p.sex}, ${p.region} 사는 ${p.job}(${p.house}). AI ${p.ai}, 스마트폰 ${p.digital || '보통'}, 주로 ${p.device === "폰" ? "폰으로" : "PC로"} 봄. 자주 쓰는 앱 ${(p.apps || []).join('·')}. ${p.trust || ''} 보고 믿음. ${(p.annoy || []).join('·')} 싫어함. 돈은 ${p.money || '적당히'}. ${p.trait}`;

function judge(task, out, dir) {
  const files = out === '화면'
    ? 'A: A-desktop-first.png(PC 첫 화면), A-mobile.png(폰 전체)\nB: B-desktop-first.png, B-mobile.png (이 폴더의 이미지 파일을 직접 열어 보세요)'
    : 'A: A.md\nB: B.md';
  const votes = [], usage = { in: 0, out: 0, cost: 0, turns: 0, ms: 0 };
  for (let i = 0; i < PERSONAS.length; i += 10) {
    const group = PERSONAS.slice(i, i + 10);
    const prompt = `같은 요청으로 만든 결과물 두 개가 있어. 아래 한국 사람 10명이 각자 자기 입장이 되어 실제로 쓸 쪽을 하나 골라.
요청: """${task}"""
${files}

사람들:
${group.map(who).join('\n')}

규칙: 각 사람의 나이·직업·AI 경험·기기·성향대로 판단해. 서로 의견을 맞추지 마. ${out === '화면' ? '폰으로 보는 사람은 폰 화면을 기준으로 봐.' : ''} 정말 차이를 못 느끼면 "같음".
why 는 그 사람 말투로 25자 안쪽 한 문장.
JSON 배열만 출력: [{"id":번호,"pick":"A"|"B"|"같음","why":"..."}]`;
    const r = claude(dir, prompt, 15);
    for (const k of Object.keys(usage)) usage[k] += r.usage[k] || 0;
    const m = r.text.match(/\[[\s\S]*\]/);
    try { for (const v of JSON.parse(m[0])) if (group.some((p) => p.id === v.id)) votes.push(v); } catch { console.error('심사 묶음 읽기 실패', i); }
  }
  usage.cost = Math.round(usage.cost * 100) / 100;
  return { votes, usage };
}

function tally(votes, A) {
  const side = (v) => (v.pick === 'A' ? A : v.pick === 'B' ? (A === 'skill' ? 'plain' : 'skill') : 'same');
  const by = (key) => {
    const o = {};
    for (const v of votes) { const p = PERSONAS.find((x) => x.id === v.id); const k = p?.[key] || '?'; o[k] ||= { plain: 0, skill: 0, same: 0 }; o[k][side(v)]++; }
    return o;
  };
  const c = { plain: 0, skill: 0, same: 0 };
  for (const v of votes) c[side(v)]++;
  const n = votes.length || 1;
  const winner = Math.abs(c.skill - c.plain) < n * 0.1 ? 'tie' : c.skill > c.plain ? 'skill' : 'plain';
  const quote = (s) => votes.filter((v) => side(v) === s).slice(0, 4).map((v) => { const p = PERSONAS.find((x) => x.id === v.id); return `${p.age}세 ${p.job}: ${v.why}`; });
  return { winner, plain: c.plain, skill: c.skill, same: c.same, total: votes.length, byAge: by('group'), byAi: by('ai'), byDevice: by('device'),
    quotes: { skill: quote('skill'), plain: quote('plain') }, reasons: [...quote('skill').slice(0, 2), ...quote('plain').slice(0, 2)],
    votes: votes.map((v) => ({ id: v.id, side: side(v), why: v.why })) };
}

async function main() {
  const [argRepo, argTask] = process.argv.slice(2);
  const s = await pick(argRepo && argRepo !== '-' ? argRepo : '');
  const list = TASKS[s.out];
  if (!list) throw new Error(`'${s.out}' 결과물은 아직 자동 검증을 못 해요 (화면·글만 가능)`);
  const task = list[Number(argTask) || 0] || list[0];
  console.log(`검증: ${s.r} (${s.out})\n과제: ${task}`);

  const id = randomUUID();
  const work = `/tmp/eval-${id}`, plainDir = join(work, 'plain'), skillDir = join(work, 'skill'), judgeDir = join(work, 'judge');
  for (const d of [plainDir, skillDir, judgeDir]) mkdirSync(d, { recursive: true });
  const names = install(s.r, skillDir);
  console.log('설치한 스킬:', names.join(', '));
  if (process.env.EVAL_DRY) { console.log(readdirSync(join(skillDir, '.claude/skills'))); return; }

  // 같은 요청. 스킬 쪽에만 설치된 스킬을 쓰라는 한 줄을 붙임 (자동으로 안 불릴 때를 막기 위해)
  const plain = claude(plainDir, task);
  const skill = claude(skillDir, `${task}\n\n이 프로젝트의 .claude/skills 에 설치된 스킬(${names.slice(0, 8).join(', ')}) 중 이 작업에 맞는 것을 먼저 읽고 그 방식대로 해 줘.`);

  const row = { id, repo: s.r, task, out: s.out, run_url: RUN_URL, note: `모델: ${MODEL}`, plain: { usage: plain.usage, ok: plain.ok }, skill: { usage: skill.usage, ok: skill.ok }, status: 'pending' };
  const swap = Math.random() < 0.5; // true 면 A=스킬
  const A = swap ? 'skill' : 'plain', B = swap ? 'plain' : 'skill';
  const dirs = { plain: plainDir, skill: skillDir };

  if (s.out === '화면') {
    for (const k of ['plain', 'skill']) {
      const html = findHtml(dirs[k]);
      if (!html) { row[k].missing = true; continue; }
      const shots = await shoot(html, work, k);
      row[k].imgs = { desktop: await upload(shots.desktop.replace('.png', '-first.png'), `evals/${id}/${k}-desktop.png`), mobile: await upload(shots.mobile, `evals/${id}/${k}-mobile.png`) };
      const tag = k === A ? 'A' : 'B';
      cpSync(shots.desktop.replace('.png', '-first.png'), join(judgeDir, `${tag}-desktop-first.png`));
      cpSync(shots.mobile, join(judgeDir, `${tag}-mobile.png`));
    }
  } else {
    for (const k of ['plain', 'skill']) {
      const f = join(dirs[k], 'result.md');
      const text = existsSync(f) ? readFileSync(f, 'utf8') : (k === 'plain' ? plain : skill).text;
      row[k].text = text.slice(0, 20000);
      writeFileSync(join(judgeDir, `${k === A ? 'A' : 'B'}.md`), text);
    }
  }

  console.log('결과 파일:', 'plain', readdirSync(plainDir).join(','), '/ skill', readdirSync(skillDir).filter((f) => f !== '.claude').join(','));
  if (row.plain.missing || row.skill.missing) {
    row.status = 'failed';
    row.note = '결과 파일이 안 나온 쪽이 있어요';
  } else {
    const j = judge(task, s.out, judgeDir);
    row.judge = { ...tally(j.votes, A), usage: j.usage, panel: 100 };
  }
  await rest('skill_evals', { method: 'POST', body: JSON.stringify(row), headers: { prefer: 'return=minimal' } });
  console.log('저장했어요:', id, JSON.stringify(row.judge));
  rmSync(work, { recursive: true, force: true });
}

main().catch(async (e) => {
  console.error(e);
  process.exit(1);
});
