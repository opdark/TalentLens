import { requireAdmin } from "@/lib/auth";
import { ChatApps } from "@/components/dash/ChatApps";

export const metadata = { title: "Chat apps" };

export default async function AdminAppsPage() {
  await requireAdmin();
  return <ChatApps page about="Ask Claude, ChatGPT or another chat app about users, companies, interviews and AI spend, and let it review companies if you choose." />;
}
