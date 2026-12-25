import { SiteChrome } from "@/components/site/SiteChrome";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <SiteChrome footer={false} soft>{children}</SiteChrome>;
}
