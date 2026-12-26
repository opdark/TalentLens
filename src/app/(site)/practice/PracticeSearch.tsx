"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Spinner } from "@/components/ui";
import s from "./practice.module.css";

/** Filters the roles list as you type (300 ms pause). Replaces the URL so Back doesn't step through every letter. */
export function PracticeSearch() {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const apply = (value: string) => {
    const v = value.trim();
    if (v === (params.get("q") ?? "")) return;
    const sp = new URLSearchParams(params.toString());
    if (v) sp.set("q", v);
    else sp.delete("q");
    sp.delete("page");
    const qs = sp.toString();
    start(() => router.replace(qs ? `${path}?${qs}` : path, { scroll: false }));
  };

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return (
    <form
      role="search"
      className={s.search}
      onSubmit={(e) => {
        e.preventDefault();
        if (timer.current) clearTimeout(timer.current);
        apply(q);
      }}
    >
      {pending ? (
        <Spinner />
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
      )}
      <label className="tl-sr-only" htmlFor="practice-q">
        Search roles
      </label>
      <input
        id="practice-q"
        type="search"
        placeholder="Search roles"
        autoComplete="off"
        value={q}
        aria-busy={pending}
        onChange={(e) => {
          const v = e.target.value;
          setQ(v);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => apply(v), 300);
        }}
      />
    </form>
  );
}
