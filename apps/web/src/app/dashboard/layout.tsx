import { Badge, Logo } from "@tryme/ui";
import Link from "next/link";
import { DashboardNav } from "@/components/dashboard/nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { getMyStore, requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const me = await requireRole("merchant", "super_admin");
  const store = await getMyStore();
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="sticky top-0 z-20 border-b bg-background md:h-dvh md:border-r md:border-b-0">
        <div className="flex h-full flex-col gap-4 p-4 md:p-5">
          <div className="flex items-center justify-between">
            <Link href="/dashboard" aria-label="Dashboard home"><Logo className="text-xl" /></Link>
            <div className="md:hidden"><ThemeToggle /></div>
          </div>
          {store ? (
            <div className="hidden rounded-xl bg-muted px-3 py-2.5 md:block">
              <p className="truncate text-sm font-semibold">{store.name}</p>
              <p className="truncate text-xs text-muted-foreground">/{store.slug}</p>
            </div>
          ) : null}
          <DashboardNav />
          <div className="mt-auto hidden items-center justify-between gap-2 md:flex">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{me.fullName || me.email}</p>
              <p className="truncate text-xs text-muted-foreground">{me.email}</p>
            </div>
            <ThemeToggle />
          </div>
          <form action="/auth/signout" method="post" className="hidden md:block">
            <button className="text-sm text-muted-foreground hover:text-foreground">Log out</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 px-4 py-8 md:px-10">
        {store?.is_suspended ? <Badge tone="danger" className="mb-4">This store is suspended. Contact support.</Badge> : null}
        {children}
      </main>
    </div>
  );
}
