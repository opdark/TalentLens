"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { ACCOUNT_TABS, type AccountTab } from "@/lib/candidate/tabs";

export function AccountTabs({ tab }: { tab: AccountTab }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div role="tablist" aria-label="Account" className="tl-tabs" aria-busy={pending}>
      {ACCOUNT_TABS.map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          className="tl-tab"
          aria-selected={id === tab}
          onClick={() => start(() => router.push(id === "applications" ? "/account" : `/account?tab=${id}`, { scroll: false }))}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
