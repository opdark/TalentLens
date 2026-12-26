"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Combobox, DOMAINS, Select, Spinner } from "@/components/ui";
import s from "./board.module.css";

export function useParamNav() {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const go = (patch: Record<string, string | null>) => {
    const sp = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v == null || v === "") sp.delete(k);
      else sp.set(k, v);
    }
    sp.delete("page");
    sp.delete("wpage");
    const qs = sp.toString();
    start(() => router.push(qs ? `${path}?${qs}` : path, { scroll: false }));
  };
  return { params, go, pending };
}

/** Hero search: filters as you type (300 ms pause, URL replaced so Back skips the letters). Enter applies at once and scrolls to the results. */
export function HeroSearch() {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [loc, setLoc] = useState(params.get("loc") ?? "");
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const apply = (nq: string, nloc: string) => {
    const vq = nq.trim();
    const vl = nloc.trim();
    if (vq === (params.get("q") ?? "") && vl === (params.get("loc") ?? "")) return;
    const sp = new URLSearchParams(params.toString());
    for (const [k, v] of [
      ["q", vq],
      ["loc", vl],
    ] as const) {
      if (v) sp.set(k, v);
      else sp.delete(k);
    }
    sp.delete("page");
    sp.delete("wpage");
    const qs = sp.toString();
    start(() => router.replace(qs ? `${path}?${qs}` : path, { scroll: false }));
  };
  const later = (nq: string, nloc: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => apply(nq, nloc), 300);
  };
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return (
    <form
      className={s.search}
      role="search"
      onSubmit={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        // Two fields and no button: the browser won't submit on Enter, so handle it here.
        if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
        e.preventDefault();
        if (timer.current) clearTimeout(timer.current);
        apply(q, loc);
        document.getElementById("jobs")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }}
    >
      <label className={s.field}>
        {pending ? (
          <Spinner />
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
        )}
        <span className="tl-sr-only">Role or skill</span>
        <input
          type="search"
          name="q"
          placeholder="Role, skill or company"
          autoComplete="off"
          value={q}
          aria-busy={pending}
          onChange={(e) => {
            setQ(e.target.value);
            later(e.target.value, loc);
          }}
        />
      </label>
      <label className={`${s.field} ${s.fieldLoc}`}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" />
          <circle cx="12" cy="10" r="2.5" />
        </svg>
        <span className="tl-sr-only">Location</span>
        <input
          name="loc"
          placeholder="City or remote"
          autoComplete="off"
          value={loc}
          onChange={(e) => {
            setLoc(e.target.value);
            later(q, e.target.value);
          }}
        />
      </label>
    </form>
  );
}

export function BoardFilters({ counts, toggles = true }: { counts: Record<string, number>; toggles?: boolean }) {
  const { params, go } = useParamNav();
  const initial = (params.get("sector") ?? "").split(",").filter((x) => DOMAINS.includes(x));
  const [sectors, setSectors] = useState<string[]>(initial);
  const comboWrap = useRef<HTMLDivElement>(null);
  const remote = params.get("remote") === "1";
  const practice = params.get("practice") === "1";

  const setSec = (v: string[]) => {
    setSectors(v);
    go({ sector: v.length ? v.join(",") : null });
  };
  const options = DOMAINS.map((d) => ({ value: d, label: d, count: counts[d] ?? 0 }));

  return (
    <>
      <div className={s.filters}>
        <div ref={comboWrap}>
          <Combobox label="Sector" placeholder="Search sectors" options={options} value={sectors} onChange={setSec} multiple />
        </div>
        {toggles ? (
          <>
            <label className={s.switch}>
              <input type="checkbox" role="switch" checked={remote} onChange={() => go({ remote: remote ? null : "1" })} />
              Remote
            </label>
            <label className={s.switch}>
              <input type="checkbox" role="switch" checked={practice} onChange={() => go({ practice: practice ? null : "1" })} />
              <span>
                Practice<span className={s.more}> available</span>
              </span>
            </label>
          </>
        ) : null}
      </div>
      {sectors.length ? (
        <div className={s.chips}>
          {sectors.slice(0, 3).map((c) => (
            <span key={c} className="tl-filter-chip">
              {c}
              <button type="button" aria-label={`Remove ${c}`} onClick={() => setSec(sectors.filter((x) => x !== c))}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </span>
          ))}
          {sectors.length > 3 ? (
            <button type="button" className={`tl-filter-chip ${s.chipMore}`} onClick={() => comboWrap.current?.querySelector<HTMLButtonElement>(".tl-combo-btn")?.click()}>
              +{sectors.length - 3} more
            </button>
          ) : null}
          <button type="button" className={s.clearAll} onClick={() => setSec([])}>
            Clear all
          </button>
        </div>
      ) : null}
    </>
  );
}

export function LevelSelect({ levels }: { levels: string[] }) {
  const { params, go } = useParamNav();
  return (
    <div className={s.level}>
      Seniority
      <Select
        label="Seniority"
        value={params.get("level") ?? ""}
        onChange={(v) => go({ level: v || null })}
        options={[{ value: "", label: "Any level" }, ...levels.map((l) => ({ value: l, label: l }))]}
      />
    </div>
  );
}
