import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { ensureMonthlyFree, getBalance } from "@/lib/points";
import { getSettings } from "@/lib/settings";
import { listCvs } from "@/lib/candidate/cvs";
import { listApplications, listLedger, listPractice, nextReset } from "@/lib/candidate/account";
import { shortDate } from "@/lib/candidate/format";
import { AccountTabs } from "@/components/candidate/AccountTabs";
import { ACCOUNT_TABS, type AccountTab } from "@/lib/candidate/tabs";
import { ApplicationsTab } from "@/components/candidate/ApplicationsTab";
import { PracticeTab } from "@/components/candidate/PracticeTab";
import { CvsTab } from "@/components/candidate/CvsTab";
import { PointsTab } from "@/components/candidate/PointsTab";
import { ProfileTab } from "@/components/candidate/ProfileTab";
import s from "@/components/candidate/candidate.module.css";

export const metadata = { title: "My account" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ tab?: string; paid?: string }> }) {
  const sp = await searchParams;
  const profile = await requireRole("candidate", "/account");
  await ensureMonthlyFree(profile);
  const tab: AccountTab = (ACCOUNT_TABS.map((t) => t[0]) as string[]).includes(sp.tab ?? "") ? (sp.tab as AccountTab) : "applications";
  const settings = await getSettings();

  let body: React.ReactNode = null;
  if (tab === "applications") {
    body = <ApplicationsTab apps={await listApplications(profile.id)} />;
  } else if (tab === "practice") {
    body = <PracticeTab rows={await listPractice(profile.id)} />;
  } else if (tab === "cvs") {
    body = <CvsTab cvs={await listCvs(profile.id)} />;
  } else if (tab === "profile") {
    body = (
      <ProfileTab
        freePoints={settings.candidate_free_points}
        p={{
          full_name: profile.full_name ?? "",
          email: profile.email,
          headline: profile.headline ?? "",
          location: profile.location ?? "",
          phone: profile.phone ?? "",
          phoneVerified: !!profile.phone_verified_at,
        }}
      />
    );
  } else {
    const [bal, rates, packs, ledger] = await Promise.all([
      getBalance(profile.id),
      db().from("point_rates").select("action, points").order("points"),
      db().from("point_packs").select("id, name, points, price_cents, currency, best_value").eq("live", true).order("sort"),
      listLedger(profile.id),
    ]);
    body = (
      <PointsTab
        v={{
          ...bal,
          resetsOn: shortDate(nextReset()),
          emailVerified: !!profile.email_verified_at,
          phoneVerified: !!profile.phone_verified_at,
          phone: profile.phone ?? "",
          freePoints: settings.candidate_free_points,
          rates: rates.data ?? [],
          packs: packs.data ?? [],
          ledger,
          paid: sp.paid ?? null,
        }}
      />
    );
  }

  return (
    <main className={s.main}>
      <h1 className="tl-h1">My account</h1>
      <AccountTabs tab={tab} />
      {body}
    </main>
  );
}
