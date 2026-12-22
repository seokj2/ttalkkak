# 딸깍 작업 규칙 (사람과 Claude 모두)

자세한 협업 방법은 `CONTRIBUTING.md`.

- **누구의 Claude인지 표시:** 커밋하기 전에 `git config user.name "OO의 Claude"`로 설정합니다. 예: `준석의 Claude`. 그냥 `Claude`로 두지 않습니다.
- **작업 시작을 알리기:** 관리자 화면의 "작업 기록"에 뜨게 합니다.
  - `scripts/work.sh start "무엇을 고치는지"` → 끝나면 `scripts/work.sh done`. 누구의 Claude든 똑같이 `main`에 바로 올립니다.
  - 올리기 직전에 `git pull --rebase origin main`을 하고, 상대가 고친 것을 덮어쓰지 않습니다. `main`에 강제로 올리지(force push) 않습니다.
- `main`은 1~2분 뒤 실제 사이트에 나갑니다. 올리기 전에 `npx tsc --noEmit`과 `npm run build`를 통과시키고, 올린 뒤 실제 사이트를 PC와 모바일 화면으로 확인합니다.
- 키·비밀번호를 코드나 기록에 쓰지 않습니다. 회원이 넣은 주소를 서버가 그대로 열지 않습니다.
- 화면에 안내·설명 문구를 덧붙이지 않습니다.
