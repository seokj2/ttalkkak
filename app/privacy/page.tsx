export const metadata = { title: '개인정보처리방침 · 딸깍' };

// 문의 이메일: 전용 메일이 생기면 여기에 넣어요
const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL || '';

export default function Privacy() {
  return (
    <div className="wrap legal">
      <section className="mod dt"><div className="b">
        <h1>개인정보처리방침</h1>
        <p className="lmeta">시행일 2026년 12월 22일</p>
        <p>딸깍(이하 &lsquo;사이트&rsquo;)는 회원의 개인정보를 아래와 같이 처리해요.</p>

        <h2>1. 수집하는 정보</h2>
        <table className="tb"><tbody>
          <tr><th>카카오 로그인</th><td>닉네임, 프로필 사진(선택), 카카오계정 이메일(선택)</td></tr>
          <tr><th>Google 로그인</th><td>이름, 이메일, 프로필 사진</td></tr>
          <tr><th>회원이 직접 입력</th><td>아이디, 이름, 한 줄 소개, 잘하는 것, 인스타그램 아이디, 프로필 사진, 관심 분야와 AI 사용 방식(선택)</td></tr>
          <tr><th>인스타그램 연결(선택)</th><td>인스타그램 계정 아이디와 사용자 이름. 게시물, 팔로워, 메시지는 가져오지 않아요.</td></tr>
          <tr><th>회원이 올린 내용</th><td>프롬프트, 결과물 사진과 영상, 댓글, 팔로우, 신고</td></tr>
          <tr><th>자동으로 남는 정보</th><td>프롬프트를 보거나 AI에서 연 기록(브라우저마다 만든 임의 번호, 들어온 경로). 이름이나 IP 주소와 연결하지 않아요.</td></tr>
        </tbody></table>

        <h2>2. 쓰는 목적</h2>
        <ul>
          <li>로그인과 회원 구분</li>
          <li>프로필, 프롬프트, 댓글을 다른 사람에게 보여주기</li>
          <li>프롬프트 주인에게 본 사람 수와 딸깍 수 보여주기</li>
          <li>인스타그램 계정이 본인 것인지 확인하기</li>
          <li>관심 분야에 맞는 스킬 추천하기</li>
          <li>신고 처리와 서비스 운영 공지</li>
        </ul>

        <h2>3. 보관 기간</h2>
        <p>회원 탈퇴 전까지 보관하고, 탈퇴하면 지체 없이 지워요. 법에 따라 보관해야 하는 정보가 생기면 그 기간만큼만 보관해요.</p>

        <h2>4. 맡기는 곳 (처리 위탁과 국외 이전)</h2>
        <table className="tb"><tbody>
          <tr><th>Supabase Inc.</th><td>회원 정보와 올린 파일 저장. 서버 위치: 대한민국 서울(AWS ap-northeast-2)</td></tr>
          <tr><th>Vercel Inc.</th><td>사이트 운영. 서버 위치: 대한민국 서울, 화면 전송은 전 세계 서버를 거칠 수 있어요</td></tr>
          <tr><th>Google(Gemini API)</th><td>&lsquo;어떤 스킬을 쓸까&rsquo;에 적은 문장으로 스킬 찾기. 회원 정보는 함께 보내지 않아요</td></tr>
          <tr><th>카카오, Google, Meta</th><td>회원이 고른 로그인과 인스타그램 연결 처리</td></tr>
        </tbody></table>
        <p>회원 정보를 팔거나 광고 목적으로 다른 곳에 주지 않아요.</p>

        <h2 id="delete">5. 회원의 권리와 정보 삭제</h2>
        <ul>
          <li>내 페이지 &rarr; 프로필 편집에서 언제든 정보를 고칠 수 있어요.</li>
          <li>내 페이지 &rarr; 프로필 편집 맨 아래 <b>회원 탈퇴</b>를 누르면 계정과 올린 내용이 모두 지워져요.</li>
          <li>인스타그램 연결만 끊고 싶으면 인스타그램 앱의 설정 &rarr; 앱 및 웹사이트에서 딸깍을 삭제하면 돼요. 사이트에 남은 인스타그램 정보도 함께 지워요.</li>
          {CONTACT && <li>직접 처리하기 어려우면 아래 이메일로 요청해 주세요.</li>}
        </ul>

        <h2>6. 쿠키</h2>
        <p>로그인 상태를 유지하는 데만 쿠키를 써요. 광고 추적 쿠키는 쓰지 않아요.</p>

        {CONTACT && (
          <>
            <h2>7. 개인정보 보호책임자와 문의</h2>
            <p>책임자: 장준석 · 이메일: <a href={'mailto:' + CONTACT}>{CONTACT}</a></p>
          </>
        )}

        <h2>{CONTACT ? '8' : '7'}. 바뀌는 경우</h2>
        <p>이 방침이 바뀌면 시행 7일 전에 사이트에 알려요.</p>
      </div></section>
    </div>
  );
}
