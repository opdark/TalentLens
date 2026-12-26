"use client";
import { useState } from "react";
import { Pager, usePager } from "@/components/ui";
import type { CvReview } from "@/lib/ai/agents/cv";
import s from "@/app/cv-check/cv.module.css";

const STATUS_PILL = { Met: "tl-pill tl-pill-ok", Partial: "tl-pill tl-pill-warn", Missing: "tl-pill tl-pill-bad" } as const;

export function CvResultTabs({ review }: { review: CvReview }) {
  const reqs = review.requirements ?? [];
  const [tab, setTab] = useState<"breakdown" | "edits">(reqs.length ? "breakdown" : "edits");
  const [open, setOpen] = useState<Record<number, boolean>>({ 0: true });
  const pg = usePager(reqs);
  const tabs: ["breakdown" | "edits", string][] = [
    ...(reqs.length ? ([["breakdown", "Breakdown"]] as ["breakdown", string][]) : []),
    ["edits", `Edits (${review.suggestions.length})`],
  ];
  return (
    <>
      <div role="tablist" className="tl-tabs" aria-label="Result views">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" className="tl-tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === "breakdown" ? (
        <div className="tl-table-wrap">
          <div className="tl-table-scroll">
            <table className={`tl-table ${s.reqTable}`}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "28%" }}>
                    Requirement
                  </th>
                  <th scope="col" className="tl-col-sm" style={{ width: "14%" }}>
                    Priority
                  </th>
                  <th scope="col" style={{ width: "14%" }}>
                    Status
                  </th>
                  <th scope="col" style={{ width: "44%" }}>
                    Evidence
                  </th>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map((r, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 600, color: "var(--ink)" }}>{r.name}</td>
                    <td className="tl-col-sm" style={{ whiteSpace: "nowrap" }}>
                      {r.nice ? "Nice to have" : "Must have"}
                    </td>
                    <td>
                      <span className={STATUS_PILL[r.status]}>{r.status}</span>
                    </td>
                    <td style={{ lineHeight: 1.5 }}>{r.evidence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager {...pg} />
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {review.suggestions.map((e, i) => {
            const isOpen = !!open[i];
            const impact = e.impact ?? "Medium";
            return (
              <div key={i} className={`tl-card ${s.edit}`}>
                <button type="button" className={s.editBtn} aria-expanded={isOpen} onClick={() => setOpen({ ...open, [i]: !isOpen })}>
                  <span style={{ flex: 1, fontSize: 15, fontWeight: 600, color: "var(--ink)" }}>{e.section}</span>
                  <span className={impact === "High" ? "tl-pill tl-pill-indigo" : "tl-pill tl-pill-grey"}>{impact} impact</span>
                  <span style={{ fontSize: 18, color: "var(--muted)", width: 16, textAlign: "center" }} aria-hidden="true">
                    {isOpen ? "−" : "+"}
                  </span>
                </button>
                {isOpen ? (
                  <div className={s.editBody}>
                    {e.before ? (
                      <div className={s.ba}>
                        <span className="tl-pill tl-pill-bad" style={{ flex: "none" }}>
                          Before
                        </span>
                        <span>{e.before}</span>
                      </div>
                    ) : null}
                    <div className={s.ba}>
                      <span className="tl-pill tl-pill-ok" style={{ flex: "none" }}>
                        After
                      </span>
                      <span>{e.after}</span>
                    </div>
                    {e.why ? <span style={{ fontSize: 13, color: "var(--muted)" }}>{e.why}</span> : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
