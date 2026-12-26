"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Drawer, Field, Modal, Pager, Select, Spinner, useConfirm, usePager, useToast } from "@/components/ui";
import { approveOrg, checkWebsite, createWorkspace, rejectOrg, requestInfo, saveOrgNote, setLeadStatus } from "@/app/admin/actions";
import { REJECT_REASONS } from "@/lib/admin/constants";
import type { LeadRow, OrgRow, OrgStatus } from "@/lib/admin/approvals";
import { Icon, Mark, Pill, fmtDate, type Tone } from "./bits";

type Tab = "pending" | "info_requested" | "approved" | "rejected" | "leads";
const TABS: { key: Tab; label: string }[] = [
  { key: "pending", label: "Pending" },
  { key: "info_requested", label: "Info requested" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "leads", label: "Demo leads" },
];
const STATUS: Record<OrgStatus, [string, Tone]> = {
  pending: ["Pending", "grey"],
  info_requested: ["Info requested", "info"],
  approved: ["Approved", "ok"],
  rejected: ["Rejected", "bad"],
};
const LEAD: Record<LeadRow["status"], [string, Tone]> = {
  new: ["New", "indigo"],
  booked: ["Booked", "grey"],
  done: ["Demo done", "info"],
  converted: ["Workspace created", "ok"],
  lost: ["Lost", "bad"],
};

export function ApprovalsView({ orgs, leads, plans, initialTab }: { orgs: OrgRow[]; leads: LeadRow[]; plans: { id: string; name: string; slug: string }[]; initialTab?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>(TABS.some((t) => t.key === initialTab) ? (initialTab as Tab) : "pending");
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [wsLead, setWsLead] = useState<LeadRow | null>(null);

  const filtered = useMemo(() => orgs.filter((o) => o.status === tab), [orgs, tab]);
  const pg = usePager(filtered);
  const pgL = usePager(leads);
  const count = (s: OrgStatus) => orgs.filter((o) => o.status === s).length;
  const openLeads = leads.filter((l) => l.status !== "converted" && l.status !== "lost").length;
  const review = orgs.find((o) => o.id === reviewId) ?? null;

  return (
    <>
      <h1 className="tl-h1">Employer approvals</h1>

      <div role="tablist" aria-label="Status" className="tl-tabs">
        {TABS.map((t) => {
          const n = t.key === "pending" ? count("pending") : t.key === "info_requested" ? count("info_requested") : t.key === "leads" ? openLeads : null;
          return (
            <button key={t.key} type="button" role="tab" className="tl-tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}>
              {t.label} {n ? <span style={{ color: "var(--muted)", fontWeight: 500 }}>{n}</span> : null}
            </button>
          );
        })}
      </div>

      {tab !== "leads" ? (
        <div className="tl-table-wrap">
          <div className="tl-table-scroll">
            <table className="tl-table" style={{ minWidth: 820 }}>
              <thead>
                <tr>
                  <th>Company</th>
                  <th className="tl-col-sm">Applicant</th>
                  <th className="tl-col-md">Email</th>
                  <th className="tl-col-md">Website</th>
                  <th className="tl-col-md">Submitted</th>
                  <th>Checks</th>
                  <th>
                    <span className="tl-sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map((o) => (
                  <tr key={o.id} className="ad-row-btn" aria-current={reviewId === o.id ? "true" : undefined} onClick={() => setReviewId(o.id)}>
                    <td>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 10, fontWeight: 600, color: "var(--ink)" }}>
                        <Mark name={o.name} />
                        {o.name}
                      </span>
                    </td>
                    <td className="tl-col-sm">
                      {o.owner ? (
                        <span style={{ color: "var(--ink)", fontWeight: 500 }}>{o.owner.name}</span>
                      ) : (
                        <span className="tl-muted">{o.source === "demo" ? "Invite sent" : "—"}</span>
                      )}
                    </td>
                    <td className="tl-col-md">{o.owner?.email ?? "—"}</td>
                    <td className="tl-col-md">{o.website ?? "—"}</td>
                    <td className="ad-num tl-col-md">{fmtDate(o.created_at)}</td>
                    <td>
                      <Pill tone={o.passed === 3 ? "ok" : "warn"}>{o.passed}/3</Pill>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <button
                        type="button"
                        className="tl-btn tl-btn-secondary tl-btn-sm"
                        aria-label={`Review ${o.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setReviewId(o.id);
                        }}
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filtered.length === 0 ? <div className="tl-empty">Nothing here.</div> : null}
          <Pager {...pg} />
        </div>
      ) : (
        <div className="tl-table-wrap">
          <div className="tl-table-scroll">
            <table className="tl-table" style={{ minWidth: 860 }}>
              <thead>
                <tr>
                  <th>Lead</th>
                  <th className="tl-col-md">Email</th>
                  <th className="tl-col-sm">Company</th>
                  <th className="tl-col-md">Job title</th>
                  <th className="tl-col-md">Team size</th>
                  <th className="tl-col-sm">Demo slot</th>
                  <th>Status</th>
                  <th>
                    <span className="tl-sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {pgL.rows.map((l) => (
                  <LeadRowView key={l.id} lead={l} onCreate={() => setWsLead(l)} onDone={() => router.refresh()} toast={toast} />
                ))}
              </tbody>
            </table>
          </div>
          {leads.length === 0 ? <div className="tl-empty">No demo requests yet.</div> : null}
          <Pager {...pgL} />
        </div>
      )}

      {review ? <ReviewDrawer key={review.id} org={review} onClose={() => setReviewId(null)} /> : null}
      {wsLead ? <WorkspaceDrawer key={wsLead.id} lead={wsLead} plans={plans} onClose={() => setWsLead(null)} /> : null}
    </>
  );
}

function LeadRowView({ lead: l, onCreate, onDone, toast }: { lead: LeadRow; onCreate: () => void; onDone: () => void; toast: (m: string) => void }) {
  const [pending, start] = useTransition();
  const [label, tone] = LEAD[l.status];
  const change = (status: "new" | "booked" | "done" | "lost") =>
    start(async () => {
      const r = await setLeadStatus({ leadId: l.id, status });
      toast(r.ok ? (r.message ?? "Updated") : r.error);
      if (r.ok) onDone();
    });
  const converted = l.status === "converted";
  return (
    <tr>
      <td style={{ fontWeight: 600, color: "var(--ink)" }}>{l.name}</td>
      <td className="tl-col-md">{l.email}</td>
      <td className="tl-col-sm">{l.company}</td>
      <td className="tl-col-md">{l.job_title ?? "—"}</td>
      <td className="tl-col-md">{l.company_size ?? "—"}</td>
      <td className="ad-num tl-col-sm">{fmtDate(l.preferred_at, true)}</td>
      <td>
        {converted ? (
          <Pill tone={tone}>{label}</Pill>
        ) : (
          <Select
            size="sm"
            label={`Status for ${l.name}`}
            value={l.status}
            disabled={pending}
            onChange={(v) => change(v as "new" | "booked" | "done" | "lost")}
            options={[
              { value: "new", label: "New" },
              { value: "booked", label: "Booked" },
              { value: "done", label: "Demo done" },
              { value: "lost", label: "Lost" },
            ]}
          />
        )}
      </td>
      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
        {l.status === "booked" || l.status === "new" ? (
          <button type="button" className="tl-btn tl-btn-secondary tl-btn-sm" disabled={pending} onClick={() => change("done")}>
            Mark demo done
          </button>
        ) : (
          <button
            type="button"
            className={l.status === "done" ? "tl-btn tl-btn-primary tl-btn-sm" : "tl-btn tl-btn-secondary tl-btn-sm"}
            disabled={converted || l.status === "lost"}
            onClick={onCreate}
          >
            Create workspace
          </button>
        )}
      </td>
    </tr>
  );
}

function ReviewDrawer({ org, onClose }: { org: OrgRow; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const ask = useConfirm();
  const [busy, start] = useTransition();
  const [note, setNote] = useState(org.note);
  const [site, setSite] = useState<{ ok: boolean; note: string } | null>(null);
  const [modal, setModal] = useState<null | "info" | "reject">(null);
  const [infoMsg, setInfoMsg] = useState("");
  const [infoErr, setInfoErr] = useState("");
  const [reason, setReason] = useState("");
  const [rejNote, setRejNote] = useState("");
  const [status, tone] = STATUS[org.status];
  const actionable = org.status === "pending" || org.status === "info_requested";

  useEffect(() => {
    let live = true;
    checkWebsite(org.id).then((r) => live && setSite(r));
    return () => {
      live = false;
    };
  }, [org.id]);

  const finish = (r: { ok: true; message?: string } | { ok: false; error: string }) => {
    toast(r.ok ? (r.message ?? "Done") : r.error);
    if (r.ok) {
      setModal(null);
      onClose();
      router.refresh();
    } else if (modal === "info") setInfoErr(r.error);
  };

  const approve = async () => {
    if (!(await ask({ title: `Approve ${org.name}?`, body: "They can publish jobs and see candidates.", confirmLabel: "Approve" }))) return;
    start(async () => finish(await approveOrg(org.id)));
  };

  const saveNote = () => {
    if (note === org.note) return;
    start(async () => {
      const r = await saveOrgNote(org.id, note);
      toast(r.ok ? (r.message ?? "Saved") : r.error);
    });
  };

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={org.name}
        subtitle={
          <span style={{ display: "inline-flex", gap: 6 }}>
            <Pill tone={tone}>{status}</Pill>
            {org.source === "demo" ? <Pill tone="indigo">From demo</Pill> : null}
          </span>
        }
        footer={
          actionable ? (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", width: "100%" }}>
              <button type="button" className="tl-btn tl-btn-danger-outline" style={{ marginRight: "auto" }} disabled={busy} onClick={() => setModal("reject")}>
                Reject
              </button>
              <button type="button" className="tl-btn tl-btn-secondary" disabled={busy} onClick={() => setModal("info")}>
                Request info
              </button>
              <button type="button" className="tl-btn tl-btn-primary" disabled={busy} aria-busy={busy} onClick={approve}>
                Approve
              </button>
            </div>
          ) : undefined
        }
      >
        {/* Take initial focus here so the drawer opens at the top, not on the note field */}
        <section data-autofocus tabIndex={-1} style={{ outline: "none" }}>
          <h3 className="ad-sec">Company</h3>
          <Kv k="Website" v={org.website ?? "Not provided"} />
          <Kv k="Registration no." v={org.registration_no ?? "Not provided"} />
          <Kv k="Industry" v={org.industry ?? "—"} />
          <Kv k="Country" v={org.country ?? "—"} />
          <Kv k="Size" v={org.size ?? "—"} />
          <Kv k="Submitted" v={fmtDate(org.created_at)} />
          {org.plan ? <Kv k="Plan" v={org.plan} /> : null}
          {org.status === "rejected" && org.reject_reason ? <Kv k="Reason" v={org.reject_reason} /> : null}
          {org.status === "info_requested" && org.info_request ? <Kv k="Asked for" v={org.info_request} /> : null}
        </section>
        <section>
          <h3 className="ad-sec">Automatic checks</h3>
          {org.checks.map((c) => (
            <CheckRow key={c.key} ok={c.ok} label={c.label} note={c.ok ? undefined : c.note} />
          ))}
          {site ? (
            <CheckRow ok={site.ok} label="Website reachable" note={site.ok ? undefined : site.note} />
          ) : (
            <div className="ad-chk">
              <Spinner />
              <span className="tl-muted">Checking website…</span>
            </div>
          )}
        </section>
        <section>
          <h3 className="ad-sec">Applicant</h3>
          <Kv k="Name" v={org.owner?.name ?? "—"} />
          <Kv k="Role" v={org.owner?.role ?? "—"} />
          <Kv k="Work email" v={org.owner?.email ?? "—"} />
          <Kv k="Phone" v={org.owner?.phone ?? "—"} />
        </section>
        <Field label="Internal note">
          <textarea rows={3} value={note} placeholder="Only admins see this" onChange={(e) => setNote(e.target.value)} onBlur={saveNote} />
        </Field>
      </Drawer>

      <Modal
        open={modal === "info"}
        onClose={() => setModal(null)}
        title={`Request info from ${org.owner?.name ?? org.name}`}
        footer={
          <>
            <button type="button" className="tl-btn tl-btn-secondary" onClick={() => setModal(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="tl-btn tl-btn-primary"
              disabled={busy}
              aria-busy={busy}
              onClick={() => {
                if (!infoMsg.trim()) return setInfoErr("Write a message first.");
                start(async () => finish(await requestInfo({ orgId: org.id, message: infoMsg })));
              }}
            >
              Send
            </button>
          </>
        }
      >
        <Field label="Message" error={infoErr || undefined}>
          <textarea
            rows={4}
            value={infoMsg}
            aria-invalid={!!infoErr}
            onChange={(e) => (setInfoMsg(e.target.value), setInfoErr(""))}
            placeholder="For example: please share your company registration certificate."
          />
        </Field>
      </Modal>

      <Modal
        open={modal === "reject"}
        onClose={() => setModal(null)}
        title={`Reject ${org.name}?`}
        footer={
          <>
            <button type="button" className="tl-btn tl-btn-secondary" onClick={() => setModal(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="tl-btn tl-btn-danger"
              disabled={!reason || busy}
              aria-busy={busy}
              onClick={() => start(async () => finish(await rejectOrg({ orgId: org.id, reason: reason as (typeof REJECT_REASONS)[number], note: rejNote })))}
            >
              Reject
            </button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <Field group label="Reason">
            <Select
              label="Reason"
              fullWidth
              value={reason}
              required
              onChange={setReason}
              placeholder="Choose a reason"
              options={[{ value: "", label: "Choose a reason" }, ...REJECT_REASONS.map((r) => ({ value: r, label: r }))]}
            />
          </Field>
          <Field label="Note" help="Sent to the applicant">
            <textarea rows={3} value={rejNote} onChange={(e) => setRejNote(e.target.value)} />
          </Field>
        </div>
      </Modal>
      {ask.element}
    </>
  );
}

const Kv = ({ k, v }: { k: string; v: string }) => (
  <div className="ad-kv">
    <span>{k}</span>
    <span>{v}</span>
  </div>
);

function CheckRow({ ok, label, note }: { ok: boolean; label: string; note?: string }) {
  return (
    <div className="ad-chk">
      <span style={{ color: ok ? "var(--ok-ink)" : "var(--warn-ink)", display: "inline-flex" }} role="img" aria-label={ok ? "Pass" : "Warning"}>
        {ok ? <Icon.check /> : <Icon.warn />}
      </span>
      <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <span>{label}</span>
        {note ? <span style={{ fontSize: 13, color: "var(--warn-ink)" }}>{note}</span> : null}
      </span>
    </div>
  );
}

function WorkspaceDrawer({ lead, plans, onClose }: { lead: LeadRow; plans: { id: string; name: string; slug: string }[]; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const ask = useConfirm();
  const [busy, start] = useTransition();
  const [company, setCompany] = useState(lead.company);
  const [email, setEmail] = useState(lead.email);
  const [planId, setPlanId] = useState(plans.find((p) => p.slug === "growth")?.id ?? plans[0]?.id ?? "");
  const [trial, setTrial] = useState("");
  const [err, setErr] = useState("");

  const submit = async () => {
    setErr("");
    const plan = plans.find((p) => p.id === planId)?.name ?? "";
    if (!(await ask({ title: `Create ${company}?`, body: `A pre-approved ${plan} workspace. ${email} gets an invite link by email.`, confirmLabel: "Create and send" }))) return;
    start(async () => {
      const r = await createWorkspace({ leadId: lead.id, company, email, planId, trialEndsAt: trial || undefined });
      if (!r.ok) return setErr(r.error);
      toast(r.message ?? "Workspace created");
      onClose();
      router.refresh();
    });
  };

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title="Create workspace"
        subtitle={`From demo with ${lead.name}`}
        footer={
          <>
            <button type="button" className="tl-btn tl-btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="tl-btn tl-btn-primary" disabled={busy} aria-busy={busy} onClick={submit}>
              Create and send invite
            </button>
          </>
        }
      >
        <Field label="Company name">
          <input type="text" value={company} onChange={(e) => setCompany(e.target.value)} />
        </Field>
        <Field label="Admin email">
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <div className="ad-grid">
          <Field group label="Plan">
            <Select label="Plan" fullWidth value={planId} onChange={setPlanId} options={plans.map((p) => ({ value: p.id, label: p.name }))} />
          </Field>
          <Field label="Trial ends" help="Optional">
            <input type="date" value={trial} onChange={(e) => setTrial(e.target.value)} />
          </Field>
        </div>
        {err ? <span className="tl-error">{err}</span> : null}
      </Drawer>
      {ask.element}
    </>
  );
}
