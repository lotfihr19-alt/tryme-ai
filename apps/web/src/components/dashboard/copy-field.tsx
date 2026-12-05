"use client";
import { Button } from "@tryme/ui";
import { Check, Copy } from "lucide-react";
import { useState } from "react";

export function CopyField({ value, label, multiline = false }: { value: string; label?: string; multiline?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative">
      {label ? <p className="mb-1.5 text-sm font-semibold">{label}</p> : null}
      <pre className={`overflow-x-auto rounded-xl border bg-muted py-3 pr-24 pl-4 text-[13px] leading-relaxed ${multiline ? "whitespace-pre" : "whitespace-pre-wrap break-all"}`}><code>{value}</code></pre>
      <Button type="button" size="sm" variant="outline" className="absolute right-2 bottom-2" aria-label={`Copy ${label ?? "value"}`}
        onClick={async () => { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
        {copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}
