"use client";

import { useFormStatus } from "react-dom";
import base from "../../../mohallae.module.css";
import styles from "../checkout/checkout.module.css";

/** 누르는 동안 다시 눌리지 않는 버튼 */
export function PendingPill({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending} className={`${base.pillDark} ${styles.action} disabled:opacity-60`}>
      {label}
    </button>
  );
}
