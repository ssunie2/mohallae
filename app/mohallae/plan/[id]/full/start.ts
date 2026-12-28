import { after } from "next/server";
import { claimGeneration, runGeneration } from "@/lib/checkout";
import { canAutoGenerate } from "@/lib/checkout-env";
import { supabaseServer } from "@/lib/supabase-server";
import type { Order } from "@/lib/types";

/**
 * 결제된 주문의 일정 만들기를 시작한다. **화면은 바로 보내고**, 만드는 일은 그 뒤에 이어서 한다(after).
 * 손님이 창을 닫아도 계속 만들어진다. 여러 번 불러도 한 번만 돈다.
 * 여기서 실패하면 /api/generate-plans 가 이어서 다시 만든다 (lib/checkout.ts 의 retryUnfinished).
 *
 * 부르는 화면에는 `maxDuration = 300` 이 있어야 한다. 승인에 먼저 쓴 시간이 있어서 AI 에는 240초만 준다.
 */
export async function startGeneration(order: Order) {
  if (!canAutoGenerate(order)) return;
  const db = supabaseServer();
  const claimed = await claimGeneration(db, order.id, "first");
  if (claimed) after(() => runGeneration(db, claimed, { budgetMs: 240_000 }));
}
