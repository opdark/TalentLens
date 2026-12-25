import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { bookingLinkFor } from "@/lib/calendar";
import { dateTime } from "@/lib/candidate/format";

export const metadata = { title: "Book your interview" };

export default async function BookPage({ params }: { params: Promise<{ applicationId: string }> }) {
  const { applicationId } = await params;
  const profile = await requireRole("candidate", `/book/${applicationId}`);
  if (!/^[0-9a-f-]{36}$/i.test(applicationId)) notFound();
  const { data } = await db()
    .from("applications")
    .select("id, status, jobs(title, org_id, organizations(name)), bookings(status, starts_at, meeting_url, created_at)")
    .eq("id", applicationId)
    .eq("candidate_id", profile.id)
    .maybeSingle();
  if (!data) notFound();
  const app = data as unknown as {
    id: string;
    status: string;
    jobs: { title: string; org_id: string; organizations: { name: string } | null } | null;
    bookings: { status: string; starts_at: string | null; meeting_url: string | null; created_at: string }[];
  };
  const company = app.jobs?.organizations?.name ?? "The employer";
  const booked = [...(app.bookings ?? [])].filter((b) => b.status === "booked").sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const eligible = app.status === "shortlisted" || app.status === "invited";
  const done = app.status === "interviewed" || app.status === "hired";
  let link: string | null = null;
  if (eligible && !booked && app.jobs) {
    try {
      link = await bookingLinkFor({ orgId: app.jobs.org_id, applicationId: app.id, candidateEmail: profile.email, candidateName: profile.full_name ?? profile.email });
    } catch (e) {
      console.error("[book] bookingLinkFor failed", e);
    }
  }
  const safeLink = link && /^https:\/\//.test(link) ? link : link && process.env.NODE_ENV !== "production" && /^http:\/\//.test(link) ? link : null;

  return (
    <div style={{ maxWidth: 1180, margin: "0 auto", padding: "32px 24px 64px", display: "flex", flexDirection: "column", gap: 24 }}>
      <nav aria-label="Breadcrumb" style={{ fontSize: 14, color: "var(--muted)", display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Link href="/account" style={{ color: "var(--muted)", textDecoration: "none" }}>
          My account
        </Link>
        <span aria-hidden="true">/</span>
        <span style={{ color: "var(--ink)" }}>Book interview</span>
      </nav>
      <section style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", background: "var(--ok-tint)", borderRadius: 14, padding: "16px 20px" }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--ok-ink)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
        <h1 style={{ margin: 0, fontSize: 22, lineHeight: 1.2, letterSpacing: "-0.02em", fontWeight: 700, flex: "1 1 260px" }}>
          {booked ? "You're booked." : eligible ? "You're shortlisted. Pick a time." : done ? "Your interview is done." : "Booking opens when you're shortlisted."}
        </h1>
        <span style={{ fontSize: 13, color: "var(--muted)" }}>
          {app.jobs?.title} · {company}
        </span>
      </section>

      {booked ? (
        <section className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <h2 className="tl-h2">{booked.starts_at ? `${dateTime(booked.starts_at)} GMT` : "Time confirmed"}</h2>
          <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>The calendar invite is in your email.</p>
          {booked.meeting_url ? (
            <a className="tl-btn tl-btn-primary" href={booked.meeting_url} target="_blank" rel="noreferrer" style={{ alignSelf: "flex-start" }}>
              Open meeting link
            </a>
          ) : null}
        </section>
      ) : eligible && safeLink ? (
        <section aria-label="Choose a time" className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 14, padding: 0, overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "18px 22px 0" }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600, flex: 1 }}>Choose a time</h2>
            <a href={safeLink} target="_blank" rel="noreferrer" style={{ fontSize: 13, fontWeight: 600 }}>
              Open in a new tab
            </a>
          </div>
          <iframe src={safeLink} title={`Book a time with ${company}`} style={{ width: "100%", height: 720, border: 0, borderTop: "1px solid var(--line)", background: "var(--surface)" }} />
        </section>
      ) : (
        <section className="tl-card" style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 10, padding: "48px 24px" }}>
          <span style={{ width: 48, height: 48, borderRadius: "50%", background: "var(--accent-tint)", color: "var(--accent-ink)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 6h16v13H4zM4 10h16M8 3v4M16 3v4" />
            </svg>
          </span>
          <h2 className="tl-h2" style={{ fontSize: 18 }}>
            {eligible ? `${company} will send times by email.` : done ? `${company} will review it.` : "Nothing to book yet."}
          </h2>
          <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>{eligible ? "Keep an eye on your inbox. You don't need to do anything now." : done ? "People make the hiring decisions." : "We'll email you if you're shortlisted."}</p>
          <Link href="/account" className="tl-btn tl-btn-secondary" style={{ marginTop: 6 }}>
            Back to my applications
          </Link>
        </section>
      )}
    </div>
  );
}
