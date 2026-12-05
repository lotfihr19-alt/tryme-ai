import * as React from "react";
import { cn } from "./cn";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-[var(--radius)] border border-border bg-card text-card-foreground", className)} {...props} />;
}

const tones = {
  neutral: "bg-muted text-foreground",
  signal: "bg-blush text-foreground border border-signal/40",
  success: "bg-success/12 text-success",
  warning: "bg-warning/12 text-warning",
  danger: "bg-danger/12 text-danger",
} as const;

export function Badge({ tone = "neutral", className, ...props }: React.HTMLAttributes<HTMLSpanElement> & { tone?: keyof typeof tones }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", tones[tone], className)} {...props} />;
}

/** The brand mark: an arched mirror with the wordmark. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-display text-[22px] font-semibold leading-none tracking-tight", className)}>
      <svg viewBox="0 0 20 26" className="h-6 w-auto" aria-hidden="true">
        <path d="M2 24V10a8 8 0 0 1 16 0v14Z" fill="none" stroke="currentColor" strokeWidth="2.4" />
        <path d="M6 24V11a4 4 0 0 1 8 0v13" fill="var(--signal)" />
      </svg>
      <span>TRYON<span className="text-signal"> AI</span></span>
    </span>
  );
}

export function EmptyState({ title, body, action, className }: { title: string; body?: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center rounded-[var(--radius)] border border-dashed border-input px-6 py-14 text-center", className)}>
      <svg viewBox="0 0 40 52" className="mb-4 h-12 text-muted-foreground" aria-hidden="true">
        <path d="M4 48V20a16 16 0 0 1 32 0v28Z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="4 4" />
      </svg>
      <p className="font-display text-2xl font-semibold">{title}</p>
      {body ? <p className="mt-2 max-w-md text-muted-foreground">{body}</p> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
