import Link from "next/link";

/** Switch between one job's pipeline and the list of every job. */
export function JobsViewSwitch({ current }: { current: "job" | "list" }) {
  return (
    <div role="group" aria-label="Jobs view" className="tl-seg" data-testid="jobs-view-switch">
      <Link href="/employer" aria-current={current === "job" ? "page" : undefined} style={{ textDecoration: "none" }}>
        By job
      </Link>
      <Link href="/employer/jobs" aria-current={current === "list" ? "page" : undefined} style={{ textDecoration: "none" }}>
        List
      </Link>
    </div>
  );
}
