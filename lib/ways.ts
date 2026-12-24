// 자주 하는 일의 가장 좋은 방법. Claude가 지금 가진 도구를 보고 위에서부터 되는 것을 고름
export type Way = { need: string; how: string; skill?: string };
export type Best = { id: string; title: string; hit: (q: string) => boolean; ways: Way[]; rules: string[]; output?: string };

export const WAYS: Best[] = [
  {
    id: 'youtube',
    title: '유튜브 영상 정리·분석',
    hit: (q) => /유튜브|youtu\.?be|동영상|영상|video/i.test(q) && /정리|요약|분석|간추|자막|내용|스크립트|받아|summar|transcri|analy/i.test(q) && !/썸네일|대본|채널|제작|편집|만들|촬영|광고|쇼츠|릴스/.test(q),
    ways: [
      { need: '사용자 컴퓨터에서 명령을 실행할 수 있음 (Claude Code 등)', skill: 'a-oxbshw-watch-skill', how: '추천 스킬은 watch-skill 이에요. get_skill(id: a-oxbshw-watch-skill, skill: watching-videos)로 지침을 받아 그대로 진행해요. watch-skill 명령이 없으면 무엇을 설치하는지와 처음에는 몇 분 걸리고 수백 MB를 받는다는 것을 알리고, 허락을 받아 설치해요: 파이썬 3.11 이상, ffmpeg, pip install "watch-skill[standard]" "yt-dlp[default,deno]". 다른 AI 도구 설정까지 바꾸는 watch-skill setup 은 사용자가 원할 때만 해요.' },
      { need: '명령을 실행할 수 없음 (채팅 앱 등)', how: '추천 스킬 watch-skill 은 Claude Code 에서 쓸 수 있다고 알리고, 여기서는 영상 설명란의 "스크립트 표시"를 눌러 나온 글을 붙여넣어 달라고 해요.' },
    ],
    rules: [
      '답에 "딸깍 추천 스킬: watch-skill"이라고 한 번 밝혀요.',
      '영상 내용을 못 구했으면 제목만 보고 정리하지 말고 못 구했다고 말해요.',
    ],
  },
  {
    id: 'pdf',
    title: 'PDF·논문 정리',
    hit: (q) => /pdf|논문|paper/i.test(q) && /정리|요약|분석|간추|핵심|읽|summar|analy/i.test(q) && !/엑셀|excel|발표|ppt|피피티|슬라이드|합치|나누|변환|작성|써\s?줘|쓰기/i.test(q),
    ways: [
      { need: '첨부한 PDF를 바로 읽을 수 있음', how: '처음부터 끝까지 읽고 정리해요. 길면 나눠 읽되 빠뜨린 쪽이 없는지 확인해요.' },
      { need: '파이썬을 실행할 수 있음', how: 'pypdf 로 쪽마다 글을 뽑아요: PdfReader(파일).pages 를 돌며 extract_text(). 쪽별 글자 수를 먼저 세어, 거의 0인 쪽은 스캔이나 그림이니 그 쪽은 이미지로 봐요. 설치가 필요하면 먼저 허락을 받아요.' },
      { need: '위의 것이 하나도 없음', how: '사용자에게 PDF를 대화에 첨부하거나 필요한 부분의 글을 복사해 붙여 달라고 해요.' },
    ],
    rules: [
      '초록만 읽고 전체를 읽은 것처럼 정리하지 마세요. 못 읽은 쪽이 있으면 먼저 말해요.',
      '중요한 주장과 숫자에는 쪽 번호를 붙여요.',
      '글로 뽑은 표는 빈칸이 사라져 숫자가 다른 열로 밀릴 수 있고, 10의 거듭제곱은 1020 처럼 붙어 나와요. 표의 숫자는 원래 쪽을 보고 확인하고, 못 하면 확인하지 못했다고 밝혀요.',
    ],
    output: '한 줄 결론 → 무엇을 왜 했나 → 방법 → 결과(숫자와 쪽 번호) → 한계 → 바로 써먹을 것. 사용자가 원하는 형식이 있으면 그걸 따라요.',
  },
  {
    id: 'ppt',
    title: '발표자료 만들기',
    hit: (q) => /발표|ppt|피피티|파워포인트|슬라이드|프레젠테이션|slides|presentation/i.test(q) && /자료|만들|제작|작성|ppt|피피티|슬라이드|slides|make|create/i.test(q) && !/요약|분석|대본|스크립트|읽어|번역|디자인만|연습/.test(q),
    ways: [
      { need: '파이썬을 실행하고 파일을 줄 수 있음', how: '장마다 할 말 한 문장씩 목차를 먼저 정한 뒤 python-pptx 로 16:9 pptx 를 만들어요. 차트는 그림 말고 add_chart 로 넣어 나중에 고칠 수 있게 하고, 말할 내용은 발표자 노트에 넣어요. 설치가 필요하면 먼저 허락을 받아요.' },
      { need: '파일을 만들 수 없음', how: '장마다 제목(결론 한 문장) / 화면에 넣을 것 / 말할 내용을 표로 줘요. pptx 를 만들었다고 하지 마세요.' },
    ],
    rules: [
      '제목은 "매출 현황" 말고 "강남 매출이 홍대보다 6,500원 많다"처럼 결론으로 써요.',
      '자료에 없는 숫자는 지어내지 말고 비워 둔 뒤 알려줘요.',
      '글꼴은 맑은 고딕처럼 받는 사람 컴퓨터에도 있는 것으로 정하고, 가능하면 장마다 그림으로 바꿔 글자가 넘치거나 겹치는지 보고 고쳐요.',
    ],
    output: 'pptx 파일 + 장별 제목 목록 + 사용자가 채우거나 확인할 것.',
  },
  {
    id: 'excel',
    title: '엑셀 데이터 정리',
    hit: (q) => /엑셀|excel|xlsx|csv|스프레드시트/i.test(q) && /정리|중복|합치|합쳐|집계|분석|합계|통계|clean|analy/i.test(q) && !/유튜브|영상|강의|pdf|논문|회의/i.test(q),
    ways: [
      { need: '파일을 받아 파이썬을 실행할 수 있음', how: 'openpyxl 로 열어 시트·열·빈칸·중복·형식이 섞인 칸부터 세요. 원본 시트는 그대로 두고 "정리", "요약", "확인 필요" 시트를 더해 새 파일로 저장해요. 날짜와 금액은 글자가 아니라 진짜 날짜·숫자로 바꾸고, 합계는 SUMIFS 같은 수식으로 넣어요. 설치가 필요하면 먼저 허락을 받아요.' },
      { need: '파일을 다룰 수 없음', how: '제목 줄과 몇 줄을 붙여 달라고 한 뒤, 그 열 위치에 맞는 수식과 누르는 순서를 알려줘요. 개인정보는 가리고 붙이라고 해요.' },
    ],
    rules: [
      '중복으로 보이거나 빈칸·이상한 값이 있는 줄은 마음대로 지우거나 채우지 말고 "확인 필요"에 원본 줄 번호와 이유를 적어요.',
      'openpyxl 은 수식을 계산하지 않아요. 합계는 파이썬으로도 따로 계산해 맞는지 보고, 정리 전후 줄 수도 맞춰요.',
      '열 너비를 맞춰요. 좁으면 날짜가 ####### 으로 보여요.',
    ],
    output: '정리한 xlsx 파일 + 바꾼 것(몇 줄) + 확인이 필요한 줄 + 눈에 띄는 결과 1~3개.',
  },
];
export const bestWay = (q: string) => WAYS.find((w) => w.hit(q));
