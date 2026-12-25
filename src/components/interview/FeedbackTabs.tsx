"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { ReportDetails } from "@/lib/ai/agents/reporter";

export function FeedbackTabs({ details }: { details: ReportDetails }) {
  const [tab, setTab] = useState<"strengths" | "gaps" | "model">("strengths");
  const items = tab === "gaps" ? details.gaps : details.strengths;
  const tabs: [typeof tab, string][] = [["strengths", "Strengths"], ["gaps", "To work on"], ...(details.model_answer ? ([["model", "Model answer"]] as [typeof tab, string][]) : [])];
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div role="tablist" className="tl-tabs" aria-label="Feedback">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" className="tl-tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab !== "model" ? (
        items.length ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 12 }} role="tabpanel">
            {items.map((s, i) => (
              <div key={i} className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 6, padding: "14px 16px" }}>
                <div style={{ fontSize: 15, fontWeight: 600 }}>{s.title}</div>
                {s.quote ? <blockquote style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: "var(--ink-2)", paddingLeft: 12, borderLeft: `2px solid ${tab === "gaps" ? "var(--warn-ink)" : "var(--ok-ink)"}` }}>{s.quote}</blockquote> : null}
              </div>
            ))}
          </div>
        ) : (
          <p className="tl-muted" style={{ margin: 0, fontSize: 14 }} role="tabpanel">{tab === "gaps" ? "Nothing major to work on." : "Answer a few more questions to see strengths."}</p>
        )
      ) : details.model_answer ? (
        <div className="tl-card" role="tabpanel" style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 15, lineHeight: 1.6, color: "var(--ink-2)", padding: "18px 20px" }}>
          <div style={{ fontSize: 16, fontWeight: 600, color: "var(--ink)" }}>&ldquo;{details.model_answer.question}&rdquo;</div>
          {details.model_answer.parts.map((p) => (
            <p key={p.label} style={{ margin: 0 }}>
              <strong>{p.label}:</strong> {p.text}
            </p>
          ))}
        </div>
      ) : null}
    </section>
  );
}

/** Refreshes the page until the report is ready. */
export function WaitForReport() {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 2500);
    return () => clearInterval(t);
  }, [router]);
  return null;
}
