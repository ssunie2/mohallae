import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadFullPlan } from "@/lib/checkout";
import { supabaseServer } from "@/lib/supabase-server";
import { langFrom } from "../../../content";
import { draftCopy } from "../copy";
import FullPlan from "./FullPlan";
import PlanStatus from "./PlanStatus";
import { startGeneration } from "./start";

/**
 * 유료 전체 일정 — 새 디자인 (써니 2026-12-05 "무료 초안 화면과 같은 틀").
 *
 * 옛 화면(app/plan/[id]/full, 어두운 초록)의 **내용과 순서는 그대로** 두고 모양만 무료 초안 화면에 맞췄다:
 * 같은 위 막대·제목·사실 줄·흰 카드·점 이은 정거장·빨간 현지 팁. 옛 주소는 next.config.ts 에서 이리로 보낸다.
 *
 * 무료 초안과 다른 점 — 유료는 **모든 정거장에 팁**이 붙는다. 그래서 날짜를 세 칸으로 나란히 두지 않고
 * 하루를 한 장으로 넓게 쓴다: 왼쪽에 정거장, 오른쪽에 그 정거장의 팁 (폰에서는 정거장 아래).
 * 팁은 무료 초안처럼 써지듯 나타나게 하지 않는다 — 열몇 개가 차례로 움직이면 읽기 어렵다.
 *
 * **주소에 열쇠(?k=)가 맞을 때만 열린다.** 틀리면 404 — "열쇠가 틀렸다"고 하면 문서가 있다는 사실이 새어 나간다.
 * 결제한 일정은 바로 보이지 않고 만드는 중 · 늦어짐 · 환불 대상 · 준비됨(열기 버튼) 화면을 거친다 (PlanStatus.tsx).
 */

export const dynamic = "force-dynamic";
export const maxDuration = 300; // 화면을 보낸 뒤에 이 함수 안에서 일정을 만들 수 있다 (start.ts)

// 제목과 화면이 같은 요청 안에서 두 번 읽지 않게 묶는다
const load = cache((id: string, k: string) => loadFullPlan(supabaseServer(), id, k));
const keyFrom = (k: string | string[] | undefined) => (typeof k === "string" ? k : "");

export async function generateMetadata({ params, searchParams }: PageProps<"/mohallae/plan/[id]/full">): Promise<Metadata> {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const state = await load(id, keyFrom(query.k));
  if (!state) return {};
  // 열기 전에는 일정 제목도 내용이다. 탭 이름에도 넣지 않는다
  return { title: `${state.view === "open" ? state.itinerary.tripTitle : draftCopy.fullPlanLabel[langFrom(query.lang)]} — mohallae` };
}

export default async function FullPlanPage({ params, searchParams }: PageProps<"/mohallae/plan/[id]/full">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const lang = langFrom(query.lang);
  const k = keyFrom(query.k);
  const state = await load(id, k);
  if (!state) notFound();

  if (state.view === "open") return <FullPlan plan={{ ...state.plan, full_itinerary: state.itinerary }} lang={lang} k={k} />;

  // 결제 직후 창이 닫혀 시작하지 못했으면 여기서 시작한다. 이미 시작했으면 아무 일도 하지 않는다
  if ((state.view === "making" || state.view === "late") && state.order?.generation === "none") await startGeneration(state.order);
  return <PlanStatus state={state} k={k} lang={lang} retry={query.retry === "1"} />;
}
