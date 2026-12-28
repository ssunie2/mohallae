import Link from "next/link";
import base from "../mohallae.module.css";
import styles from "../landing.module.css";
import { FULL_PLAN_PRICE, PAID_ORDERS_OPEN } from "@/lib/orders";
import { testCheckoutOpen } from "@/lib/checkout-env";
import { ask, cardReview, chargedInWon, footer, nav, planHref, plans, steps, withLang, type Lang } from "../content";
import BusinessInfo from "./BusinessInfo";
import Wordmark from "./Wordmark";

const Check = () => (
  <svg viewBox="0 0 20 20" aria-hidden="true">
    <path d="M4.5 10.5l3.5 3.5 7.5-8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** 무료 초안 vs 전체 일정 (시안 21-5). 값은 lib/orders.ts */
export function Plans({ lang }: { lang: Lang }) {
  const { free, full } = plans;
  return (
    <section aria-labelledby="plans-heading" className={styles.wrap}>
      <div className={styles.sh}>
        <h2 id="plans-heading" className={styles.h2}>
          {plans.heading[lang]}
        </h2>
      </div>
      <div className={styles.grid}>
        <article className={`${styles.t} ${styles.tPlan}`}>
          {/* 두 칸의 값을 같은 자리(왼쪽)에 — 옆 칸의 표 줄 · 작은 글과 같은 높이로 '가입 없이' · '언제나' 를 둔다 (써니 2026-11-01) */}
          <div>
            <p className={styles.tagBar}>
              <span className={styles.freeTag}>{free.tag[lang]}</span>
            </p>
            <h3 className={styles.planName}>{free.name[lang]}</h3>
            <div className={styles.priceRow}>
              <p className={styles.freeNow}>
                <small>{free.always[lang]}</small>
                <span className={styles.price}>{free.price}</span>
              </p>
            </div>
          </div>
          <ul className={styles.checks}>
            {free.items[lang].map((item) => (
              <li key={item}>
                <Check />
                {item}
              </li>
            ))}
          </ul>
          <div className={styles.pfoot}>
            <Link href={planHref(lang)} className={`${styles.btn} ${styles.btnAcc} ${styles.btnLg}`}>
              {nav.cta[lang]}
            </Link>
          </div>
        </article>
        <article className={`${styles.t} ${styles.tInk} ${styles.tPlan}`}>
          <PaidHead lang={lang} />
          <ul className={styles.checks}>
            {full.items[lang].map((item) => (
              <li key={item}>
                <Check />
                {item}
              </li>
            ))}
          </ul>
          <div className={styles.pfoot}>
            <p>{full.how[lang]}</p>
          </div>
        </article>
      </div>
    </section>
  );
}

/**
 * '전체 일정' 칸 머리 — 옆 무료 칸과 같은 모양: 표 · 칸 이름 · 작은 글 · 값.
 * 카드 결제를 아직 열지 않아 '카드 결제 준비 중' 표를 단다 (뮤조 리뷰 2026-12-21). 결제를 열면(PAID_ORDERS_OPEN) 표는 저절로 빠진다.
 * 시험 결제가 열려 있는 동안에는 '카드 결제 심사 중'이다 (오너 2026-12-29).
 */
function PaidHead({ lang }: { lang: Lang }) {
  const { full } = plans;
  const review = testCheckoutOpen();
  return (
    <div>
      <p className={styles.tagBar}>
        {(review || !PAID_ORDERS_OPEN) && (
          <span className={styles.soonTag}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
              <path d="M8 4.6V8l2.4 1.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {(review ? cardReview : full.soon)[lang]}
          </span>
        )}
      </p>
      <h3 className={styles.planName}>{full.name[lang]}</h3>
      <div className={styles.priceRow}>
        <p className={styles.priceNow}>
          <small>{full.anyLength[lang]}</small>
          <span className={styles.price}>{FULL_PLAN_PRICE}</span>
          <small>{chargedInWon[lang]}</small>
        </p>
      </div>
    </div>
  );
}

/** 이용 방법 세 칸 + 먼저 물어보고 싶은 사람에게 (자주 묻는 것 / 문의) */
export function HowItWorks({ lang }: { lang: Lang }) {
  const review = testCheckoutOpen();
  return (
    <section id="how" aria-labelledby="how-heading" className={styles.wrap}>
      <div className={styles.sh}>
        <h2 id="how-heading" className={styles.h2}>
          {nav.how[lang]}
        </h2>
      </div>
      <div className={styles.grid}>
        {steps.map((s, i) => (
          <div key={i} className={`${styles.t} ${styles.step}`}>
            <header>
              <span className={styles.icon} aria-hidden="true">
                {i + 1}
              </span>
              <span>MOHALLAE</span>
              <span>{((review && s.reviewTag) || s.tag)[lang]}</span>
            </header>
            <h3>{s.title[lang]}</h3>
            <p>{s.body[lang]}</p>
          </div>
        ))}
        <Ask lang={lang} />
      </div>
    </section>
  );
}

function Ask({ lang }: { lang: Lang }) {
  return (
    <div className={`${styles.t} ${styles.tInk} ${styles.tAsk}`}>
      <div>
        <b>{ask.question[lang]}</b>
        <p className={styles.l2}>
          <Link href={withLang("/mohallae/faq", lang)}>{ask.faq[lang]}</Link>
          <Link href={withLang("/mohallae/contact", lang)}>{ask.contact[lang]}</Link>
        </p>
      </div>
      <Link href={planHref(lang)} className={`${styles.btn} ${styles.btnAcc} ${styles.btnLg}`}>
        {ask.cta[lang]}
      </Link>
    </div>
  );
}

/** 랜딩 꼬리말 (시안 21-5) */
export function LandingFooter({ lang }: { lang: Lang }) {
  return (
    <footer className={styles.wrap}>
      <div className={styles.foot}>
        <p>
          {/* 로고 크기는 머리줄 로고와 같다 (써니 2026-11-14) */}
          <Wordmark className={styles.brandMark} />
          <span className={styles.footTag}>{footer.tagline}</span>
        </p>
        <nav aria-label={lang === "ko" ? "꼬리말" : "Footer"}>
          <span>{footer.place[lang]}</span>
          <Link href={withLang("/mohallae/faq", lang)}>{footer.faq[lang]}</Link>
          <Link href={withLang("/mohallae/terms", lang)}>{footer.terms[lang]}</Link>
          <Link href={withLang("/mohallae/privacy", lang)}>{footer.privacy[lang]}</Link>
          <Link href={withLang("/mohallae/refund", lang)}>{footer.refund[lang]}</Link>
        </nav>
      </div>
      <BusinessInfo lang={lang} className={styles.footBiz} />
    </footer>
  );
}

/** 자주 묻는 것 · 개인정보 처리방침 · 이용약관 · 문의 화면의 꼬리말 */
export function Footer({ lang }: { lang: Lang }) {
  return (
    <footer className="border-t border-[var(--m-line)]">
      <div className={`${base.wrap} flex flex-col gap-3 pt-8 text-[13.5px] text-[var(--m-ink-3)] sm:flex-row sm:items-center sm:justify-between`}>
        <p className="flex items-baseline gap-3">
          {/* 로고 크기는 위 막대(SubHeader) 로고와 같다. 문구는 PC 에서는 위 막대 로고 옆에 있다 (써니 2026-11-14) */}
          <Wordmark className="h-[24px] self-center md:h-[30px]" />
          <span className="min-[1001px]:hidden">{footer.tagline}</span>
        </p>
        {/* 네 칸이라 좁은 폰에서는 다음 줄로 넘어가게 둔다 */}
        <p className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <span>{footer.place[lang]}</span>
          <Link href={withLang("/mohallae/faq", lang)} className={base.textLink}>
            {footer.faq[lang]}
          </Link>
          <Link href={withLang("/mohallae/terms", lang)} className={base.textLink}>
            {footer.terms[lang]}
          </Link>
          <Link href={withLang("/mohallae/privacy", lang)} className={base.textLink}>
            {footer.privacy[lang]}
          </Link>
          <Link href={withLang("/mohallae/refund", lang)} className={base.textLink}>
            {footer.refund[lang]}
          </Link>
        </p>
      </div>
      <BusinessInfo lang={lang} className={`${base.wrap} pt-4 pb-8 text-[13.5px] text-[var(--m-ink-3)]`} />
    </footer>
  );
}
