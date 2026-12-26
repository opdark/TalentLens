import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { ensureWelcomePoints, getBalance } from "@/lib/points";
import { getPointRate, getSettings } from "@/lib/settings";
import type { CreditView } from "@/components/candidate/BuyCredit";
import { listCvs } from "@/lib/candidate/cvs";
import { listApplications, listLedger, listPractice } from "@/lib/candidate/account";
import { AccountTabs } from "@/components/candidate/AccountTabs";
import { ACCOUNT_TABS, type AccountTab } from "@/lib/candidate/tabs";
import { ApplicationsTab } from "@/components/candidate/ApplicationsTab";
import { PracticeTab } from "@/components/candidate/PracticeTab";
import { CvsTab } from "@/components/candidate/CvsTab";
import { PointsTab } from "@/components/candidate/PointsTab";
import { ProfileTab } from "@/components/candidate/ProfileTab";
import { ChatApps } from "@/components/dash/ChatApps";
import s from "@/components/candidate/candidate.module.css";

export const metadata = { title: "My account" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ tab?: string; paid?: string }> }) {
  const sp = await searchParams;
  const profile = await requireRole("candidate", "/account");
  await ensureWelcomePoints(profile);
  const tab: AccountTab = (ACCOUNT_TABS.map((t) => t[0]) as string[]).includes(sp.tab ?? "") ? (sp.tab as AccountTab) : "applications";
  const settings = await getSettings();

  /** Balance, packs and the custom-amount rate for the Buy credit modal (Profile and Points tabs). */
  const credit = async (): Promise<CreditView> => {
    const [bal, packs, practice, cv] = await Promise.all([
      getBalance(profile.id),
      db().from("point_packs").select("id, name, points, price_cents, currency, best_value").eq("live", true).order("sort"),
      getPointRate("practice_interview"),
      getPointRate("cv_review"),
    ]);
    return { ...bal, packs: packs.data ?? [], pointsPerUsd: Number(settings.points_per_usd), cost: { practice, cv } };
  };

  let body: React.ReactNode = null;
  if (tab === "applications") {
    body = <ApplicationsTab apps={await listApplications(profile.id)} />;
  } else if (tab === "practice") {
    body = <PracticeTab rows={await listPractice(profile.id)} />;
  } else if (tab === "cvs") {
    body = <CvsTab cvs={await listCvs(profile.id)} />;
  } else if (tab === "apps") {
    body = <ChatApps about="Ask Claude, ChatGPT or another chat app about your applications, practice interviews and feedback." />;
  } else if (tab === "profile") {
    body = (
      <ProfileTab
        credit={await credit()}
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
    const [cr, rates, ledger] = await Promise.all([credit(), db().from("point_rates").select("action, points").order("points"), listLedger(profile.id)]);
    body = (
      <PointsTab
        v={{
          credit: cr,
          emailVerified: !!profile.email_verified_at,
          phoneVerified: !!profile.phone_verified_at,
          phone: profile.phone ?? "",
          freePoints: settings.candidate_free_points,
          rates: rates.data ?? [],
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
