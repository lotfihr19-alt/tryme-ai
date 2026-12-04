import { Button, EmptyState, Logo } from "@tryme/ui";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata = { title: "My account" };

export default async function AccountPage() {
  const me = await requireRole("customer");
  return (
    <div className="gutter py-6">
      <div className="mx-auto flex max-w-[960px] items-center justify-between">
        <Link href="/"><Logo /></Link>
        <div className="flex items-center gap-2"><ThemeToggle /><form action="/auth/signout" method="post"><Button variant="ghost" size="sm">Log out</Button></form></div>
      </div>
      <main className="mx-auto mt-12 max-w-[960px]">
        <h1 className="text-5xl">Hi {me.fullName.split(" ")[0] || "there"}</h1>
        <p className="mt-3 text-muted-foreground">Your saved try-ons and photos will appear here.</p>
        <EmptyState className="mt-10" title="No try-ons yet" body="Open a store's try-on link to see a product on yourself. The fitting room for shoppers arrives in Phase 4." />
      </main>
    </div>
  );
}
