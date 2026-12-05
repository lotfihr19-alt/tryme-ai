"use client";
import { NativeSelect } from "@tryme/ui";
import { usePathname, useRouter } from "next/navigation";

/** Switches the website (integration) the current page is about. */
export function SitePicker({ sites, current }: { sites: { id: string; name: string }[]; current: string }) {
  const router = useRouter();
  const path = usePathname();
  if (sites.length < 2) return null;
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Website</span>
      <NativeSelect className="h-9 w-auto min-w-48" value={current} onChange={(e) => router.push(`${path}?site=${e.target.value}`)}>
        {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </NativeSelect>
    </label>
  );
}
