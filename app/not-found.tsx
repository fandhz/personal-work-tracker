import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-2 p-6 text-center">
      <p className="text-5xl font-semibold text-muted-foreground">404</p>
      <h1 className="text-lg font-semibold">Not found</h1>
      <p className="text-sm text-muted-foreground">This page or item does not exist, or it was deleted.</p>
      <Link href="/" className="mt-2 text-sm text-primary hover:underline">
        Back to dashboard
      </Link>
    </div>
  );
}
