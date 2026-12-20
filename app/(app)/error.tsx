"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="mx-auto mt-16 max-w-md rounded-xl border bg-card p-6 text-center">
      <TriangleAlert className="mx-auto mb-3 h-8 w-8 text-amber-500" />
      <h1 className="text-lg font-semibold">Something went wrong</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        The page could not be loaded. If the database is restarting, try again in a moment.
        {error.digest ? <span className="mt-1 block font-mono text-xs">Ref: {error.digest}</span> : null}
      </p>
      <div className="mt-4 flex justify-center gap-2">
        <Button onClick={reset}>Try again</Button>
        <Button variant="outline" onClick={() => (window.location.href = "/")}>
          Go to dashboard
        </Button>
      </div>
    </div>
  );
}
