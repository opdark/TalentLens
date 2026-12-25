"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import { Modal, useToast } from "@/components/ui";
import type { ActionResult } from "@/lib/employer/format";

/**
 * Runs a server action, shows its message as a toast, refreshes server data on success,
 * and opens the upgrade prompt when a plan limit is reached.
 */
export function useAction() {
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [upgrade, setUpgrade] = useState<string | null>(null);

  const run = useCallback(
    async <T,>(fn: () => Promise<ActionResult<T>>, opts: { refresh?: boolean; success?: string } = {}): Promise<ActionResult<T>> => {
      let res: ActionResult<T>;
      try {
        res = await fn();
      } catch {
        res = { ok: false, error: "Something went wrong. Please try again." };
      }
      if (res.ok) {
        const msg = opts.success ?? res.message;
        if (msg) toast(msg);
        if (opts.refresh !== false) start(() => router.refresh());
      } else if (res.upgrade) {
        setUpgrade(res.error);
      } else {
        toast(res.error);
      }
      return res;
    },
    [router, toast],
  );

  const element = (
    <Modal
      open={!!upgrade}
      onClose={() => setUpgrade(null)}
      title="Upgrade to continue"
      footer={
        <>
          <button type="button" className="tl-btn tl-btn-secondary" onClick={() => setUpgrade(null)}>
            Not now
          </button>
          <Link href="/employer/settings?tab=billing" className="tl-btn tl-btn-primary" onClick={() => setUpgrade(null)}>
            See plans
          </Link>
        </>
      }
    >
      <p className="tl-muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
        {upgrade}
      </p>
    </Modal>
  );

  return { run, pending, element };
}
