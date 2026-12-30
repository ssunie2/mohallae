"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import Script from "next/script";
import base from "../../../mohallae.module.css";
import styles from "./checkout.module.css";
import { FULL_PLAN_PRICE_KRW_LABEL } from "@/lib/orders";
import type { Lang } from "../../../content";
import { checkoutCopy, createErrors, windowError } from "./copy";
import { startOrder } from "./actions";

/** 토스 결제창 SDK 에서 쓰는 만큼만. https://docs.tosspayments.com/sdk/v2/js/payment */
type TossPaymentsFactory = {
  (clientKey: string): {
    payment(options: { customerKey: string }): { requestPayment(request: Record<string, unknown>): Promise<void> };
  };
  ANONYMOUS: string;
};
declare global {
  interface Window {
    TossPayments?: TossPaymentsFactory;
  }
}

type Card = "international" | "korean";

/**
 * 이메일 · 카드 종류 · 환불 동의 · 결제 버튼.
 *
 * 버튼을 누르면 ① 서버가 주문을 만들고 ② 그 주문 번호와 금액으로 토스 결제창을 띄운다.
 * 카드 번호는 토스 화면에서 받는다. 우리 화면과 서버는 카드 번호를 보지 않는다.
 */
export default function CheckoutForm({
  planId,
  lang,
  clientKey,
  notice,
  agree,
}: {
  planId: string;
  lang: Lang;
  clientKey: string;
  notice: ReactNode;
  agree: string;
}) {
  const [card, setCard] = useState<Card>(lang === "en" ? "international" : "korean");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 폰에서는 결제창이 이 화면을 대신한다. 뒤로 가기로 돌아오면 브라우저가 눌린 채로 되살리므로 풀어 준다
  useEffect(() => {
    const restore = (e: PageTransitionEvent) => e.persisted && setBusy(false);
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  async function pay(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      if (!window.TossPayments) throw new Error("no sdk");
      const order = await startOrder({
        planId,
        email: String(form.get("email")),
        language: lang,
        agreed: form.get("agree") === "on",
      });
      if (!order.ok) {
        setError(createErrors[order.error][lang]);
        setBusy(false);
        return;
      }
      const here = `${window.location.origin}/mohallae/plan/${planId}/checkout`;
      await window
        .TossPayments(clientKey)
        .payment({ customerKey: window.TossPayments.ANONYMOUS })
        .requestPayment({
          method: "CARD",
          amount: { currency: "KRW", value: order.amount },
          orderId: order.orderId,
          orderName: lang === "ko" ? "여행 전체 일정" : "Full travel plan",
          successUrl: `${here}/success?lang=${lang}`,
          failUrl: `${here}?lang=${lang}`,
          card: {
            flowMode: "DEFAULT",
            useEscrow: false,
            useInternationalCardOnly: card === "international",
            language: lang === "ko" ? "KO" : "EN",
          },
        });
    } catch (err) {
      // 결제창을 닫으면 토스가 코드를 달아 던진다. 코드가 없으면 창을 열지 못한 것이다
      const code = (err as { code?: string }).code;
      setError((code ? windowError(code) : createErrors.window)[lang]);
      setBusy(false);
    }
  }

  const option = (value: Card, title: string, note: string) => (
    <label className={styles.option}>
      <input type="radio" name="card" value={value} checked={card === value} onChange={() => setCard(value)} />
      <span>
        <b>{title}</b>
        <small>{note}</small>
      </span>
    </label>
  );

  return (
    <form onSubmit={pay} className={styles.form}>
      <Script src="https://js.tosspayments.com/v2/standard" onReady={() => setReady(true)} onError={() => setError(createErrors.window[lang])} />

      <label className={styles.field}>
        <span className={styles.label}>{checkoutCopy.email[lang]}</span>
        <input type="email" name="email" required maxLength={200} autoComplete="email" aria-describedby="email-note" className={styles.input} />
        <small id="email-note" className={styles.small}>
          {checkoutCopy.emailNote[lang]}
        </small>
      </label>

      <fieldset className={styles.field}>
        <legend className={styles.label}>{checkoutCopy.card[lang]}</legend>
        <div className={styles.options}>
          {/* 이 언어의 손님이 주로 쓰는 카드를 먼저 */}
          {lang === "en" && option("international", checkoutCopy.international[lang], checkoutCopy.internationalNote[lang])}
          {option("korean", checkoutCopy.korean[lang], checkoutCopy.koreanNote[lang])}
          {lang === "ko" && option("international", checkoutCopy.international[lang], checkoutCopy.internationalNote[lang])}
        </div>
      </fieldset>

      {notice}

      <label className={styles.agree}>
        <input type="checkbox" name="agree" required />
        <span>{agree}</span>
      </label>

      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}

      <button type="submit" disabled={!ready || busy} aria-busy={busy} className={`${base.pillDark} ${styles.pay}`}>
        {busy ? checkoutCopy.paying[lang] : checkoutCopy.pay[lang](FULL_PLAN_PRICE_KRW_LABEL)}
      </button>
    </form>
  );
}
