"use client";
import { Button } from "@tryme/ui";

export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg py-20 text-center">
      <h1 className="text-4xl">Something went wrong</h1>
      <p className="mt-3 text-muted-foreground">We couldn't load this page. {error.digest ? `Reference: ${error.digest}` : ""}</p>
      <Button className="mt-6" onClick={reset}>Try again</Button>
    </div>
  );
}
