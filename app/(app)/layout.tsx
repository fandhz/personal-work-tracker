import { AppShell } from "@/components/layout/app-shell";
import { requirePageUser } from "@/lib/session";
import { getReminders, listCategories, listProjectOptions, listTags } from "@/lib/queries";
import { todayISO } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  const [projects, categories, tags, reminders] = await Promise.all([
    listProjectOptions(user.id),
    listCategories(user.id),
    listTags(user.id),
    getReminders(user),
  ]);
  return (
    <AppShell data={{ user, today: todayISO(user.timezone), projects, categories, tags }} reminders={reminders}>
      {children}
    </AppShell>
  );
}
