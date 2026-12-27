/**
 * 사업자 정보 — 꼬리말 · 무료 초안 · 이용약관 10장 · 개인정보 처리방침 8장이 전부 여기서 가져다 쓴다.
 *
 * **아직 없는 값은 빈 글자("")로 둔다.** 빈 값은 이름표까지 통째로 화면에 나오지 않는다.
 * 값이 생기면 아래 따옴표 안만 채우면 네 곳에 같이 나온다.
 * 이메일은 app/mohallae/content.ts 의 CONTACT_EMAIL 을 같이 쓴다.
 *
 * 근거: 전자상거래법 제10조 제1항, 같은 법 시행규칙 제7조.
 */
export const BUSINESS = {
  name: { ko: "모할래", en: "모할래 (Mohallae)" },
  /** 영어 철자를 받은 적이 없다. 지어내지 않고 영어 화면에서도 그대로 쓴다 */
  representative: "정선경",
  registrationNumber: "724-01-04152",
  /** 사업장 주소 */
  address: "",
  /** 전화번호 */
  phone: "",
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
