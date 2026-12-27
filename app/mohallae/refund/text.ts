/**
 * 취소·환불 규정 글의 모양 (써니 2026-11-20 "내가 수정할 수 있게").
 * 글은 text-ko.ts · text-en.ts 에 있고, 화면(page.tsx)은 그 글을 읽어서 그리기만 한다.
 * 그래서 글을 고칠 때 화면 코드를 건드릴 일이 없다.
 */

/** 본문 한 덩어리: 글자 = 문단, 글자 목록 = 점 목록, { note } = 회색 상자 */
export type Block = string | string[] | { note: string };

export type RefundText = {
  /** 맨 위 '최종 수정' 날짜 */
  updated: string;
  title: string;
  /** 검색·공유 미리보기에 나가는 한 줄 */
  description: string;
  /** 제목 아래 한 줄 요약 */
  intro: string;
  /**
   * 결제 전 고지. 5절의 회색 상자, 결제 화면, '전체 일정 열기' 버튼 위에 **같은 글**이 나간다.
   * 결제 화면에서는 글자 그대로 보이므로 ** 나 {…} 를 쓰지 않는다.
   */
  notice: string;
  /** 아직 안 열었을 때의 환불. 결제 화면과 '전체 일정 열기' 버튼 위에 나간다 */
  unopened: string;
  /** 결제 화면의 동의 체크 문장 */
  agree: string;
  /** id 는 주소 # 자리 이름이라 한국어 · 영어가 같아야 한다 */
  sections: { id: string; title: string; body: Block[] }[];
};
