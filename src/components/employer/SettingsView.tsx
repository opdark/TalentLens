"use client";
import { ChatApps } from "@/components/dash/ChatApps";
import { useEffect, useMemo, useState } from "react";
import { Combobox, DOMAINS, Field, InfoTip, Modal, Pager, Select, useConfirm, usePager } from "@/components/ui";
import {
  cancelInvite,
  connectCalcom,
  deleteCandidateData,
  disconnectAccount,
  inviteMember,
  removeMember,
  saveCompany,
  saveInterviewDefaults,
  searchCandidates,
  setMemberRole,
  type CandidateHit,
} from "@/lib/employer/actions/settings";
import { longDate } from "@/lib/employer/format";
import type { PlanLimits, Usage } from "@/lib/employer/limits";
import { CalendarIcon, FolderIcon } from "./icons";
import { useAction } from "./useAction";

export type SettingsTab = "company" | "team" | "interviews" | "accounts" | "apps" | "billing";
type Role = "owner" | "admin" | "recruiter" | "hiring_manager";
type Props = {
  initialTab: SettingsTab;
  orgName: string;
  canManage: boolean;
  approved: boolean;
  me: string;
  company: { name: string; industry: string; about: string; website: string; size: string; data_retention_days: number };
  retention: { due: { applications: number; interviews: number }; last: { at: string; applications: number; interviews: number } | null };
  members: { id: string; role: Role; name: string; email: string }[];
  invites: { id: string; email: string; role: Role; expires_at: string }[];
  defaults: { tone: "friendly" | "neutral" | "formal"; turn_length: "short" | "standard"; practice: boolean; level: "foundation" | "intermediate" | "advanced" | "expert" };
  calendar: { provider: string; email: string | null; bookingUrl: string | null } | null;
  google: { email: string | null } | null;
  plan: { name: string; slug: string; limits: PlanLimits; renews: string };
  usage: Usage;
  plans: { id: string; slug: string; name: string; price: number | null; features: string[]; popular: boolean }[];
};

const TABS: [SettingsTab, string][] = [
  ["company", "Company"],
  ["team", "Team"],
  ["interviews", "Interviews"],
  ["accounts", "Connected accounts"],
  ["apps", "Chat apps"],
  ["billing", "Billing"],
];
const ROLE_LABEL: Record<Role, string> = { owner: "Owner", admin: "Admin", recruiter: "Recruiter", hiring_manager: "Hiring manager" };
const SIZES = ["1–10", "11–50", "51–200", "201–1,000", "1,000+"];
const PROVIDER: Record<string, string> = { calcom: "Cal.com", google_calendar: "Google Calendar", outlook: "Outlook" };

export function SettingsView(p: Props) {
  const [tab, setTab] = useState<SettingsTab>(p.initialTab);
  const pick = (t: SettingsTab) => {
    setTab(t);
    window.history.replaceState(null, "", `/employer/settings?tab=${t}`);
  };
  return (
    <div className="emp-page emp-wide">
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <h1 className="tl-h1">Settings</h1>
        <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>{p.orgName}</p>
      </div>
      <div role="tablist" aria-label="Settings sections" className="tl-tabs">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" role="tab" className="tl-tab" aria-selected={tab === k} onClick={() => pick(k)}>
            {label}
          </button>
        ))}
      </div>
      {!p.canManage && tab !== "billing" ? (
        <p className="tl-help" style={{ margin: 0 }}>
          Only workspace owners and admins can change these settings.
        </p>
      ) : null}
      {tab === "company" ? <CompanyTab {...p} /> : null}
      {tab === "team" ? <TeamTab {...p} /> : null}
      {tab === "interviews" ? <InterviewsTab {...p} /> : null}
      {tab === "accounts" ? <AccountsTab {...p} /> : null}
      {tab === "apps" ? <ChatApps about="Ask Claude, ChatGPT or another chat app about your jobs, candidates and interview reports, and let it act for you if you choose." /> : null}
      {tab === "billing" ? <BillingTab {...p} /> : null}
    </div>
  );
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const PERIOD: Record<number, string> = { 90: "90 days", 180: "6 months", 365: "1 year" };

/** Explains the automatic cleanup that enforces the setting above, with what is due soon. */
function RetentionNote({ days, retention }: { days: number; retention: Props["retention"] }) {
  const { due, last } = retention;
  return (
    <div data-testid="retention-note" style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "var(--muted)" }}>
      <p style={{ margin: 0 }}>
        Applications and interview reports are deleted automatically {PERIOD[days] ?? `${days} days`} after a candidate&apos;s last activity.
        Candidates keep their own CVs.
      </p>
      <p style={{ margin: 0 }}>
        {due.applications || due.interviews
          ? `Due in the next 30 days: ${plural(due.applications, "application")} and ${plural(due.interviews, "interview")}.`
          : "Nothing is due for deletion in the next 30 days."}
        {last ? ` Last cleanup ${longDate(last.at)}: ${plural(last.applications, "application")} and ${plural(last.interviews, "interview")} deleted.` : ""}
      </p>
    </div>
  );
}

function CompanyTab({ company, retention, canManage, approved }: Props) {
  const act = useAction();
  const [c, setC] = useState(company);
  const [busy, setBusy] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const set = <K extends keyof typeof c>(k: K, v: (typeof c)[K]) => setC((x) => ({ ...x, [k]: v }));
  return (
    <section role="tabpanel" aria-label="Company" className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <label className="tl-label" style={{ flex: "1 1 240px" }}>
          Company name
          <input type="text" value={c.name} onChange={(e) => set("name", e.target.value)} disabled={!canManage} />
        </label>
        <label className="tl-label" style={{ flex: "1 1 240px" }}>
          Website
          <input type="url" placeholder="https://" value={c.website} onChange={(e) => set("website", e.target.value)} disabled={!canManage} />
        </label>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
          <div className="tl-label" style={{ flex: "1 1 200px" }}>
            <span>Industry</span>
            <Combobox
              label="Industry"
              fullWidth
              placeholder="Search industries"
              options={DOMAINS.map((d) => ({ value: d, label: d }))}
              value={[c.industry]}
              onChange={(v) => canManage && v[0] && set("industry", v[0])}
            />
          </div>
          <div className="tl-label" style={{ flex: "1 1 200px" }}>
            Company size
            <Select
              label="Company size"
              fullWidth
              value={c.size}
              onChange={(v) => set("size", v)}
              disabled={!canManage}
              options={[{ value: "", label: "Not set" }, ...[...new Set([...SIZES, ...(c.size && !SIZES.includes(c.size) ? [c.size] : [])])].map((s) => ({ value: s, label: s }))]}
            />
          </div>
        </div>
        <Field label="What your business does" help="Gives the Assistant context about your company.">
          <textarea rows={2} value={c.about} onChange={(e) => set("about", e.target.value)} disabled={!canManage} />
        </Field>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, paddingTop: 18, borderTop: "1px solid var(--line)" }}>
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Data and privacy</h3>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div className="tl-label" style={{ flex: "1 1 220px", maxWidth: 320 }}>
            Keep candidate data for
            <Select
              label="Keep candidate data for"
              fullWidth
              value={String(c.data_retention_days)}
              onChange={(v) => set("data_retention_days", Number(v))}
              disabled={!canManage}
              options={[
                { value: "90", label: "90 days" },
                { value: "180", label: "6 months" },
                { value: "365", label: "1 year" },
              ]}
            />
          </div>
          <button type="button" className="tl-btn tl-btn-danger-outline" disabled={!canManage || !approved} onClick={() => setDelOpen(true)}>
            Delete a candidate&apos;s data
          </button>
        </div>
        <RetentionNote days={company.data_retention_days} retention={retention} />
      </div>
      <div>
        <button
          type="button"
          className="tl-btn tl-btn-primary"
          aria-busy={busy}
          disabled={!canManage || busy}
          onClick={async () => {
            setBusy(true);
            await act.run(() => saveCompany({ ...c, data_retention_days: c.data_retention_days as 90 | 180 | 365 }));
            setBusy(false);
          }}
        >
          Save
        </button>
      </div>
      {delOpen ? <DeleteCandidate onClose={() => setDelOpen(false)} /> : null}
      {act.element}
    </section>
  );
}

function DeleteCandidate({ onClose }: { onClose: () => void }) {
  const act = useAction();
  const ask = useConfirm();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<CandidateHit[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      const r = await searchCandidates(q).catch(() => null);
      if (!live) return;
      setLoading(false);
      if (r?.ok) setHits(r.data ?? []);
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);
  const picked = hits.find((h) => h.id === sel);
  return (
    <>
      <Modal
        open={!ask.element}
        onClose={onClose}
        title="Delete a candidate's data"
        footer={
          <>
            <button type="button" className="tl-btn tl-btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="tl-btn tl-btn-danger"
              disabled={!picked}
              onClick={async () => {
                if (!picked) return;
                if (
                  !(await ask({
                    title: `Delete all data for ${picked.name}?`,
                    body: "Their applications, interviews and reports for your company are deleted. This can't be undone.",
                    confirmLabel: "Delete",
                    danger: true,
                  }))
                )
                  return;
                const r = await act.run(() => deleteCandidateData(picked.id), { success: `${picked.name}'s data deleted` });
                if (r.ok) onClose();
              }}
            >
              Delete
            </button>
          </>
        }
      >
        <label className="tl-label">
          Find candidate
          <input type="search" placeholder="Name or email" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div role="radiogroup" aria-label="Candidates" style={{ display: "flex", flexDirection: "column", maxHeight: 260, overflowY: "auto" }}>
          {hits.map((h) => (
            <label key={h.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderBottom: "1px solid var(--line)", cursor: "pointer" }}>
              <input type="radio" name="del-cand" checked={sel === h.id} onChange={() => setSel(h.id)} />
              <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>{h.name}</span>
                <span style={{ fontSize: 13, color: "var(--muted)", overflowWrap: "anywhere" }}>
                  {h.email} · {h.applications} {h.applications === 1 ? "application" : "applications"}
                </span>
              </span>
            </label>
          ))}
          {!loading && !hits.length ? <span className="tl-help">No candidates match</span> : null}
        </div>
      </Modal>
      {ask.element}
      {act.element}
    </>
  );
}

function TeamTab({ members, invites, canManage, me }: Props) {
  const act = useAction();
  const ask = useConfirm();
  const [inviteOpen, setInviteOpen] = useState(false);
  const rows = useMemo(
    () => [...members.map((m) => ({ ...m, pending: false })), ...invites.map((i) => ({ id: i.id, role: i.role, name: i.email, email: "Invite sent", pending: true }))],
    [members, invites],
  );
  const pg = usePager(rows);
  return (
    <section role="tabpanel" aria-label="Team" className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <h2 className="tl-h2" style={{ flex: 1 }}>
          Team
        </h2>
        <button type="button" className="tl-btn tl-btn-primary" disabled={!canManage} onClick={() => setInviteOpen(true)}>
          Invite teammate
        </button>
      </div>
      <div className="tl-table-wrap">
        <div className="tl-table-scroll">
          <table className="tl-table" style={{ minWidth: 520 }}>
            <thead>
              <tr>
                <th scope="col">Member</th>
                <th scope="col" className="tl-col-md">
                  Email
                </th>
                <th scope="col">Role</th>
                <th scope="col" style={{ textAlign: "right" }}>
                  <span className="tl-sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {pg.rows.map((m) => (
                <tr key={m.id}>
                  <td style={{ fontWeight: 600, color: "var(--ink)" }}>
                    {m.name}
                    {m.id === me ? (
                      <span className="tl-muted" style={{ fontWeight: 400 }}>
                        {" "}
                        (you)
                      </span>
                    ) : null}
                  </td>
                  <td className="tl-col-md">{m.email}</td>
                  <td>
                    {m.pending ? (
                      <span className="tl-pill tl-pill-warn">Invited · {ROLE_LABEL[m.role]}</span>
                    ) : m.role === "owner" || !canManage || m.id === me ? (
                      ROLE_LABEL[m.role]
                    ) : (
                      <Select
                        size="sm"
                        label={`Role for ${m.name}`}
                        value={m.role}
                        onChange={async (nv) => {
                          const v = nv as "admin" | "recruiter" | "hiring_manager";
                          if (await ask({ title: `Make ${m.name} ${ROLE_LABEL[v]}?`, body: "Their access changes right away.", confirmLabel: "Change role" }))
                            await act.run(() => setMemberRole(m.id, v));
                        }}
                        options={[
                          { value: "admin", label: "Admin" },
                          { value: "recruiter", label: "Recruiter" },
                          { value: "hiring_manager", label: "Hiring manager" },
                        ]}
                      />
                    )}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    {canManage && m.id !== me && m.role !== "owner" ? (
                      <button
                        type="button"
                        className="tl-btn tl-btn-danger-outline tl-btn-sm"
                        aria-label={`Remove ${m.name}`}
                        onClick={async () => {
                          if (m.pending) {
                            if (await ask({ title: `Cancel the invite for ${m.name}?`, body: "The invite link stops working.", confirmLabel: "Cancel invite", danger: true }))
                              await act.run(() => cancelInvite(m.id));
                          } else if (await ask({ title: `Remove ${m.name}?`, body: "They lose access to this workspace.", confirmLabel: "Remove", danger: true }))
                            await act.run(() => removeMember(m.id));
                        }}
                      >
                        {m.pending ? "Cancel" : "Remove"}
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager {...pg} />
      </div>
      {inviteOpen ? <InviteModal onClose={() => setInviteOpen(false)} /> : null}
      {ask.element}
      {act.element}
    </section>
  );
}

function InviteModal({ onClose }: { onClose: () => void }) {
  const act = useAction();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "recruiter" | "hiring_manager">("recruiter");
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Modal
        open
        onClose={onClose}
        title="Invite a teammate"
        footer={
          <>
            <button type="button" className="tl-btn tl-btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="tl-btn tl-btn-primary"
              aria-busy={busy}
              disabled={busy || !email.includes("@")}
              onClick={async () => {
                setBusy(true);
                const r = await act.run(() => inviteMember({ email, role }));
                setBusy(false);
                if (r.ok || r.upgrade) onClose();
              }}
            >
              Send invite
            </button>
          </>
        }
      >
        <label className="tl-label">
          Work email
          <input type="email" autoComplete="off" placeholder="name@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <div className="tl-label">
          Role
          <Select
            label="Role"
            fullWidth
            value={role}
            onChange={(v) => setRole(v as typeof role)}
            options={[
              { value: "recruiter", label: "Recruiter" },
              { value: "hiring_manager", label: "Hiring manager" },
              { value: "admin", label: "Admin" },
            ]}
          />
        </div>
      </Modal>
      {act.element}
    </>
  );
}

function Seg<T extends string>({ label, options, value, onChange, disabled }: { label: string; options: [T, string][]; value: T; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      <span style={{ flex: "1 1 200px", fontSize: 14, fontWeight: 500, color: "var(--ink)" }}>{label}</span>
      <div role="group" aria-label={label} className="tl-seg">
        {options.map(([v, l]) => (
          <button key={v} type="button" aria-pressed={value === v} disabled={disabled} onClick={() => onChange(v)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

function InterviewsTab({ defaults, canManage }: Props) {
  const act = useAction();
  const [d, setD] = useState(defaults);
  return (
    <section role="tabpanel" aria-label="Interviews" className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <span className="tl-help">Defaults for new jobs. Each job can change them.</span>
      <Seg
        label="Assistant tone"
        disabled={!canManage}
        options={[
          ["friendly", "Friendly"],
          ["neutral", "Neutral"],
          ["formal", "Formal"],
        ]}
        value={d.tone}
        onChange={(v) => setD({ ...d, tone: v })}
      />
      <Seg
        label="Turn length"
        disabled={!canManage}
        options={[
          ["short", "Short"],
          ["standard", "Standard"],
        ]}
        value={d.turn_length}
        onChange={(v) => setD({ ...d, turn_length: v })}
      />
      <Seg
        label="Default difficulty"
        disabled={!canManage}
        options={[
          ["foundation", "Foundation"],
          ["intermediate", "Intermediate"],
          ["advanced", "Advanced"],
          ["expert", "Expert"],
        ]}
        value={d.level}
        onChange={(v) => setD({ ...d, level: v })}
      />
      <label style={{ display: "flex", alignItems: "center", gap: 12, borderTop: "1px solid var(--line)", paddingTop: 16, cursor: "pointer" }}>
        <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ fontSize: 14, fontWeight: 500, color: "var(--ink)" }}>Practice round</span>
          <span style={{ fontSize: 12, color: "var(--muted)" }}>Candidates can warm up first</span>
        </span>
        <input type="checkbox" role="switch" aria-label="Practice round" checked={d.practice} disabled={!canManage} onChange={(e) => setD({ ...d, practice: e.target.checked })} />
      </label>
      <div>
        <button type="button" className="tl-btn tl-btn-primary" disabled={!canManage} onClick={() => act.run(() => saveInterviewDefaults(d))}>
          Save
        </button>
      </div>
      {act.element}
    </section>
  );
}

function AccountsTab({ calendar, google, canManage }: Props) {
  const act = useAction();
  const ask = useConfirm();
  const [choosing, setChoosing] = useState(!calendar);
  const [calcomOpen, setCalcomOpen] = useState(false);
  const [url, setUrl] = useState(calendar?.bookingUrl ?? "");
  const calLine = calendar ? [PROVIDER[calendar.provider] ?? "Calendar", calendar.email ?? calendar.bookingUrl].filter(Boolean).join(" · ") : null;
  return (
    <section role="tabpanel" aria-label="Connected accounts" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div className="tl-card" style={{ display: "flex", flexDirection: "column", paddingTop: 4, paddingBottom: 4 }}>
        <div className="emp-conn" style={{ flexDirection: "column", alignItems: "stretch", gap: 0, padding: 0 }}>
          <div className="emp-conn">
            <span className="emp-conn-ico" aria-hidden="true">
              <CalendarIcon />
            </span>
            <span className="emp-conn-t">
              <b>Calendar for interviews</b>
              {calLine ? <span>{calLine}</span> : <span style={{ color: "var(--muted)" }}>Not connected</span>}
            </span>
            {calendar ? (
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span className="tl-pill tl-pill-ok">Connected</span>
                <button type="button" className="tl-btn tl-btn-secondary tl-btn-sm" disabled={!canManage} onClick={() => setChoosing(true)}>
                  Change
                </button>
                <button
                  type="button"
                  className="tl-btn tl-btn-danger-outline tl-btn-sm"
                  disabled={!canManage}
                  onClick={async () => {
                    if (
                      await ask({
                        title: `Disconnect ${PROVIDER[calendar.provider] ?? "calendar"}?`,
                        body: "Candidates can't book interviews until you connect a calendar.",
                        confirmLabel: "Disconnect",
                        danger: true,
                      })
                    ) {
                      const r = await act.run(() => disconnectAccount("calendar"));
                      if (r.ok) setChoosing(true);
                    }
                  }}
                >
                  Disconnect
                </button>
              </div>
            ) : null}
          </div>
          {choosing ? (
            <div role="group" aria-label="Choose a calendar" style={{ display: "flex", gap: 8, flexWrap: "wrap", padding: "0 0 16px 54px" }}>
              {canManage ? (
                <a href="/api/google/oauth/start?kind=calendar" className="tl-btn tl-btn-secondary">
                  Google Calendar
                </a>
              ) : (
                <button type="button" className="tl-btn tl-btn-secondary" disabled>
                  Google Calendar
                </button>
              )}
              <button type="button" className="tl-btn tl-btn-secondary" disabled title="Coming soon">
                Outlook · soon
              </button>
              <button type="button" className="tl-btn tl-btn-secondary" disabled={!canManage} onClick={() => setCalcomOpen(true)}>
                Cal.com
              </button>
              {calendar ? (
                <button type="button" className="tl-btn tl-btn-ghost" onClick={() => setChoosing(false)}>
                  Cancel
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="emp-conn" style={{ alignItems: "flex-start" }}>
          <span className="emp-conn-ico" aria-hidden="true">
            <FolderIcon />
          </span>
          <span className="emp-conn-t">
            <b>Google account for CVs and sheets</b>
            {google ? <span>{google.email ?? "Connected"}</span> : <span style={{ color: "var(--muted)" }}>Not connected · CVs save to Drive and applicants to a Sheet</span>}
          </span>
          {google ? (
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span className="tl-pill tl-pill-ok">Connected</span>
              <button
                type="button"
                className="tl-btn tl-btn-danger-outline tl-btn-sm"
                disabled={!canManage}
                onClick={async () => {
                  if (await ask({ title: "Disconnect Google?", body: "New CVs stop saving to Drive and the Sheet stops updating.", confirmLabel: "Disconnect", danger: true }))
                    await act.run(() => disconnectAccount("google"));
                }}
              >
                Disconnect
              </button>
            </div>
          ) : canManage ? (
            <a href="/api/google/oauth/start?kind=google" className="tl-btn tl-btn-secondary tl-btn-sm">
              Connect Google
            </a>
          ) : null}
        </div>
      </div>
      <span className="tl-help">We handle everything else.</span>
      <Modal
        open={calcomOpen}
        onClose={() => setCalcomOpen(false)}
        title="Connect Cal.com"
        footer={
          <>
            <button type="button" className="tl-btn tl-btn-secondary" onClick={() => setCalcomOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="tl-btn tl-btn-primary"
              onClick={async () => {
                const r = await act.run(() => connectCalcom(url));
                if (r.ok) {
                  setCalcomOpen(false);
                  setChoosing(false);
                }
              }}
            >
              Connect
            </button>
          </>
        }
      >
        <Field label="Booking page link" help="Shortlisted candidates get this link to pick a time.">
          <input type="url" placeholder="https://cal.com/your-team/interview" value={url} onChange={(e) => setUrl(e.target.value)} />
        </Field>
      </Modal>
      {ask.element}
      {act.element}
    </section>
  );
}

function BillingTab({ plan, usage, plans }: Props) {
  const [changeOpen, setChangeOpen] = useState(false);
  const pg = usePager<{ id: string }>([]);
  const bars: [string, number, number][] = [
    ["Assistant interviews", usage.interviews, plan.limits.interviews],
    ["CV screens", usage.cv_screens, plan.limits.cv_screens],
    ["Active jobs", usage.jobs, plan.limits.jobs],
  ];
  return (
    <>
      <section role="tabpanel" aria-label="Billing" className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <span style={{ flex: "1 1 220px", display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: "-0.02em" }}>{plan.name}</span>
              <span className="tl-pill tl-pill-indigo">Current plan</span>
            </span>
            <span style={{ fontSize: 13, color: "var(--muted)" }}>{plan.slug === "trial" ? `Trial ends ${longDate(plan.renews)}` : `Renews ${longDate(plan.renews)}`}</span>
          </span>
          <button type="button" className="tl-btn tl-btn-primary" onClick={() => setChangeOpen(true)}>
            Change plan
          </button>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, paddingTop: 18, borderTop: "1px solid var(--line)" }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600, display: "flex", alignItems: "center", gap: 4 }}>
            This month
            <InfoTip label="About this month">All Assistant and integration costs are included.</InfoTip>
          </h3>
          {bars.map(([label, used, cap]) => {
            const pct = cap > 0 ? Math.min(100, Math.round((used / cap) * 100)) : 0;
            return (
              <div key={label} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ display: "flex", gap: 8, fontSize: 14 }}>
                  <span style={{ flex: 1, fontWeight: 500 }}>{label}</span>
                  <span style={{ color: "var(--ink-2)", fontVariantNumeric: "tabular-nums" }}>
                    {used.toLocaleString("en-US")} of {cap.toLocaleString("en-US")}
                  </span>
                </div>
                <div className="tl-bar" role="img" aria-label={`${label}: ${used} of ${cap} used`}>
                  <span style={{ width: `${pct}%`, background: pct >= 100 ? "var(--danger)" : pct >= 80 ? "var(--warn-ink)" : undefined }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h2 className="tl-h2">Invoices</h2>
        <div className="tl-table-wrap">
          <div className="tl-table-scroll">
            <table className="tl-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Amount</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="tl-sr-only">Download</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td colSpan={4} className="tl-empty">
                    No invoices yet
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <Pager {...pg} />
        </div>
      </section>

      <Modal open={changeOpen} onClose={() => setChangeOpen(false)} title="Change plan" large>
        <p className="tl-help" style={{ margin: 0 }}>
          Tell us which plan you want and we switch it for you. No card needed yet.
        </p>
        <div style={{ display: "flex", flexDirection: "column" }}>
          {plans.map((pl) => (
            <div key={pl.id} className="emp-plan">
              <span style={{ flex: "1 1 220px", display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <b style={{ fontSize: 15 }}>{pl.name}</b>
                  {pl.slug === plan.slug ? <span className="tl-pill tl-pill-indigo">Current</span> : pl.popular ? <span className="tl-pill tl-pill-ok">Popular</span> : null}
                  <span style={{ fontSize: 14, color: "var(--ink-2)" }}>
                    {pl.price == null ? "Custom price" : pl.price === 0 ? "Free" : `$${(pl.price / 100).toLocaleString("en-US")} / month`}
                  </span>
                </span>
                <span style={{ fontSize: 13, color: "var(--muted)" }}>{pl.features.slice(0, 4).join(" · ")}</span>
              </span>
              {pl.slug !== plan.slug && pl.slug !== "trial" ? (
                pl.price == null ? (
                  <a href="/demo" className="tl-btn tl-btn-secondary tl-btn-sm">
                    Book a demo
                  </a>
                ) : (
                  <a href={`mailto:sales@talentlens.app?subject=${encodeURIComponent(`Switch to ${pl.name}`)}`} className="tl-btn tl-btn-secondary tl-btn-sm">
                    Request
                  </a>
                )
              ) : null}
            </div>
          ))}
        </div>
      </Modal>
    </>
  );
}
