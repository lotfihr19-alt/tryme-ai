import { Badge } from "@tryme/ui";

const TONES: Record<string, "success" | "neutral" | "warning" | "danger" | "signal"> = {
  active: "success", pending: "neutral", paused: "warning", disabled: "danger",
  succeeded: "success", processing: "signal", queued: "neutral", failed: "danger", canceled: "warning",
};

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={TONES[status] ?? "neutral"}>{status[0]!.toUpperCase() + status.slice(1).replace("_", " ")}</Badge>;
}
