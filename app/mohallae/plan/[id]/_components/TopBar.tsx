import Link from "next/link";
import styles from "../plan.module.css";
import { draftCopy } from "../copy";
import type { Lang } from "../../../content";
import Wordmark from "../../../_components/Wordmark";

/**
 * 위 막대 (시안 ③). 왼쪽 글자 로고, 오른쪽 EN | 한국어 와 '무료 초안'(샘플이면 '샘플 초안') 표시. 다른 메뉴는 없다.
 * 로고는 새 첫 화면(/mohallae)으로, 언어 단추는 **지금 이 초안 주소**에서 ?lang= 만 바꾼다.
 */
export default function TopBar({
  lang,
  planId,
  isSample = false,
  sub = "",
  query = {},
  label,
}: {
  lang: Lang;
  planId: string;
  isSample?: boolean;
  /** 초안 아래 화면의 주소 뒷부분 (/full, /checkout) — 언어 단추가 그 주소에 머문다 */
  sub?: string;
  /** 언어를 바꿔도 주소에 남아야 하는 값 (유료 일정의 열쇠 k) */
  query?: Record<string, string>;
  /** 오른쪽 표시. 없으면 '무료 초안'(샘플이면 '샘플 초안') */
  label?: string;
}) {
  const here = `/mohallae/plan/${planId}${sub}`;
  const item = (code: Lang, label: string) => (
    <Link
      href={`${here}?${new URLSearchParams({ ...query, lang: code })}`}
      prefetch={false} // 결제 확인 주소를 손님이 누르기도 전에 부르지 않게
      hrefLang={code}
      lang={code}
      aria-current={lang === code ? "true" : undefined}
      className={styles.langLink}
    >
      {label}
    </Link>
  );

  return (
    <header className={styles.topbar}>
      <div className={`${styles.wrap} ${styles.topbarInner}`}>
        {/* 로고는 <a> — 첫 화면을 새로 불러와 모션이 처음부터 돈다 (써니 2026-11-14, Hero.tsx 와 같음) */}
        <a
          href={`/mohallae${lang === "en" ? "?lang=en" : ""}`}
          className={styles.wordmark}
          aria-label={draftCopy.home[lang]}
        >
          <Wordmark label={null} className={styles.wordmarkSvg} />
        </a>
        <div className={styles.topbarRight}>
          <span className={styles.lang} role="group" aria-label={draftCopy.langLabel[lang]}>
            {item("en", "EN")}
            <span aria-hidden="true" className={styles.langBar} />
            {item("ko", "한국어")}
          </span>
          <p className={styles.freeDraft}>{label ?? (isSample ? draftCopy.sampleDraft : draftCopy.freeDraft)[lang]}</p>
        </div>
      </div>
    </header>
  );
}
