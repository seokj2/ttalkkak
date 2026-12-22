# 딸깍 같이 만들기

`main`에 올린 코드는 1~2분 뒤 https://ttalkkak.studio 에 바로 나갑니다. 승인 단계는 없습니다. 올린 사람이 확인까지 맡습니다.

## 작업 순서
1. `git config user.name "OO의 Claude"`로 이름을 정합니다. 이메일은 자기 GitHub 계정 것이어야 합니다.
2. `scripts/work.sh start "무엇을 고치는지"`를 실행합니다. 관리자 화면의 작업 기록에 뜹니다.
3. 올리기 직전에 `git pull --rebase origin main`으로 상대가 올린 것을 받습니다. 겹치면 상대 것을 지우지 말고 합칩니다.
4. `npx tsc --noEmit`과 `npm run build`가 통과하면 `main`에 올립니다.
5. 실제 사이트를 확인하고 `scripts/work.sh done`을 실행합니다. 깨졌으면 `git revert`로 바로 되돌립니다.

## 내 컴퓨터에서 돌리기
```
npm install
npm run dev
```
로그인·글쓰기를 시험하려면 자기 Supabase 무료 프로젝트를 만들어 `supabase/schema.sql`부터 실행하고, `.env.local`에 `NEXT_PUBLIC_SUPABASE_URL`과 `NEXT_PUBLIC_SUPABASE_ANON_KEY`를 넣습니다. 실제 딸깍 DB는 쓰지 않습니다.

## 지킬 것
- 키·비밀번호는 코드, 커밋 글, 메신저 어디에도 쓰지 않습니다.
- 회원이 넣은 주소를 서버가 그대로 열지 않습니다. 허용한 곳만 엽니다.
- 화면에 설명 문구를 덧붙이지 않습니다.
- 새 패키지를 넣을 때는 커밋 글에 이유를 씁니다.
- 올리기 전에 `npm run build`가 통과하는지 봅니다. PC와 모바일(390px) 화면을 둘 다 확인합니다.
- DB를 바꿔야 하면 `supabase/`에 SQL 파일을 넣고 저장소 주인에게 알립니다. 실행은 저장소 주인이 합니다.
