"use server";

import { redirect } from "next/navigation";
import { loadFullPlan, openFullPlan } from "@/lib/checkout";
import { supabaseServer } from "@/lib/supabase-server";
import { langFrom } from "../../../content";
import { fullPlanHref } from "../format";
import { startGeneration } from "./start";

/** 둘 다 열쇠를 다시 확인한다. 화면을 거치지 않고 직접 불러도 열쇠가 틀리면 아무 일도 하지 않는다 */
const read = (form: FormData) => {
  const id = String(form.get("id"));
  const key = String(form.get("k"));
  return { id, key, href: fullPlanHref(encodeURIComponent(id), key, langFrom(String(form.get("lang")))) };
};

export async function openPlan(form: FormData) {
  const { id, key, href } = read(form);
  const result = await openFullPlan(supabaseServer(), id, key);
  redirect(result === "unknown" ? `${href}&retry=1` : href);
}

export async function remakePlan(form: FormData) {
  const { id, key, href } = read(form);
  const state = await loadFullPlan(supabaseServer(), id, key);
  if (state?.view === "failed" && state.order) await startGeneration(state.order, "retry");
  redirect(href);
}
