import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { Pwa } from "@/components/site/Pwa";
import s from "@/components/site/site.module.css";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={s.shell} style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "var(--surface)" }}>
      <SiteHeader />
      <div id="main" style={{ flex: 1, minWidth: 0 }}>
        {children}
      </div>
      <SiteFooter />
      <Pwa />
    </div>
  );
}
