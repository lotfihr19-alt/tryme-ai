import { Badge } from "@tryme/ui";

/** Shown wherever a feature needs an external service that isn't configured yet. */
export function SetupNotice({ service, children }: { service: string; children: React.ReactNode }) {
  return (
    <div role="status" className="rounded-[var(--radius)] border border-dashed border-signal/60 bg-blush/60 p-4 text-sm">
      <Badge tone="signal" className="mb-2">{service} not connected</Badge>
      <div className="text-foreground/90">{children}</div>
    </div>
  );
}
