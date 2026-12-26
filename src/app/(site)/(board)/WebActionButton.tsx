"use client";
import { useFormStatus } from "react-dom";
import { Spinner } from "@/components/ui";

/** Submit button for a web job action; the first use prepares the job, which can take a few seconds. */
export function WebActionButton({ label, primary }: { label: string; primary?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`tl-btn ${primary ? "tl-btn-primary" : "tl-btn-secondary"} tl-btn-sm`} disabled={pending} aria-busy={pending}>
      {pending ? <Spinner /> : null}
      {label}
    </button>
  );
}
