import Link from "next/link";
import { LogoMark } from "@/components/ui";
import s from "./site.module.css";

export function SiteFooter({ cta = true }: { cta?: boolean }) {
  return (
    <footer>
      {cta ? (
        <section className={s.band}>
          <div className={s.bandIn}>
            <div className={s.bandText}>
              <h2>Practise the interview before the interview.</h2>
              <p>Check your CV against a real job, then rehearse with an AI interviewer that asks follow-ups the way people do.</p>
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Link className="tl-btn tl-btn-secondary tl-btn-lg" href="/cv-check">
                Check my CV
              </Link>
              <Link className={`tl-btn tl-btn-lg ${s.ghostOnBand}`} href="/for-employers">
                For employers
              </Link>
            </div>
          </div>
        </section>
      ) : null}
      <section className={s.foot}>
        <div className={s.footIn}>
          <div className={s.footAbout}>
            <Link href="/" className={s.brand}>
              <LogoMark />
              TalentLens
            </Link>
            <p>AI that helps candidates prepare and helps employers hire fairly. People make the decisions.</p>
          </div>
          <nav aria-label="Footer" className={s.footNav}>
            <div className={s.footCol}>
              <h3>Candidates</h3>
              <Link href="/">Browse jobs</Link>
              <Link href="/cv-check">Check your CV</Link>
              <Link href="/?practice=1">Practice interviews</Link>
              <Link href="/account">My account</Link>
            </div>
            <div className={s.footCol}>
              <h3>Employers</h3>
              <Link href="/employer/sign-up">Post a job</Link>
              <Link href="/for-employers">AI screening</Link>
              <Link href="/pricing">Pricing</Link>
              <Link href="/demo">Book a demo</Link>
            </div>
            <div className={s.footCol}>
              <h3>Trust</h3>
              <Link href="/for-employers#commitments">People make the decision</Link>
              <Link href="/for-employers#commitments">Every score explained</Link>
              <Link href="/for-employers#commitments">Never records video</Link>
            </div>
          </nav>
        </div>
      </section>
      <section className={s.legal}>
        <div className={s.legalIn}>
          <span>© 2026 TalentLens</span>
        </div>
      </section>
    </footer>
  );
}
