"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { InfoTip, Spinner, useToast } from "@/components/ui";
import { refreshJobSources, setJobSource } from "@/app/admin/integrations/job-sources";
import { fmtDate } from "./bits";

export type JobSourceRow = { id: string; name: string; homepage: string; on: boolean; minHours: number; lastOk: string | null; error: string | null; live: number };

/** Public job feeds behind "From the web" on the job board: on/off per feed and a manual refresh. */
export function JobSourcesView({ rows, hours }: { rows: JobSourceRow[]; hours: number }) {
  const toast = useToast();
  const router = useRouter();
  const [busy, start] = useTransition();
  const [pending, setPending] = useState<string | null>(null);

  const toggle = (id: string, on: boolean) => {
    setPending(id);
    start(async () => {
      const r = await setJobSource({ id, on });
      setPending(null);
      toast(r.ok ? (r.message ?? "Saved") : r.error);
      router.refresh();
    });
  };
  const refresh = () =>
    start(async () => {
      const r = await refreshJobSources();
      toast(r.ok ? (r.message ?? "Refreshed") : r.error);
      router.refresh();
    });

  return (
    <section className="ai-sources" style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 20 }} aria-labelledby="job-sources">
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <h2 id="job-sources" className="tl-h2" style={{ margin: 0, display: "flex", alignItems: "center", gap: 6 }}>
          Job sources
          <InfoTip label="About job sources">
            Free public job feeds shown to candidates as &quot;From the web&quot;. Refreshed every {hours} h when someone searches, never faster than each feed allows.
          </InfoTip>
        </h2>
        <button type="button" className="tl-btn tl-btn-secondary tl-btn-sm" style={{ marginLeft: "auto" }} disabled={busy} onClick={refresh} data-testid="job-sources-refresh">
          {busy && !pending ? <Spinner /> : null}
          Refresh now
        </button>
      </div>
      <div className="tl-table-wrap tl-table-scroll">
        <table className="tl-table">
          <thead>
            <tr>
              <th>Source</th>
              <th className="tl-col-sm">Jobs</th>
              <th>Last refresh</th>
              <th className="tl-col-md">Min. interval</th>
              <th style={{ width: 72 }}>On</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <a href={r.homepage} target="_blank" rel="noopener noreferrer" style={{ color: "var(--ink)", fontWeight: 600 }}>
                    {r.name}
                  </a>
                </td>
                <td className="ad-num tl-col-sm">{r.live.toLocaleString("en-US")}</td>
                <td>
                  {r.error ? (
                    <span className="tl-pill tl-pill-warn" title={r.error}>
                      Failed
                    </span>
                  ) : (
                    <span style={{ color: "var(--muted)" }}>{r.lastOk ? fmtDate(r.lastOk, true) : "Never"}</span>
                  )}
                </td>
                <td className="tl-col-md" style={{ color: "var(--muted)" }}>
                  {r.minHours} h
                </td>
                <td>
                  <input
                    type="checkbox"
                    role="switch"
                    aria-label={`${r.name} on`}
                    checked={r.on}
                    disabled={busy && pending === r.id}
                    onChange={(e) => toggle(r.id, e.target.checked)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
