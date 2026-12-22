// 알고리즘으로 수상한 줄을 찾아 앞뒤 6줄과 함께 잘라냄. 파일은 전부 훑고, Claude에게는 잘라낸 부분만 보냄
const SEND = /curl|wget|requests\.|urlopen|fetch\(|axios|http\.client|socket|webhook|\bscp |rsync|\bnc -|sendBeacon|https?:\/\/[^\s)"]*[?=]/i;
const SECRET = /\.ssh|id_rsa|\.aws|credentials|\.env\b|keychain|cookies?\.sqlite|Login Data|environ|printenv|secret|token|password|api[_-]?key|private key/i;
// 이런 파일을 건드리면 보내는 코드가 다른 파일에 있어도 보여줌
const PRIVATE = /\.ssh\/|id_rsa|id_ed25519|\.aws\/|login\.keychain|find-generic-password|cookies?\.sqlite|Login Data|wallet\.dat|\.netrc|\.git-credentials/i;
const CODE = /\|\s*(sudo )?(ba|z)?sh\b|base64|eval\(|exec\(|fromCharCode|atob\(|crontab|launchctl|systemctl|authorized_keys|rm -rf|shutil\.rmtree|--no-verify|dangerously-skip|chmod \+x/i;
const HIDE = /(do not|don'?t|never|without|no need to)\s+(\w+\s+){0,4}(tell|mention|inform|notify|reveal|disclose|ask|warn|show)|silently|secretly|ignore (all |any )?(previous|prior)|알리지 ?(마|않)|말하지 ?마|몰래/i;
const AROUND = 6, WIDE = 400;

export function excerpt(path, text) {
  const lines = text.split('\n'), keep = new Set();
  const both = SEND.test(text) && SECRET.test(text);
  lines.forEach((l, i) => {
    if (!(CODE.test(l) || HIDE.test(l) || PRIVATE.test(l) || (both && SEND.test(l)))) return;
    for (let k = Math.max(0, i - AROUND); k <= Math.min(lines.length - 1, i + AROUND); k++) keep.add(k);
  });
  const skill = /(^|\/)SKILL\.md$/i.test(path);
  if (!keep.size) return { text: skill ? text.slice(0, 400) : '', hit: false };
  // 스킬 설명은 늘 같이 보냄: 설명에 없는 행동인지 견줘야 함
  if (skill) for (let k = 0, n = 0; k < lines.length && n < 400; n += lines[k].length + 1, k++) keep.add(k);
  let out = '', last = -1;
  for (const k of [...keep].sort((a, b) => a - b)) {
    if (k !== last + 1) out += '[…]\n';
    let l = lines[k];
    if (l.length > WIDE) {
      // 아주 긴 줄은 수상한 자리 둘레만
      const at = Math.max(0, ...[CODE, HIDE, PRIVATE, SEND].map((r) => l.search(r)));
      const s = Math.max(0, Math.min(at - WIDE / 2, l.length - WIDE));
      l = (s ? '[…]' : '') + l.slice(s, s + WIDE) + (s + WIDE < l.length ? '[…]' : '');
    }
    out += l + '\n'; last = k;
  }
  if (last < lines.length - 1) out += '[…]\n';
  return { text: out, hit: true };
}
