# 딸깍 같이 만들기

`main`에 들어간 코드는 1~2분 뒤 https://ttalkkak.studio 에 바로 나갑니다. 그래서 모든 작업은 요청(Pull Request)을 거칩니다.

## 작업 순서
1. `main`을 최신으로 받고 새 가지를 만듭니다. 예: `friend/skill-search`
2. 첫 커밋을 올리자마자 **초안 요청(Draft Pull Request)** 을 엽니다. 제목은 "무엇을 고치는지" 한국어로 씁니다. 관리자 화면의 작업 기록에 뜨고, 같은 파일을 고치면 경고가 나옵니다.
3. 수시로 올립니다. 다 되면 `Ready for review`를 누릅니다.
4. 저장소 주인이 승인하면 `main`에 합쳐집니다.

## 내 컴퓨터에서 돌리기
```
npm install
npm run dev
```
로그인·글쓰기를 시험하려면 자기 Supabase 무료 프로젝트를 만들어 `supabase/schema.sql`부터 실행하고, `.env.local`에 `NEXT_PUBLIC_SUPABASE_URL`과 `NEXT_PUBLIC_SUPABASE_ANON_KEY`를 넣습니다. 실제 딸깍 DB는 쓰지 않습니다.

## 지킬 것
- 키·비밀번호는 코드, 요청 글, 메신저 어디에도 쓰지 않습니다.
- 회원이 넣은 주소를 서버가 그대로 열지 않습니다. 허용한 곳만 엽니다.
- 화면에 설명 문구를 덧붙이지 않습니다.
- 새 패키지를 넣을 때는 요청 글에 이유를 씁니다.
- 올리기 전에 `npm run build`가 통과하는지 봅니다. PC와 모바일(390px) 화면을 둘 다 확인합니다.
- DB를 바꿔야 하면 `supabase/`에 SQL 파일을 넣고 요청 글에 적습니다. 실행은 저장소 주인이 합니다.
