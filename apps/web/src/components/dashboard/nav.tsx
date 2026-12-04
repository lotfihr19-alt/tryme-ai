"use client";
import { cn } from "@tryme/ui";
import { Coins, History, LayoutGrid, Settings, Shirt } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/dashboard", label: "Overview", icon: LayoutGrid },
  { href: "/dashboard/products", label: "Products", icon: Shirt },
  { href: "/dashboard/tryons", label: "Try-on history", icon: History },
  { href: "/dashboard/credits", label: "Credits & plan", icon: Coins },
  { href: "/dashboard/settings", label: "Store settings", icon: Settings },
];

export function DashboardNav() {
  const path = usePathname();
  return (
    <nav aria-label="Dashboard" className="flex gap-1 overflow-x-auto md:flex-col">
      {items.map(({ href, label, icon: Icon }) => {
        const active = href === "/dashboard" ? path === href : path.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}
            className={cn("flex h-10 shrink-0 items-center gap-3 rounded-full px-4 text-[15px] font-medium whitespace-nowrap md:rounded-xl",
              active ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
            <Icon className="size-4" aria-hidden />{label}
          </Link>
        );
      })}
    </nav>
  );
}
