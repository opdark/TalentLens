"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import s from "./site.module.css";

const EMPLOYER_PAGES = ["/for-employers", "/pricing", "/demo"];

/**
 * Closing band above the footer. It never repeats an action the page already offers:
 * no "Check my CV" on the CV pages or a job page (which has its own), no "For employers" on employer pages.
 */
export function FooterCta() {
  const path = usePathname();
  if (EMPLOYER_PAGES.some((p) => path === p || path.startsWith(`${p}/`))) return null;
  const hasCvCheck = path.startsWith("/cv-check") || path.startsWith("/jobs/");
  const onPractice = path.startsWith("/practice");
  const primary = hasCvCheck ? { href: "/practice", label: "Practise an interview" } : { href: "/cv-check", label: "Check my CV" };
  const text = hasCvCheck
    ? "Rehearse with an Assistant that asks follow-ups the way people do, then get clear feedback."
    : onPractice
      ? "Check your CV against a real job before you rehearse."
      : "Check your CV against a real job, then rehearse with an Assistant that asks follow-ups the way people do.";

  return (
    <section className={s.band}>
      <div className={s.bandIn}>
        <div className={s.bandText}>
          <h2>Practise the interview before the interview.</h2>
          <p>{text}</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link className="tl-btn tl-btn-secondary tl-btn-lg" href={primary.href}>
            {primary.label}
          </Link>
          <Link className={`tl-btn tl-btn-lg ${s.ghostOnBand}`} href="/for-employers">
            For employers
          </Link>
        </div>
      </div>
    </section>
  );
}
