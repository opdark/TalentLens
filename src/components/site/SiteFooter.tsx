import Link from "next/link";
import { LogoMark } from "@/components/ui";
import { FooterCta } from "./FooterCta";
import s from "./site.module.css";

export function SiteFooter({ cta = true }: { cta?: boolean }) {
  return (
    <footer>
      {cta ? <FooterCta /> : null}
      <section className={s.foot}>
        <div className={s.footIn}>
          <div className={s.footAbout}>
            <Link href="/" className={s.brand}>
              <LogoMark />
              TalentLens
            </Link>
            <p>An Assistant that helps candidates prepare and helps employers hire fairly. People make the decisions.</p>
          </div>
          <nav aria-label="Footer" className={s.footNav}>
            <div className={s.footCol}>
              <h3>Candidates</h3>
              <Link href="/">Browse jobs</Link>
              <Link href="/cv-check">Check your CV</Link>
              <Link href="/practice">Practice interviews</Link>
              <Link href="/account">My account</Link>
            </div>
            <div className={s.footCol}>
              <h3>Employers</h3>
              <Link href="/employer/sign-up">Post a job</Link>
              <Link href="/for-employers">Assistant screening</Link>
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
          <a href="https://opdark.com" target="_blank" rel="noopener noreferrer" className={s.powered} aria-label="Powered by Opdark">
            <span aria-hidden="true">Powered by</span>
            {/* eslint-disable-next-line @next/next/no-img-element -- static brand mark, two theme variants */}
            <img src="/brand/opdark-logo.svg" alt="" width={110} height={13} className={s.poweredLight} />
            {/* eslint-disable-next-line @next/next/no-img-element -- static brand mark, two theme variants */}
            <img src="/brand/opdark-logo-white.svg" alt="" width={110} height={13} className={s.poweredDark} />
          </a>
        </div>
      </section>
    </footer>
  );
}
