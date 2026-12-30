"use server";

import { createOrder } from "@/lib/checkout";
import { supabaseServer } from "@/lib/supabase-server";
import { samples } from "../../../content";

/** 결제 버튼. 화면이 보낸 값은 createOrder 가 전부 다시 확인한다 (닫혀 있으면 여기서 거절된다) */
export async function startOrder(input: { planId: string; email: string; language: "ko" | "en"; agreed: boolean }) {
  // 랜딩의 샘플은 남의 여행이라 팔지 않는다
  if (samples.items.some((s) => s.id === input.planId)) return { ok: false, error: "not-found" } as const;
  return createOrder(supabaseServer(), input);
}
