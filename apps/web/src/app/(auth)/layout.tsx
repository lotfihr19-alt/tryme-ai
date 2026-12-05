import { Logo } from "@tryme/ui";
import Link from "next/link";
import { MirrorIllustration } from "@/components/mirror-illustration";
import { ThemeToggle } from "@/components/theme-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="gutter flex flex-col py-6">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label="TRYON AI home"><Logo /></Link>
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-10">{children}</div>
      </div>
      <aside className="hidden items-center justify-center bg-blush/60 p-12 md:flex" aria-hidden>
        <MirrorIllustration className="h-auto w-full max-w-[380px]" />
      </aside>
    </div>
  );
}
