// 영상에서 장면이 바뀌는 순간의 화면을 뽑아 8장씩 한 이미지로 묶음. Claude가 읽을 수 있게 하려는 것
// 방식은 딸깍에 있는 claude-real-video 스킬 참고: 장면 전환 + 최소 1초에 한 장
import { execFile } from 'child_process';
import { access, chmod, constants, copyFile, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';

const MAX = 48;

async function bin() {
  const src = join(process.cwd(), 'node_modules/@ffmpeg-installer/linux-x64/ffmpeg');
  if (await access(src, constants.X_OK).then(() => true, () => false)) return src;
  const to = join(tmpdir(), 'ffmpeg-ttkk');
  if (await access(to, constants.X_OK).then(() => true, () => false)) return to;
  const tmp = to + process.pid + Date.now();
  await copyFile(src, tmp);
  await chmod(tmp, 0o755);
  await rename(tmp, to);
  return to;
}
const run = (cmd: string, args: string[]) =>
  new Promise<void>((ok, no) => execFile(cmd, args, { timeout: 90e3, maxBuffer: 4e6 }, (e, _o, err) => (e ? no(new Error((err || e.message).slice(-200))) : ok())));

export async function sheets(video: Buffer): Promise<{ images: string[]; frames: number }> {
  const dir = await mkdtemp(join(tmpdir(), 'reel-'));
  try {
    const ff = await bin(), f = join(dir, 'v.mp4');
    await writeFile(f, video);
    await run(ff, ['-v', 'error', '-protocol_whitelist', 'file', '-t', '180', '-i', f, '-an', '-vf', "fps=4,scale=360:640:force_original_aspect_ratio=decrease,pad=360:640:(ow-iw)/2:(oh-ih)/2,select='isnan(prev_selected_t)+gt(scene,0.12)+gte(t-prev_selected_t,1)'", '-vsync', 'vfr', '-q:v', '3', join(dir, 'a%04d.jpg')]);
    const all = (await readdir(dir)).filter((x) => /^a\d+\.jpg$/.test(x)).sort();
    const keep = all.length <= MAX ? all : Array.from({ length: MAX }, (_, i) => all[Math.floor((i * all.length) / MAX)]);
    if (!keep.length) return { images: [], frames: 0 };
    for (const [i, x] of keep.entries()) await rename(join(dir, x), join(dir, `k${String(i).padStart(4, '0')}.jpg`));
    await run(ff, ['-v', 'error', '-i', join(dir, 'k%04d.jpg'), '-vf', 'tile=4x2', '-vsync', 'vfr', '-q:v', '4', join(dir, 's%02d.jpg')]);
    const out = (await readdir(dir)).filter((x) => /^s\d+\.jpg$/.test(x)).sort();
    return { images: await Promise.all(out.map(async (x) => (await readFile(join(dir, x))).toString('base64'))), frames: keep.length };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
