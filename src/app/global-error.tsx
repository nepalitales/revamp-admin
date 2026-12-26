"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({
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
    <html lang="en" className="dark">
      <body className="min-h-screen bg-neutral-950 text-neutral-100 flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full bg-neutral-900 border border-neutral-800 rounded-xl p-6 text-center space-y-4 shadow-lg">
          <h2 className="text-lg font-semibold text-neutral-100">Admin Panel Error</h2>
          <p className="text-sm text-neutral-400">
            An unexpected error occurred. The incident has been logged to Sentry.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="bg-primary text-primary-foreground hover:opacity-90 font-medium px-4 py-2 rounded-md text-sm transition-opacity cursor-pointer"
          >
            Reload View
          </button>
        </div>
      </body>
    </html>
  );
}
