"use server";

import { redirect } from "next/navigation";
import { openFullPlan } from "@/lib/checkout";
import { supabaseServer } from "@/lib/supabase-server";
import { langFrom } from "../../../content";
import { fullPlanHref } from "../format";

/** 열쇠는 openFullPlan 이 다시 확인한다. 화면을 거치지 않고 직접 불러도 열쇠가 틀리면 아무 일도 하지 않는다 */
export async function openPlan(form: FormData) {
  const id = String(form.get("id"));
  const key = String(form.get("k"));
  const href = fullPlanHref(encodeURIComponent(id), key, langFrom(String(form.get("lang"))));
  const result = await openFullPlan(supabaseServer(), id, key);
  redirect(result === "unknown" ? `${href}&retry=1` : href);
}
