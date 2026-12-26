"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <div className="min-h-[50vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-card border border-border rounded-xl p-6 text-center space-y-4 shadow-sm">
        <h2 className="text-lg font-semibold text-foreground">Unable to load dashboard view</h2>
        <p className="text-sm text-muted-foreground">
          An unexpected error occurred and has been reported. Try reloading this section.
        </p>
        <Button type="button" onClick={() => reset()} size="sm">
          Try Again
        </Button>
      </div>
    </div>
  );
}
