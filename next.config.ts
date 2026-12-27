import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 링크 미리보기 로봇에게는 제목·설명(og 태그)을 <head> 에 처음부터 넣어서 준다.
  // Next.js 기본 목록(node_modules/next/dist/shared/lib/router/utils/html-bots.js)에 카카오가 없어서
  // 기본 목록을 그대로 옮기고 끝에 카카오 둘을 더했다 (써니 2026-12-16 링크 미리보기).
  // 카카오 스크랩 로봇 이름: https://devtalk.kakao.com/t/scrap/33984
  htmlLimitedBots:
    /[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|kakaotalk-scrap|kakaostory-og-reader/i,
  // 첫 화면을 새 디자인(/mohallae)으로 (써니 2026-11-10 "사이트에 디자인을 적용").
  // 옛 첫 화면(app/page.tsx)은 지우지 않고 남겨 둔다 — 되돌릴 때는 이 redirects 만 지우면 된다.
  // permanent: false (307) — 브라우저·검색엔진이 영구로 기억하지 않게. ?lang=en 같은 값은 그대로 따라간다.
  async redirects() {
    return [
      { source: "/", destination: "/mohallae", permanent: false },
      // 예전 디자인(어두운 초록)이 남은 화면들도 새 디자인 화면으로 (써니 2026-12-05 "예전 디자인 남은 거 모두").
      // 옛 파일은 첫 화면과 같은 이유로 지우지 않는다 — 되돌릴 때는 아래 줄만 지우면 된다.
      // 손님에게 이미 보낸 링크(/plan/번호, /plan/번호/full)도 이걸로 새 화면에 닿는다.
      { source: "/plan", destination: "/mohallae/plan", permanent: false },
      { source: "/plan/:id/full", destination: "/mohallae/plan/:id/full", permanent: false },
      // 옛 신청 화면은 결제 없이 신청만 받는다. 이제 결제 화면이 그 일을 한다 (닫혀 있으면 초안 화면으로 간다)
      { source: "/plan/:id/consult", destination: "/mohallae/plan/:id/checkout", permanent: false },
      { source: "/plan/:id", destination: "/mohallae/plan/:id", permanent: false },
      { source: "/faq", destination: "/mohallae/faq", permanent: false },
      { source: "/privacy", destination: "/mohallae/privacy", permanent: false },
      { source: "/contact", destination: "/mohallae/contact", permanent: false },
      { source: "/terms", destination: "/mohallae/terms", permanent: false },
      // 옛 취소·환불 규정(app/refund) 대신 새 규정으로 보낸다 (써니 2026-11-20 확정).
      // 옛 이용약관(/terms)과 옛 결제 화면이 /refund 로 걸어 둔 링크도 이걸로 새 규정에 닿는다.
      { source: "/refund", destination: "/mohallae/refund", permanent: false },
    ];
  },
};

export default nextConfig;
