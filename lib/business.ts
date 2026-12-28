/**
 * 사업자 정보 — 꼬리말 · 무료 초안 · 결제 화면 · 이용약관 10장 · 개인정보 처리방침 8장이 전부 여기서 가져다 쓴다.
 *
 * **빈 값은 이름표까지 통째로 화면에 나오지 않는다.** 값을 채우면 다섯 곳에 같이 나온다.
 * 주소와 전화번호는 **코드·커밋·PR 에 적지 않는다.** 저장소가 공개라 한 번 적으면 지워도 기록에 남는다.
 * 환경변수 BUSINESS_ADDRESS, BUSINESS_PHONE 에 넣는다 (Vercel, 로컬은 .env.local). 바꾼 뒤에는 다시 배포해야 나온다.
 * 환경변수는 서버에서만 읽힌다 — 이 파일을 "use client" 화면에서 부르면 두 값이 비어 보인다.
 * 이메일은 app/mohallae/content.ts 의 CONTACT_EMAIL 을 같이 쓴다.
 *
 * 근거: 전자상거래법 제10조 제1항, 같은 법 시행규칙 제7조.
 */
export const BUSINESS = {
  name: { ko: "모할래", en: "모할래 (Mohallae)" },
  /** 영어 철자를 받은 적이 없다. 지어내지 않고 영어 화면에서도 그대로 쓴다 */
  representative: "정선경",
  registrationNumber: "724-01-04152",
  address: process.env.BUSINESS_ADDRESS ?? "",
  phone: process.env.BUSINESS_PHONE ?? "",
  /** 통신판매업 신고번호. 채우면 공정거래위원회 확인 링크도 같이 나온다 */
  mailOrderNumber: "",
  hosting: "Vercel Inc.",
};

export type BusinessRow = { label: string; value: string; href?: string };

/** 화면에 보일 줄들. 값이 빈 줄은 뺀다 */
export function businessRows(lang: "ko" | "en", email: string, b: typeof BUSINESS = BUSINESS): BusinessRow[] {
  const ko = lang === "ko";
  const rows: BusinessRow[] = [
    { label: ko ? "상호" : "Business name", value: b.name[lang] },
    { label: ko ? "대표자" : "Representative", value: b.representative },
    { label: ko ? "사업자등록번호" : "Business registration no.", value: b.registrationNumber },
    { label: ko ? "통신판매업 신고번호" : "Mail-order business report no.", value: b.mailOrderNumber },
    { label: ko ? "주소" : "Address", value: b.address },
    { label: ko ? "전화" : "Phone", value: b.phone },
    { label: ko ? "이메일" : "Email", value: email, href: `mailto:${email}` },
    { label: ko ? "호스팅 제공자" : "Hosting provider", value: b.hosting },
  ];
  return rows.filter((row) => row.value.trim() !== "");
}

/**
 * 공정거래위원회 사업자정보 공개페이지 (시행규칙 제7조 제2항). 신고번호가 있어야 조회되므로 없으면 null.
 * 주소 형식은 공정위 개발 가이드: https://www.ftc.go.kr/site/www/253_1.html (사업자번호는 줄표 없이 10자리)
 */
export function ftcUrl(b: typeof BUSINESS = BUSINESS): string | null {
  if (b.mailOrderNumber.trim() === "") return null;
  return `https://www.ftc.go.kr/bizCommPop.do?wrkr_no=${b.registrationNumber.replaceAll("-", "")}`;
}
