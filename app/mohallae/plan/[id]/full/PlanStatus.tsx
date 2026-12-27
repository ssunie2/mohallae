import type { FullPlanState } from "@/lib/checkout";
import base from "../../../mohallae.module.css";
import plan from "../plan.module.css";
import styles from "../checkout/checkout.module.css";
import { CONTACT_EMAIL, type Lang } from "../../../content";
import refundKo from "../../../refund/text-ko";
import refundEn from "../../../refund/text-en";
import { draftCopy } from "../copy";
import { tripFacts } from "../format";
import AutoRefresh from "../_components/AutoRefresh";
import CopyLink from "../_components/CopyLink";
import Facts from "../_components/Facts";
import TopBar from "../_components/TopBar";
import { PendingPill } from "./PendingPill";
import { openPlan, remakePlan } from "./actions";
import { statusCopy } from "./copy";

/** 결제한 뒤 일정을 열기 전까지의 화면: 만드는 중 · 실패 · 준비됨 · 환불됨 · 시험 결제. 일정 내용은 여기 오지 않는다 */
export default function PlanStatus({
  state,
  k,
  lang,
  retry,
}: {
  state: Exclude<FullPlanState, { view: "open" }>;
  k: string;
  lang: Lang;
  /** '열기'를 눌렀는데 토스가 답하지 않아 돌아온 경우 */
  retry: boolean;
}) {
  const { view, plan: trip, order } = state;
  const refund = lang === "ko" ? refundKo : refundEn;
  const hidden = (
    <>
      <input type="hidden" name="id" value={trip.id} />
      <input type="hidden" name="k" value={k} />
      <input type="hidden" name="lang" value={lang} />
    </>
  );

  return (
    <div lang={lang} className={`${base.page} flex flex-1 flex-col`}>
      <TopBar lang={lang} planId={trip.id} sub="/full" query={{ k }} label={draftCopy.fullPlanLabel[lang]} />
      <main className={`${plan.wrap} ${styles.status}`}>
        {view === "making" && <AutoRefresh />}
        {order?.is_test && <p className={styles.test}>{statusCopy.test[lang]}</p>}
        <h1 role="status">{statusCopy[view].title[lang]}</h1>
        <p>
          {statusCopy[view].body[lang]}
          {(view === "failed" || view === "refunded") && (
            <>
              {" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className={base.textLink}>
                {CONTACT_EMAIL}
              </a>
            </>
          )}
        </p>
        <Facts items={tripFacts(lang, trip)} lang={lang} className={styles.statusFacts} />

        {view === "failed" && (
          <form action={remakePlan} className={styles.actions}>
            {hidden}
            <PendingPill label={statusCopy.remake[lang]} />
          </form>
        )}

        {view === "ready" && (
          <form action={openPlan}>
            {hidden}
            <div className={styles.notice}>
              <p>{refund.notice}</p>
              <p>{refund.unopened}</p>
            </div>
            {retry && (
              <p role="alert" className={styles.error}>
                {statusCopy.openFailed[lang]}
              </p>
            )}
            <div className={styles.actions}>
              <PendingPill label={statusCopy.open[lang]} />
            </div>
          </form>
        )}

        {view !== "refunded" && (
          <section className={styles.save} aria-labelledby="save-link">
            <h2 id="save-link">{statusCopy.saveTitle[lang]}</h2>
            <div className={plan.buttons}>
              <CopyLink lang={lang} keep={statusCopy.save[lang]} />
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
