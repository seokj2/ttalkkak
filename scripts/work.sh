#!/bin/bash
# 지금 하는 작업을 관리자 화면 "작업 중"에 올리고 내림 (빈 커밋만 담은 가지, 사이트에는 영향 없음)
# 사용: scripts/work.sh start "무엇을 고치는지" | scripts/work.sh done
set -e
b=work/now-$(git config user.name | md5sum | cut -c1-8)
case "$1" in
  start)
    [ -n "$2" ] || { echo "제목을 적어 주세요"; exit 1; }
    git fetch -q origin main
    m=$(git rev-parse FETCH_HEAD)
    c=$(git commit-tree "$m^{tree}" -p "$m" -m "$2")
    git push -qf origin "$c:refs/heads/$b" ;;
  done) # 가지를 main과 똑같이 맞추면 화면에서 사라짐
    git fetch -q origin main
    git push -qf origin "$(git rev-parse FETCH_HEAD):refs/heads/$b" ;;
  *) echo "start 또는 done"; exit 1 ;;
esac
