import { Button } from "@tryme/ui";
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="gutter flex min-h-dvh flex-col items-center justify-center text-center">
      <p className="font-display text-8xl text-signal">404</p>
      <h1 className="mt-4 text-4xl">This page isn't in the collection</h1>
      <Button asChild className="mt-8"><Link href="/">Back home</Link></Button>
    </main>
  );
}
