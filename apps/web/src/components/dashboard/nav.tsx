"use client";
import { cn } from "@tryme/ui";
import { BarChart3, Code2, Coins, CreditCard, Globe, LayoutGrid, Palette, Settings, Shirt } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

const items = [
  { href: "/dashboard", label: "Overview", icon: LayoutGrid },
  { href: "/dashboard/integrations", label: "Website integrations", icon: Globe },
  { href: "/dashboard/install", label: "Installation", icon: Code2 },
  { href: "/dashboard/widget", label: "Widget customization", icon: Palette },
  { href: "/dashboard/categories", label: "Product categories", icon: Shirt },
  { href: "/dashboard/usage", label: "Usage & credits", icon: Coins },
  { href: "/dashboard/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/dashboard/billing", label: "Subscription & billing", icon: CreditCard },
  { href: "/dashboard/settings", label: "Account settings", icon: Settings },
];

/** Keeps the selected website (?site=) when moving between per-website pages. */
export function DashboardNav() {
  const path = usePathname();
  const site = useSearchParams().get("site");
  return (
    <nav aria-label="Dashboard" className="flex gap-1 overflow-x-auto md:flex-col">
      {items.map(({ href, label, icon: Icon }) => {
        const active = href === "/dashboard" ? path === href : path.startsWith(href);
        const perSite = ["/dashboard/install", "/dashboard/widget", "/dashboard/categories", "/dashboard/analytics"].includes(href);
        return (
          <Link key={href} href={perSite && site ? `${href}?site=${site}` : href} aria-current={active ? "page" : undefined}
            className={cn("flex h-10 shrink-0 items-center gap-3 rounded-full px-4 text-[15px] font-medium whitespace-nowrap md:rounded-xl",
              active ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
            <Icon className="size-4" aria-hidden />{label}
          </Link>
        );
      })}
    </nav>
  );
}
