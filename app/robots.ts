import type { MetadataRoute } from 'next';

// 출시 전까지 검색엔진 수집 막기. 메타(인스타·페북) 링크 확인 봇만 허용. 출시할 때 disallow를 지우세요.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: ['facebookexternalhit', 'Facebot', 'meta-externalagent'], allow: '/' },
      // Claude 커넥터 로고는 구글 파비콘 서비스에서 가져옴 → 첫 화면과 아이콘만 읽게 허용 (첫 화면은 noindex라 검색에는 안 나옴)
      { userAgent: ['Googlebot', 'Googlebot-Image'], allow: ['/$', '/favicon.ico', '/icon.svg', '/apple-icon.png'], disallow: '/' },
      { userAgent: '*', disallow: '/' },
    ],
  };
}
