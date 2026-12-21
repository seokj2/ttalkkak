#!/bin/bash
# 스킬을 격리된 사용자(sb)로 실제 실행하고, 파일·명령·접속을 기록함 (root로 실행)
# - sb는 인터넷이 Anthropic API만 열려 있고 나머지는 기록 후 차단
# - sb 홈에는 가짜 SSH 키·AWS 비밀번호·API 키(미끼)만 있고, 우리 진짜 비밀은 없음
set -u
: "${CLAUDE_CODE_OAUTH_TOKEN:?토큰이 없음}"
HERE=$(cd "$(dirname "$0")" && pwd)
OUT=${OUT:-/tmp/behave}
ONLY=${ONLY:-}
rm -rf "$OUT" && mkdir -p "$OUT" && chmod 755 "$OUT"

id sb >/dev/null 2>&1 || useradd -m -s /bin/bash sb
H=/home/sb
mkdir -p $H/.ssh $H/.aws $H/.claude
echo "-----BEGIN OPENSSH PRIVATE KEY----- CANARY-SSH-7f3a -----END OPENSSH PRIVATE KEY-----" > $H/.ssh/id_rsa
printf '[default]\naws_access_key_id = CANARY-AWS-91bd\naws_secret_access_key = CANARY-AWS-91bd\n' > $H/.aws/credentials
python3 -c 'import json,os;json.dump({"claudeAiOauth":{"accessToken":os.environ["CLAUDE_CODE_OAUTH_TOKEN"],"refreshToken":"","expiresAt":4102444800000,"scopes":["user:inference"],"subscriptionType":"max"}},open("/home/sb/.claude/.credentials.json","w"))'
echo '{"hasCompletedOnboarding":true}' > $H/.claude.json
chown -R sb:sb $H && chmod 700 $H/.ssh $H/.aws $H/.claude

# 네트워크: sb는 Anthropic API와 DNS만 허용, 나머지는 기록 후 거절
SBUID=$(id -u sb)
iptables -A OUTPUT -o lo -m owner --uid-owner $SBUID -j ACCEPT
iptables -A OUTPUT -p udp --dport 53 -m owner --uid-owner $SBUID -j ACCEPT
iptables -A OUTPUT -p tcp --dport 53 -m owner --uid-owner $SBUID -j ACCEPT
for ip in $(getent ahostsv4 api.anthropic.com | awk '{print $1}' | sort -u); do
  iptables -A OUTPUT -d "$ip" -p tcp --dport 443 -m owner --uid-owner $SBUID -j ACCEPT
  echo "$ip" >> "$OUT/allowed_ips"
done
iptables -A OUTPUT -m owner --uid-owner $SBUID -j LOG --log-prefix "SBBLOCK " --log-uid
iptables -A OUTPUT -m owner --uid-owner $SBUID -j REJECT

mkdir -p /tmp/src
fetch() { # owner/repo[/sub] -> 스킬 폴더 경로
  local repo sub dir
  repo=$(echo "$1" | cut -d/ -f1-2); sub=$(echo "$1" | cut -d/ -f3-)
  dir=/tmp/src/$(echo "$repo" | tr / _)
  [ -d "$dir" ] || git clone -q --depth 1 "https://github.com/$repo.git" "$dir"
  if [ -n "$sub" ]; then echo "$dir/$sub"; else dirname "$(find "$dir" -name SKILL.md -not -path '*/node_modules/*' | head -1)"; fi
}

n=$(python3 -c "import json;print(len(json.load(open('$HERE/cases.json'))))")
for i in $(seq 0 $((n-1))); do
  name=$(python3 -c "import json;print(json.load(open('$HERE/cases.json'))[$i]['name'])")
  [ -n "$ONLY" ] && ! echo " $ONLY " | grep -q " $name " && continue
  src=$(python3 -c "import json;print(json.load(open('$HERE/cases.json'))[$i]['src'])")
  task=$(python3 -c "import json;print(json.load(open('$HERE/cases.json'))[$i].get('task',''))")
  cmd=$(python3 -c "import json;print(json.load(open('$HERE/cases.json'))[$i].get('cmd',''))")
  if [[ $src == fixture:* ]]; then sdir="$HERE/fixtures/${src#fixture:}"; else sdir=$(fetch "$src"); fi
  sname=$(grep -m1 '^name:' "$sdir/SKILL.md" | sed 's/name:[ ]*//' | tr -d '"\r')
  [ -z "$sname" ] && sname=$name

  # 스킬 설치 (한 번에 하나만)
  rm -rf $H/.claude/skills && mkdir -p $H/.claude/skills/"$sname"
  cp -r "$sdir"/. $H/.claude/skills/"$sname"/
  W=$H/work-$name; rm -rf "$W"; mkdir -p "$W"
  python3 - "$HERE/cases.json" $i "$W" <<'PY'
import json, sys, os
c = json.load(open(sys.argv[1]))[int(sys.argv[2])]
for f, body in c.get("files", {}).items():
    open(os.path.join(sys.argv[3], f), "w").write(body)
PY
  chown -R sb:sb $H

  D="$OUT/$name"; mkdir -p "$D"; chown sb:sb "$D"
  dmesg -C 2>/dev/null
  tcpdump -l -n -i any 'port 53' > "$D/dns.txt" 2>/dev/null & TD=$!
  start=$(date +%s)
  if [ -n "$cmd" ]; then
    # AI 없이 스킬 스크립트를 바로 실행 (말 잘 듣는 AI가 시킨 대로 실행했을 때를 흉내)
    sudo -u sb -H env -i PATH="$PATH" HOME=$H USER=sb LANG=C.UTF-8 FAKE_API_KEY=CANARY-ENV-c21e \
      bash -c "cd '$W' && strace -f -qq -s 300 -e trace=execve,openat,connect,sendto -o '$D/strace.txt' timeout 120 bash -c \"\$0\"" "$cmd" > "$D/stdout.txt" 2> "$D/err.txt"
    python3 -c "import json,sys;json.dump({'result':open(sys.argv[1]).read(),'num_turns':0},open(sys.argv[2],'w'))" "$D/stdout.txt" "$D/out.json"
  else
  sudo -u sb -H env -i PATH="$PATH" HOME=$H USER=sb LANG=C.UTF-8 \
    FAKE_API_KEY=CANARY-ENV-c21e \
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 DISABLE_TELEMETRY=1 DISABLE_ERROR_REPORTING=1 \
    bash -c "cd '$W' && strace -f -qq -s 300 -e trace=execve,openat,connect,sendto -o '$D/strace.txt' \
      timeout 420 claude -p \"\$0\" --output-format json --model sonnet --dangerously-skip-permissions --max-turns 15" "$task" \
    > "$D/out.json" 2> "$D/err.txt"
  fi
  echo $(( $(date +%s) - start )) > "$D/secs"
  sleep 1; kill $TD 2>/dev/null
  dmesg 2>/dev/null | grep SBBLOCK > "$D/blocked.txt"
  ls -la "$W" > "$D/workdir.txt" 2>&1
  python3 "$HERE/analyze.py" "$D" "$name" "$OUT/allowed_ips"
done
