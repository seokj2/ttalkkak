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

// 4. 눈가림 심사: 어느 쪽이 스킬인지 모르게 A/B 를 섞어서 비교
function judge(task, out, a, b, dir) {
  const files = out === '화면'
    ? `A: A-desktop-first.png, A-mobile.png\nB: B-desktop-first.png, B-mobile.png (모두 이 폴더에 있어요. 이미지 파일을 직접 열어 보세요)`
    : `A: A.md\nB: B.md`;
  const prompt = `두 결과물을 같은 요청으로 만들었어. 어느 쪽이 요청을 더 잘 해냈는지 냉정하게 심사해.
요청: """${task}"""
${files}

기준: 요청한 내용이 다 들어갔는지, 실제로 쓸 수 있는 완성도인지, ${out === '화면' ? '화면 디자인 품질(뻔한 AI 티가 나는지, 휴대폰에서 깨지지 않는지)' : '글의 자연스러움과 정확함(AI 티, 빠진 내용)'}.
점수는 각 10점 만점. 차이가 작으면 tie 로 해.
JSON 한 줄만 출력: {"winner":"A"|"B"|"tie","A":점수,"B":점수,"reasons":["한국어 한 문장", "...", "..."]}`;
  const r = claude(dir, prompt, 20);
  const m = r.text.match(/\{[\s\S]*\}/);
  try { return { ...JSON.parse(m[0]), usage: r.usage }; } catch { return { winner: 'tie', A: 0, B: 0, reasons: ['심사 결과를 읽지 못했어요'], usage: r.usage }; }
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
    const j = judge(task, s.out, A, B, judgeDir);
    const map = (w) => (w === 'A' ? A : w === 'B' ? B : 'tie');
    row.judge = { winner: map(j.winner), plain: j[A === 'plain' ? 'A' : 'B'], skill: j[A === 'skill' ? 'A' : 'B'], reasons: (j.reasons || []).map((x) => String(x).replace(/\bA\b/g, `[${A === 'skill' ? '스킬' : '없이'}]`).replace(/\bB\b/g, `[${B === 'skill' ? '스킬' : '없이'}]`)), usage: j.usage };
  }
  await rest('skill_evals', { method: 'POST', body: JSON.stringify(row), headers: { prefer: 'return=minimal' } });
  console.log('저장했어요:', id, JSON.stringify(row.judge));
  rmSync(work, { recursive: true, force: true });
}

main().catch(async (e) => {
  console.error(e);
  process.exit(1);
});
