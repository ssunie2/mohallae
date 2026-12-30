"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** 5초마다 서버에 다시 물어본다. 결제 확인 중과 일정 만드는 중 화면에서 쓴다 */
export default function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
