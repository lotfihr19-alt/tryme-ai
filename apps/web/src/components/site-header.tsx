import { Button, Logo } from "@tryme/ui";
import Link from "next/link";
import { ThemeToggle } from "./theme-toggle";

export function SiteHeader() {
  return (
    <header className="gutter sticky top-0 z-30 border-b border-border/70 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-6">
        <Link href="/" aria-label="TRYON AI home"><Logo /></Link>
        <nav className="ml-auto hidden items-center gap-7 text-[15px] font-medium md:flex">
          <a href="#how" className="hover:text-signal">How it works</a>
          <a href="#merchants" className="hover:text-signal">For stores</a>
          <a href="#pricing" className="hover:text-signal">Pricing</a>
        </nav>
        <div className="ml-auto flex items-center gap-2 md:ml-0">
          <ThemeToggle />
          <Link href="/login" className="hidden px-3 text-[15px] font-medium hover:text-signal sm:inline">Log in</Link>
          <Button asChild size="sm"><Link href="/signup">Start free</Link></Button>
        </div>
      </div>
    </header>
  );
}
