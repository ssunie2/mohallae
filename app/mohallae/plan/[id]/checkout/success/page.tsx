import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { confirmOrder } from "@/lib/checkout";
import { supabaseServer } from "@/lib/supabase-server";
import base from "../../../../mohallae.module.css";
import plan from "../../plan.module.css";
import styles from "../checkout.module.css";
import { langFrom, withLang } from "../../../../content";
import TopBar from "../../_components/TopBar";
import AutoRefresh from "../../_components/AutoRefresh";
import { fullPlanHref } from "../../format";
import { startGeneration } from "../../full/start";
import { checkoutCopy as copy, confirmErrors } from "../copy";

/**
 * 토스가 카드 인증을 마치고 돌려보내는 주소(successUrl). **아직 돈이 나간 게 아니다** — 여기서 승인해야 나간다.
 *
 * 승인되면 일정 만들기를 시작해 두고 열쇠가 붙은 유료 일정 주소로 보낸다.
 * 새로고침하거나 다시 열어도 안전하다. 한 번만 처리되게 하는 일은 lib/checkout.ts 가 한다.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 300; // 화면을 보낸 뒤에 이 함수 안에서 일정을 만든다 (full/start.ts)

export async function generateMetadata({ searchParams }: PageProps<"/mohallae/plan/[id]/checkout/success">): Promise<Metadata> {
  return { title: `${copy.label[langFrom((await searchParams).lang)]} — mohallae` };
}

export default async function SuccessPage({ params, searchParams }: PageProps<"/mohallae/plan/[id]/checkout/success">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const lang = langFrom(query.lang);
  const one = (name: string) => (typeof query[name] === "string" ? query[name] : "");
  const back = { orderId: one("orderId"), paymentKey: one("paymentKey"), amount: one("amount") };

  const result = await confirmOrder(supabaseServer(), id, back);
  if (result.state === "paid") {
    await startGeneration(result.order, "first");
    redirect(fullPlanHref(id, result.key, lang));
  }

  const checking = result.state === "checking";
  return (
    <div lang={lang} className={`${base.page} flex flex-1 flex-col`}>
      <TopBar lang={lang} planId={id} sub="/checkout/success" query={back} label={copy.label[lang]} />
      <main className={`${plan.wrap} ${styles.status}`}>
        {checking && <AutoRefresh />}
        <h1 role="status">{(checking ? copy.checkingTitle : copy.failedTitle)[lang]}</h1>
        <p>{result.state === "checking" ? copy.checkingBody[lang] : confirmErrors[result.reason][lang]}</p>
        <div className={styles.actions}>
          {checking ? (
            // 같은 주소를 새로 여는 것 = 다시 확인
            <a href="" className={`${base.pillDark} ${styles.action}`}>
              {copy.checkAgain[lang]}
            </a>
          ) : (
            result.reason !== "already-paid" && (
              <Link href={withLang(`/mohallae/plan/${id}/checkout`, lang)} className={`${base.pillDark} ${styles.action}`}>
                {copy.retry[lang]}
              </Link>
            )
          )}
          <Link href={withLang(`/mohallae/plan/${id}`, lang)} className={base.textLink}>
            {copy.back[lang]}
          </Link>
        </div>
      </main>
    </div>
  );
}
