// 자주 하는 일의 가장 좋은 방법. Claude가 지금 가진 도구를 보고 위에서부터 되는 것을 고름
export type Way = { need: string; how: string; skill?: string };
export type Best = { id: string; title: string; hit: (q: string) => boolean; ways: Way[]; rules: string[]; output: string };

export const WAYS: Best[] = [
  {
    id: 'youtube',
    title: '유튜브 영상 정리·분석',
    hit: (q) => /유튜브|youtu\.?be|동영상|영상|video/i.test(q) && /정리|요약|분석|간추|자막|내용|스크립트|받아|summar|transcri|analy/i.test(q) && !/썸네일|대본|채널|제작|편집|만들|촬영|광고|쇼츠|릴스/.test(q),
    ways: [
      { need: '영상 내용을 읽는 도구가 이미 연결돼 있음 (예: Scribiz)', how: '그 도구로 요약·구간·자막을 받아요. Scribiz면 get_video_context 부터, 특정 내용은 search_video 로 찾아요.' },
      { need: '브라우저를 조작할 수 있음', how: '영상 페이지를 열고 설명란을 펼쳐 "스크립트 표시"를 누른 뒤, 시간이 붙은 스크립트를 끝까지 읽어요.' },
      { need: '사용자 컴퓨터에서 명령을 실행할 수 있음 (Claude Code 등)', how: 'yt-dlp 로 자막만 받아요: yt-dlp --skip-download --write-subs --write-auto-subs --sub-langs "ko,en" --convert-subs srt "<주소>". 설치가 필요하면 먼저 허락을 받아요. 화면을 봐야 하는 영상(시연·도표·코딩)은 아래 skill 을 get_skill 로 받아 장면까지 봐요.', skill: 'a-jordanrendric-claude-video-vision' },
      { need: '위의 것이 하나도 없음', how: '사용자에게 둘 중 하나를 골라 달라고 해요. (1) 유튜브 설명란의 "스크립트 표시"를 눌러 복사한 글을 붙여넣기 — 설치 없이 바로 돼요. (2) Claude 설정 → 커넥터 → 커스텀 커넥터 추가에 https://scribiz.com/mcp 를 넣기 — 다음부터 주소만 주면 되지만, 영상 주소가 외부 서비스(Scribiz)로 전송되고 무료 사용량이 정해져 있어요. Claude 무료 플랜은 커스텀 커넥터가 1개뿐이라 (1)을 권해요.' },
    ],
    rules: [
      '제목·설명글만 읽고 영상을 본 것처럼 정리하지 마세요. 스크립트를 못 구했으면 못 구했다고 먼저 말해요.',
      '스크립트만 읽었으면 화면에만 나온 내용은 확인하지 못했다고 한 줄로 밝혀요.',
      '자동 자막은 이름·숫자가 틀릴 수 있으니 이상한 것은 표시해요.',
    ],
    output: '한 줄 결론 → 핵심 3~5개 → 구간별 정리(시간 표시) → 바로 써먹을 것. 사용자가 원하는 형식이 있으면 그걸 따라요.',
  },
];
export const bestWay = (q: string) => WAYS.find((w) => w.hit(q));
