import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { prisma } from "./prisma";
import { SESSION_COOKIE, verifySession } from "./auth";

export const getCurrentUser = cache(async () => {
  const store = await cookies();
  const session = await verifySession(store.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.sub },
    select: {
      sessionVersion: true,
      id: true,
      email: true,
      name: true,
      timezone: true,
      timelineYear: true,
      weekStartsOn: true,
      weeklyCapacityHours: true,
      maxActiveTasks: true,
    },
  });
  // Revoked (password changed / reset) or unknown user.
  if (!user || user.sessionVersion !== session.sv) return null;
  return user;
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/** For server components / pages: redirects to /login when not authenticated. */
export async function requirePageUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
