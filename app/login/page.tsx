import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await getCurrentUser();
  const { next } = await searchParams;
  // Same-origin paths only: reject "//host", "/\\host" and control characters (open-redirect guard).
  const safeNext = next && /^\/(?![\/\\])[^\\\s]*$/.test(next) ? next : "/";
  if (user) redirect(safeNext);
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden>
              <rect x="3" y="5" width="11" height="3" rx="1.5" />
              <rect x="7" y="10.5" width="14" height="3" rx="1.5" opacity=".7" />
              <rect x="5" y="16" width="8" height="3" rx="1.5" />
            </svg>
          </div>
          <div>
            <h1 className="text-lg font-semibold">Personal Work Timeline 2027</h1>
            <p className="text-sm text-muted-foreground">Sign in to your workspace</p>
          </div>
        </div>
        <LoginForm next={safeNext} />
      </div>
    </div>
  );
}
