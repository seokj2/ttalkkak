/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  poweredByHeader: false,
  // 릴스 화면을 뽑는 프로그램을 봇 서버에만 넣음
  outputFileTracingIncludes: { '/api/ig/webhook': ['./node_modules/@ffmpeg-installer/linux-x64/ffmpeg'], '/api/ig/test': ['./node_modules/@ffmpeg-installer/linux-x64/ffmpeg'] },
  async headers() {
    return [{
      source: '/(.*)',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
      ],
    }];
  },
};
export default nextConfig;
