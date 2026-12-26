"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Drawer, Field, Modal, Pager, Select, useConfirm, usePager, useToast } from "@/components/ui";
import { deletePack, savePack, savePlan, savePracticeSettings, setPointRate, setPointsPerUsd } from "@/app/admin/pricing/actions";
import { Icon, Pill } from "./bits";
import { RATE_LABEL, type PointAction } from "@/lib/rates";

type Limits = { jobs?: number | null; interviews?: number | null; cv_screens?: number | null; seats?: number | null };
export type PlanRow = {
  id: string;
  slug: string;
  name: string;
  currency: string;
  price_monthly_cents: number | null;
  price_annual_cents: number | null;
  limits: Limits;
  features: string[];
  is_public: boolean;
  is_popular: boolean;
  status: string;
};
export type PackRow = { id: string; name: string; points: number; price_cents: number; currency: string; best_value: boolean; live: boolean };
type Practice = {
  candidate_free_points: number;
  attempts_per_job: number;
  practice_cooldown_hours: number;
  require_verification: boolean;
  sponsored_practice_uses_employer_plan: boolean;
};
type Rates = Record<PointAction, number>;

const CURRENCIES = ["USD", "GHS", "NGN", "KES", "ZAR", "EUR", "GBP"] as const;
type Cur = (typeof CURRENCIES)[number];
const SYM: Record<string, string> = { USD: "$", GHS: "GH₵", NGN: "₦", KES: "KSh ", ZAR: "R", EUR: "€", GBP: "£" };
const price = (cents: number | null, cur: string) =>
  cents == null ? "Custom" : cents === 0 ? "Free" : `${SYM[cur] ?? cur + " "}${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const lim = (n: number | null | undefined) => (n == null ? "Unlimited" : n.toLocaleString("en-US"));
const pts = (n: number) => `${n.toLocaleString("en-US")} pts`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const numOrNull = (s: string) => (s.trim() === "" ? null : Number(s));

export function PricingView({
  plans,
  packs,
  rates,
  pointsPerUsd,
  practice,
  initialTab,
}: {
  plans: PlanRow[];
  packs: PackRow[];
  rates: Rates;
  pointsPerUsd: number;
  practice: Practice;
  initialTab: "plans" | "candidates";
}) {
  const [tab, setTab] = useState(initialTab);
  const [plan, setPlan] = useState<PlanRow | "new" | null>(null);
  const [pack, setPack] = useState<PackRow | "new" | null>(null);
  const [rate, setRate] = useState<keyof Rates | null>(null);
  const [perUsd, setPerUsd] = useState(false);
  const pg = usePager(plans);
  const pk = usePager(packs);

  return (
    <>
      <div className="ad-head">
        <h1 className="tl-h1">Pricing</h1>
        {tab === "plans" ? (
          <button type="button" className="tl-btn tl-btn-primary" onClick={() => setPlan("new")}>
            <Icon.plus />
            New plan
          </button>
        ) : (
          <button type="button" className="tl-btn tl-btn-primary" onClick={() => setPack("new")}>
            <Icon.plus />
            New pack
          </button>
        )}
      </div>

      <div role="tablist" aria-label="Pricing" className="tl-tabs">
        <button type="button" role="tab" className="tl-tab" aria-selected={tab === "plans"} onClick={() => setTab("plans")}>
          Plans
        </button>
        <button type="button" role="tab" className="tl-tab" aria-selected={tab === "candidates"} onClick={() => setTab("candidates")}>
          Candidates
        </button>
      </div>

      {tab === "plans" ? (
        <div className="tl-table-wrap">
          <div className="tl-table-scroll">
            <table className="tl-table" style={{ minWidth: 900 }}>
              <thead>
                <tr>
                  <th>Plan</th>
                  <th className="tl-col-sm">Monthly</th>
                  <th className="tl-col-md">Annual / mo</th>
                  <th className="tl-col-md">Active jobs</th>
                  <th className="tl-col-md">AI interviews / mo</th>
                  <th className="tl-col-md">CV screens / mo</th>
                  <th className="tl-col-md">Seats</th>
                  <th>Status</th>
                  <th>
                    <span className="tl-sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map((p) => (
                  <tr key={p.id} className="ad-row-btn" onClick={() => setPlan(p)}>
                    <td>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 8, whiteSpace: "nowrap" }}>
                        <span className="ad-name">{p.name}</span>
                        {p.is_popular ? <Pill tone="indigo">Most popular</Pill> : null}
                      </span>
                    </td>
                    <td className="ad-num tl-col-sm">{price(p.price_monthly_cents, p.currency)}</td>
                    <td className="ad-num tl-col-md">{price(p.price_annual_cents, p.currency)}</td>
                    <td className="ad-num tl-col-md">{lim(p.limits.jobs)}</td>
                    <td className="ad-num tl-col-md">{lim(p.limits.interviews)}</td>
                    <td className="ad-num tl-col-md">{lim(p.limits.cv_screens)}</td>
                    <td className="ad-num tl-col-md">{lim(p.limits.seats)}</td>
                    <td>{p.status === "live" ? <Pill tone="ok">{p.is_public ? "Live" : "Live, hidden"}</Pill> : <Pill tone="grey">Draft</Pill>}</td>
                    <td style={{ textAlign: "right" }}>
                      <button
                        type="button"
                        className="tl-btn tl-btn-secondary tl-btn-sm"
                        aria-label={`Edit ${p.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setPlan(p);
                        }}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager {...pg} />
        </div>
      ) : (
        <>
          <PracticeCard practice={practice} rates={rates} />
          <section className="ap-sec" style={{ maxWidth: 720 }} aria-labelledby="rt-title">
            <h2 id="rt-title" className="tl-h2">
              Deduction rates
            </h2>
            <div className="tl-table-wrap">
              <table className="tl-table">
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Points</th>
                    <th>
                      <span className="tl-sr-only">Action</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      ["cv_review", RATE_LABEL.cv_review],
                      ["practice_interview", RATE_LABEL.practice_interview],
                      ["practice_interview_external", RATE_LABEL.practice_interview_external],
                    ] as const
                  ).map(([k, label]) => (
                    <tr key={k} className="ad-row-btn" onClick={() => setRate(k)}>
                      <td>
                        <span className="ad-name">{label}</span>
                      </td>
                      <td className="ad-num">{pts(rates[k])}</td>
                      <td style={{ textAlign: "right" }}>
                        <button
                          type="button"
                          className="tl-btn tl-btn-secondary tl-btn-sm"
                          aria-label={`Edit ${label}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setRate(k);
                          }}
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="ap-sec" style={{ maxWidth: 720 }} aria-labelledby="cu-title">
            <h2 id="cu-title" className="tl-h2">
              Custom amounts
            </h2>
            <div className="tl-table-wrap">
              <table className="tl-table">
                <thead>
                  <tr>
                    <th>Rate</th>
                    <th>Points</th>
                    <th>
                      <span className="tl-sr-only">Action</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="ad-row-btn" onClick={() => setPerUsd(true)}>
                    <td>
                      <span className="ad-name">Per $1</span>
                    </td>
                    <td className="ad-num" data-testid="points-per-usd">
                      {pts(pointsPerUsd)}
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <button
                        type="button"
                        className="tl-btn tl-btn-secondary tl-btn-sm"
                        aria-label="Edit points per $1"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPerUsd(true);
                        }}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
          <section className="ap-sec" aria-labelledby="pk-title">
            <h2 id="pk-title" className="tl-h2">
              Top-up packs
            </h2>
            <div className="tl-table-wrap">
              <div className="tl-table-scroll">
                <table className="tl-table" style={{ minWidth: 640 }}>
                  <thead>
                    <tr>
                      <th>Pack</th>
                      <th className="tl-col-sm">Points</th>
                      <th className="tl-col-sm">Price</th>
                      <th>Status</th>
                      <th>
                        <span className="tl-sr-only">Action</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pk.rows.map((k) => (
                      <tr key={k.id} className="ad-row-btn" onClick={() => setPack(k)}>
                        <td>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, whiteSpace: "nowrap" }}>
                            <span className="ad-name">{k.name}</span>
                            {k.best_value ? <Pill tone="indigo">Best value</Pill> : null}
                          </span>
                        </td>
                        <td className="ad-num tl-col-sm">{pts(k.points)}</td>
                        <td className="ad-num tl-col-sm">{price(k.price_cents, k.currency)}</td>
                        <td>{k.live ? <Pill tone="ok">Live</Pill> : <Pill tone="grey">Draft</Pill>}</td>
                        <td style={{ textAlign: "right" }}>
                          <button
                            type="button"
                            className="tl-btn tl-btn-secondary tl-btn-sm"
                            aria-label={`Edit ${k.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setPack(k);
                            }}
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {packs.length === 0 ? <div className="tl-empty">No packs yet.</div> : null}
              <Pager {...pk} />
            </div>
          </section>
        </>
      )}

      {plan ? <PlanDrawer key={plan === "new" ? "new" : plan.id} plan={plan === "new" ? null : plan} onClose={() => setPlan(null)} /> : null}
      {pack ? <PackDrawer key={pack === "new" ? "new" : pack.id} pack={pack === "new" ? null : pack} onClose={() => setPack(null)} /> : null}
      {rate ? <RateModal action={rate} points={rates[rate]} onClose={() => setRate(null)} /> : null}
      {perUsd ? <PerUsdModal points={pointsPerUsd} onClose={() => setPerUsd(false)} /> : null}
    </>
  );
}

function useSaver() {
  const router = useRouter();
  const toast = useToast();
  const ask = useConfirm();
  const [busy, start] = useTransition();
  const [err, setErr] = useState("");
  const run = (fn: () => Promise<{ ok: true; message?: string } | { ok: false; error: string }>, done?: () => void) =>
    start(async () => {
      setErr("");
      const r = await fn();
      if (!r.ok) return setErr(r.error);
      toast(r.message ?? "Saved");
      done?.();
      router.refresh();
    });
  return { ask, busy, err, setErr, run };
}

function PracticeCard({ practice, rates }: { practice: Practice; rates: Rates }) {
  const { ask, busy, err, run } = useSaver();
  const [points, setPoints] = useState(String(practice.candidate_free_points));
  const [attempts, setAttempts] = useState(String(practice.attempts_per_job));
  const [cooldown, setCooldown] = useState(String(practice.practice_cooldown_hours));
  const [verified, setVerified] = useState(practice.require_verification);
  const [sponsored, setSponsored] = useState(practice.sponsored_practice_uses_employer_plan);

  const fp = Number(points) || 0;
  const iv = rates.practice_interview > 0 ? Math.floor(fp / rates.practice_interview) : 0;
  const cv = rates.cv_review > 0 ? Math.floor((fp - iv * rates.practice_interview) / rates.cv_review) : 0;
  const equiv = [iv ? plural(iv, "interview", "interviews") : "", cv ? plural(cv, "CV review", "CV reviews") : ""].filter(Boolean).join(" + ");

  const save = async () => {
    if (!(await ask({ title: "Update free plan?", body: "New limits apply to every candidate.", confirmLabel: "Save" }))) return;
    run(() =>
      savePracticeSettings({
        candidate_free_points: Math.round(Number(points)),
        attempts_per_job: Math.round(Number(attempts)),
        practice_cooldown_hours: Math.round(Number(cooldown)),
        require_verification: verified,
        sponsored_practice_uses_employer_plan: sponsored,
      }),
    );
  };

  return (
    <section className="tl-card ap-sec" style={{ maxWidth: 720 }} aria-labelledby="pr-title">
      <h2 id="pr-title" className="tl-h2">
        Free plan
      </h2>
      <div className="ap-grid3">
        <Field label="Welcome points" note={equiv ? `Once · = ${equiv}` : "Once"}>
          <input type="number" min={0} value={points} onChange={(e) => setPoints(e.target.value)} />
        </Field>
        <Field label="Attempts per job">
          <input type="number" min={0} value={attempts} onChange={(e) => setAttempts(e.target.value)} />
        </Field>
        <Field label="Cooldown (hours)">
          <input type="number" min={0} value={cooldown} onChange={(e) => setCooldown(e.target.value)} />
        </Field>
      </div>
      <label className="ad-sw" style={{ borderTop: "1px solid var(--line)", paddingTop: 8 }}>
        Sponsored practice uses the employer&apos;s plan
        <input type="checkbox" role="switch" checked={sponsored} onChange={(e) => setSponsored(e.target.checked)} />
      </label>
      <label className="ad-sw">
        Require verified email and phone for welcome points
        <input type="checkbox" role="switch" checked={verified} onChange={(e) => setVerified(e.target.checked)} />
      </label>
      {err ? <span className="tl-error">{err}</span> : null}
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button type="button" className="tl-btn tl-btn-primary" disabled={busy} aria-busy={busy} onClick={save}>
          Save
        </button>
      </div>
      {ask.element}
    </section>
  );
}

function RateModal({ action, points, onClose }: { action: keyof Rates; points: number; onClose: () => void }) {
  const { ask, busy, err, setErr, run } = useSaver();
  const [v, setV] = useState(String(points));
  const label = RATE_LABEL[action];
  const save = async () => {
    const n = Math.round(Number(v));
    if (v.trim() === "" || !Number.isFinite(n) || n < 0) return setErr("Enter 0 or more points.");
    if (!(await ask({ title: "Change point cost?", body: "Applies to new actions only.", confirmLabel: "Change" }))) return;
    run(() => setPointRate({ action, points: n }), onClose);
  };
  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={label}
        footer={
          <>
            <button type="button" className="tl-btn tl-btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="tl-btn tl-btn-primary" disabled={busy} aria-busy={busy} onClick={save}>
              Save
            </button>
          </>
        }
      >
        <Field label="Points" error={err || undefined}>
          <input type="number" min={0} value={v} onChange={(e) => (setV(e.target.value), setErr(""))} />
        </Field>
      </Modal>
      {ask.element}
    </>
  );
}

function PerUsdModal({ points, onClose }: { points: number; onClose: () => void }) {
  const { ask, busy, err, setErr, run } = useSaver();
  const [v, setV] = useState(String(points));
  const n = Number(v);
  const save = async () => {
    if (v.trim() === "" || !Number.isInteger(n) || n < 1) return setErr("Enter a whole number of 1 or more.");
    if (!(await ask({ title: "Change custom amount rate?", body: "Applies to new purchases only. Packs keep their points.", confirmLabel: "Change" }))) return;
    run(() => setPointsPerUsd(n), onClose);
  };
  return (
    <>
      <Modal
        open
        onClose={onClose}
        title="Points per $1"
        footer={
          <>
            <button type="button" className="tl-btn tl-btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="tl-btn tl-btn-primary" disabled={busy} aria-busy={busy} onClick={save}>
              Save
            </button>
          </>
        }
      >
        <Field label="Points" note={Number.isFinite(n) && n > 0 ? `$10 buys ${pts(Math.floor(n * 10))}` : undefined} error={err || undefined}>
          <input type="number" min={1} step={1} value={v} onChange={(e) => (setV(e.target.value), setErr(""))} data-testid="points-per-usd-input" />
        </Field>
      </Modal>
      {ask.element}
    </>
  );
}

function PlanDrawer({ plan, onClose }: { plan: PlanRow | null; onClose: () => void }) {
  const { ask, busy, err, run } = useSaver();
  const s = (n: number | null | undefined) => (n == null ? "" : String(n));
  const [name, setName] = useState(plan?.name ?? "");
  const [currency, setCurrency] = useState<Cur>((CURRENCIES as readonly string[]).includes(plan?.currency ?? "") ? (plan!.currency as Cur) : "USD");
  const [monthly, setMonthly] = useState(plan?.price_monthly_cents == null ? "" : String(plan.price_monthly_cents / 100));
  const [annual, setAnnual] = useState(plan?.price_annual_cents == null ? "" : String(plan.price_annual_cents / 100));
  const [limits, setLimits] = useState({
    jobs: s(plan?.limits.jobs),
    interviews: s(plan?.limits.interviews),
    cv_screens: s(plan?.limits.cv_screens),
    seats: s(plan?.limits.seats),
  });
  const [features, setFeatures] = useState<string[]>(plan?.features.length ? plan.features : [""]);
  const [isPublic, setPublic] = useState(plan?.is_public ?? true);
  const [popular, setPopular] = useState(plan?.is_popular ?? false);
  const [status, setStatus] = useState<"live" | "draft">(plan?.status === "draft" || !plan ? "draft" : "live");
  const title = plan ? `Edit ${plan.name}` : "New plan";

  const save = async () => {
    const n = name.trim() || "New";
    const ok = await ask(
      plan
        ? { title: `Update ${n} plan?`, body: "Existing clients keep their price until renewal.", confirmLabel: "Save" }
        : { title: `Create ${n} plan?`, body: status === "live" && isPublic ? "It goes live on the pricing page." : "It stays a draft.", confirmLabel: "Create" },
    );
    if (!ok) return;
    run(
      () =>
        savePlan({
          id: plan?.id ?? null,
          name,
          currency,
          monthly: numOrNull(monthly),
          annual: numOrNull(annual),
          limits: { jobs: numOrNull(limits.jobs), interviews: numOrNull(limits.interviews), cv_screens: numOrNull(limits.cv_screens), seats: numOrNull(limits.seats) },
          features: features.map((f) => f.trim()).filter(Boolean),
          is_public: isPublic,
          is_popular: popular,
          status,
        }),
      onClose,
    );
  };

  const L = (k: keyof typeof limits, label: string) => (
    <Field label={label}>
      <input type="number" min={0} value={limits[k]} placeholder="Unlimited" onChange={(e) => setLimits({ ...limits, [k]: e.target.value })} />
    </Field>
  );

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={title}
        subtitle={status === "live" ? <Pill tone="ok">Live</Pill> : <Pill tone="grey">Draft</Pill>}
        footer={
          <>
            <button type="button" className="tl-btn tl-btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="tl-btn tl-btn-primary" disabled={busy} aria-busy={busy} onClick={save}>
              Save
            </button>
          </>
        }
      >
        <Field label="Name">
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <section className="ap-sec">
          <h3 className="ad-sec">Price</h3>
          <div className="ap-grid3">
            <Field group label="Currency">
              <Select label="Currency" fullWidth value={currency} onChange={(v) => setCurrency(v as Cur)} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
            </Field>
            <Field label="Monthly">
              <input type="number" min={0} step="0.01" value={monthly} placeholder="Custom" onChange={(e) => setMonthly(e.target.value)} />
            </Field>
            <Field label="Annual / mo">
              <input type="number" min={0} step="0.01" value={annual} placeholder="Custom" onChange={(e) => setAnnual(e.target.value)} />
            </Field>
          </div>
        </section>
        <section className="ap-sec">
          <h3 className="ad-sec">Included</h3>
          <div className="ap-grid">
            {L("jobs", "Active jobs")}
            {L("interviews", "AI interviews / mo")}
            {L("cv_screens", "CV screens / mo")}
            {L("seats", "Seats")}
          </div>
          <div className="ap-readonly">
            <span>At limit</span>
            <span>Block and prompt upgrade</span>
          </div>
        </section>
        <section className="ap-sec">
          <h3 className="ad-sec">Features</h3>
          {features.map((f, i) => (
            <div key={i} className="ap-feat">
              <input type="text" value={f} aria-label={`Feature ${i + 1}`} onChange={(e) => setFeatures(features.map((x, j) => (j === i ? e.target.value : x)))} />
              <button type="button" className="tl-icon-btn" aria-label={`Remove feature ${i + 1}`} onClick={() => setFeatures(features.filter((_, j) => j !== i))}>
                <Icon.x />
              </button>
            </div>
          ))}
          <div>
            <button type="button" className="tl-btn tl-btn-ghost tl-btn-sm" onClick={() => setFeatures([...features, ""])}>
              <Icon.plus />
              Add feature
            </button>
          </div>
        </section>
        <section style={{ borderTop: "1px solid var(--line)", paddingTop: 8, display: "flex", flexDirection: "column", gap: 4 }}>
          <Field group label="Status">
            <Select
              label="Status"
              fullWidth
              value={status}
              onChange={(v) => setStatus(v as "live" | "draft")}
              options={[
                { value: "live", label: "Live" },
                { value: "draft", label: "Draft" },
              ]}
            />
          </Field>
          <label className="ad-sw">
            Show on pricing page
            <input type="checkbox" role="switch" checked={isPublic} onChange={(e) => setPublic(e.target.checked)} />
          </label>
          <label className="ad-sw">
            Most popular
            <input type="checkbox" role="switch" checked={popular} onChange={(e) => setPopular(e.target.checked)} />
          </label>
        </section>
        {err ? <span className="tl-error">{err}</span> : null}
      </Drawer>
      {ask.element}
    </>
  );
}

function PackDrawer({ pack, onClose }: { pack: PackRow | null; onClose: () => void }) {
  const { ask, busy, err, setErr, run } = useSaver();
  const [name, setName] = useState(pack?.name ?? "");
  const [points, setPoints] = useState(pack ? String(pack.points) : "100");
  const [currency, setCurrency] = useState<Cur>((CURRENCIES as readonly string[]).includes(pack?.currency ?? "") ? (pack!.currency as Cur) : "USD");
  const [priceV, setPrice] = useState(pack ? String(pack.price_cents / 100) : "");
  const [best, setBest] = useState(pack?.best_value ?? false);
  const [live, setLive] = useState(pack?.live ?? false);
  const n = name.trim() || "Pack";

  const save = async () => {
    if (!priceV.trim() || Number(priceV) <= 0) return setErr("Enter a price above 0.");
    const ok = await ask(
      pack
        ? { title: `Update ${n}?`, body: "Past purchases keep their credits.", confirmLabel: "Save" }
        : { title: `Create ${n}?`, body: live ? "Candidates can buy it now." : "It stays a draft.", confirmLabel: "Create" },
    );
    if (!ok) return;
    run(() => savePack({ id: pack?.id ?? null, name, points: Math.round(Number(points)), price: Number(priceV), currency, best_value: best, live }), onClose);
  };
  const remove = async () => {
    if (!pack || !(await ask({ title: `Delete ${pack.name}?`, body: "Candidates can no longer buy it.", confirmLabel: "Delete", danger: true }))) return;
    run(() => deletePack(pack.id), onClose);
  };

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={pack ? `Edit ${pack.name}` : "New pack"}
        subtitle={live ? <Pill tone="ok">Live</Pill> : <Pill tone="grey">Draft</Pill>}
        footer={
          <div style={{ display: "flex", gap: 8, width: "100%", flexWrap: "wrap" }}>
            {pack ? (
              <button type="button" className="tl-btn tl-btn-danger-outline" style={{ marginRight: "auto" }} onClick={remove}>
                Delete
              </button>
            ) : (
              <span style={{ marginRight: "auto" }} />
            )}
            <button type="button" className="tl-btn tl-btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="tl-btn tl-btn-primary" disabled={busy} aria-busy={busy} onClick={save}>
              Save
            </button>
          </div>
        }
      >
        <Field label="Name">
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Points">
          <input type="number" min={1} value={points} onChange={(e) => setPoints(e.target.value)} />
        </Field>
        <section className="ap-sec">
          <h3 className="ad-sec">Price</h3>
          <div className="ap-grid">
            <Field group label="Currency">
              <Select label="Currency" fullWidth value={currency} onChange={(v) => setCurrency(v as Cur)} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
            </Field>
            <Field label="Price">
              <input type="number" min={0} step="0.01" value={priceV} onChange={(e) => (setPrice(e.target.value), setErr(""))} />
            </Field>
          </div>
        </section>
        <section style={{ borderTop: "1px solid var(--line)", paddingTop: 8 }}>
          <label className="ad-sw">
            Best value
            <input type="checkbox" role="switch" checked={best} onChange={(e) => setBest(e.target.checked)} />
          </label>
          <label className="ad-sw">
            Live
            <input type="checkbox" role="switch" checked={live} onChange={(e) => setLive(e.target.checked)} />
          </label>
        </section>
        {err ? <span className="tl-error">{err}</span> : null}
      </Drawer>
      {ask.element}
    </>
  );
}
