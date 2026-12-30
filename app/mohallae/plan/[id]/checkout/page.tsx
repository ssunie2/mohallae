import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { purchasable } from "@/lib/checkout";
import { canAutoGenerate, checkoutOpen, isTestMode } from "@/lib/checkout-env";
import { FULL_PLAN_PRICE, FULL_PLAN_PRICE_KRW_LABEL } from "@/lib/orders";
import { supabaseServer } from "@/lib/supabase-server";
import type { FreeItinerary } from "@/lib/types";
import base from "../../../mohallae.module.css";
import plan from "../plan.module.css";
import styles from "./checkout.module.css";
import { CONTACT_EMAIL, langFrom, planHref, plans, samples, withLang } from "../../../content";
import refundKo from "../../../refund/text-ko";
import refundEn from "../../../refund/text-en";
import BusinessInfo from "../../../_components/BusinessInfo";
import Facts from "../_components/Facts";
import TopBar from "../_components/TopBar";
import AutoRefresh from "../_components/AutoRefresh";
import { tripFacts } from "../format";
import { checkoutCopy as copy, windowError } from "./copy";
import CheckoutForm from "./CheckoutForm";

/**
 * 결제 화면. 주문 내용을 한 번 더 보여 주고, 환불 안내에 동의받고, 토스 결제창을 띄운다.
 * 결제창에서 실패하거나 취소해도 이 화면으로 돌아온다(failUrl) — 이유가 위에 뜨고 그 자리에서 다시 결제할 수 있다.
 */
export const dynamic = "force-dynamic";

export async function generateMetadata({ searchParams }: PageProps<"/mohallae/plan/[id]/checkout">): Promise<Metadata> {
  return { title: `${copy.title[langFrom((await searchParams).lang)]} — mohallae` };
}

export default async function CheckoutPage({ params, searchParams }: PageProps<"/mohallae/plan/[id]/checkout">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const lang = langFrom(query.lang);
  // 닫혀 있으면 초안 화면으로. 그 화면이 '카드 결제를 준비 중입니다'를 보여 준다
  if (!checkoutOpen()) redirect(withLang(`/mohallae/plan/${id}`, lang));
  if (samples.items.some((s) => s.id === id)) notFound();

  const db = supabaseServer();
  const state = await purchasable(db, id);
  if (state === "not-found") notFound();

  const { data } = await db
    .from("plans")
    .select("start_date, duration_days, travelers, destinations, itinerary")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const trip = data.itinerary as FreeItinerary;
  const facts = <Facts items={tripFacts(lang, data)} lang={lang} className={plan.tripFacts} />;
  const shell = (children: React.ReactNode) => (
    <div lang={lang} className={`${base.page} flex flex-1 flex-col`}>
      <TopBar lang={lang} planId={id} sub="/checkout" label={copy.label[lang]} />
      {children}
      {/* 돈을 내는 화면이라 누구에게 내는지 맨 아래에 보여 준다 */}
      <footer className="mt-auto border-t border-[var(--m-line)]">
        <div className={`${plan.wrap} pb-8`}>
          <BusinessInfo lang={lang} className={styles.legal} />
        </div>
      </footer>
    </div>
  );

  if (state !== "ok") {
    const paid = state === "paid";
    return shell(
      <main className={`${plan.wrap} ${styles.status}`}>
        {!paid && <AutoRefresh />}
        <h1 role="status">{(paid ? copy.paidTitle : copy.checkingTitle)[lang]}</h1>
        <p>
          {(paid ? copy.paidBody : copy.checkingBody)[lang]}
          {paid && (
            <>
              {" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className={base.textLink}>
                {CONTACT_EMAIL}
              </a>
            </>
          )}
        </p>
        <div className={styles.actions}>
          <Link href={withLang(`/mohallae/plan/${id}`, lang)} className={base.textLink}>
            {copy.back[lang]}
          </Link>
        </div>
      </main>,
    );
  }

  const refund = lang === "ko" ? refundKo : refundEn;
  const code = typeof query.code === "string" ? query.code : null;
  const link = (path: string, text: string) => (
    <Link href={withLang(path, lang)} target="_blank" className={base.textLink}>
      {text}
    </Link>
  );

  return shell(
    <main className={`${plan.wrap} ${styles.main}`}>
      {isTestMode() && (
        <p className={styles.test}>
          {copy.testMode[lang]} {!canAutoGenerate({ is_test: true }) && copy.testNoPlan[lang]}
        </p>
      )}
      <h1 className={styles.title}>{copy.title[lang]}</h1>
      {code && (
        <p role="alert" className={styles.error}>
          <b>{copy.failedTitle[lang]}</b>
          <br />
          {windowError(code)[lang]}
        </p>
      )}

      <div className={styles.grid}>
        <section className={`${base.panel} ${styles.card}`} aria-labelledby="trip">
          <p className={styles.eyebrow}>{copy.tripHeading[lang]}</p>
          <h2 id="trip" className={styles.trip}>
            {trip.tripTitle}
          </h2>
          {facts}
          <p className={styles.links}>
            <Link href={withLang(`/mohallae/plan/${id}`, lang)} className={base.textLink}>
              {copy.back[lang]}
            </Link>
            <Link href={planHref(lang)} className={base.textLink}>
              {copy.change[lang]}
            </Link>
          </p>
          <h3 className={styles.sub}>{copy.includes[lang]}</h3>
          <ul className={styles.list}>
            {plans.full.items[lang].map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className={styles.small}>{plans.full.how[lang]}</p>
          <dl className={styles.total}>
            <dt>{copy.total[lang]}</dt>
            <dd>
              {FULL_PLAN_PRICE_KRW_LABEL} <span>{copy.about[lang](FULL_PLAN_PRICE)}</span>
            </dd>
          </dl>
          <p className={styles.small}>{copy.wonNote[lang]}</p>
        </section>

        <section className={`${base.panel} ${styles.card}`} aria-label={copy.label[lang]}>
          <CheckoutForm
            planId={id}
            lang={lang}
            clientKey={process.env.TOSS_CLIENT_KEY!}
            agree={refund.agree}
            notice={
              <div className={styles.notice}>
                <p>
                  <b>{copy.refundHeading[lang]}</b>
                </p>
                <p>{refund.notice}</p>
                <p>{refund.unopened}</p>
                <p>{link("/mohallae/refund", copy.refundLink[lang])}</p>
              </div>
            }
          />
          <p className={styles.legal}>
            {copy.minor[lang]}
            <br />
            {copy.docs[lang]} {link("/mohallae/terms", copy.terms[lang])} · {link("/mohallae/privacy", copy.privacy[lang])}
          </p>
        </section>
      </div>
    </main>,
  );
}
