import { SiteChrome } from "@/components/site/SiteChrome";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <SiteChrome soft cta={false}>{children}</SiteChrome>;
}
