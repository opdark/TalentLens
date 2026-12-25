import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { Pwa } from "./Pwa";
import s from "./site.module.css";

/** Header (+ optional footer) for candidate pages outside the (site) route group. */
export function SiteChrome({ children, footer = true, cta = true, soft }: { children: React.ReactNode; footer?: boolean; cta?: boolean; soft?: boolean }) {
  return (
    <div className={s.shell} style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: soft ? "var(--soft)" : "var(--surface)" }}>
      <SiteHeader />
      <div id="main" style={{ flex: 1, minWidth: 0 }}>
        {children}
      </div>
      {footer ? <SiteFooter cta={cta} /> : null}
      <Pwa />
    </div>
  );
}
