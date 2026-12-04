import Link from "next/link";
import { SetupNotice } from "@/components/setup-notice";
import { supabaseReady } from "@/lib/env";
import { signInAction } from "../actions";
import { SignInForm } from "../auth-form";

export const metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; setup?: string; error?: string }> }) {
  const sp = await searchParams;
  return (
    <>
      <h1 className="text-5xl">Welcome back</h1>
      <p className="mt-3 mb-8 text-muted-foreground">Log in to your TRYME AI account.</p>
      {!supabaseReady ? (
        <div className="mb-6"><SetupNotice service="Supabase">Accounts need a Supabase project. Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to <code>apps/web/.env.local</code> (see docs/SETUP.md).</SetupNotice></div>
      ) : null}
      {sp.error ? <p role="alert" className="mb-4 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">That link has expired or was already used. Try again.</p> : null}
      <SignInForm action={signInAction} next={sp.next} />
      <div className="mt-6 flex justify-between text-sm">
        <Link href="/forgot-password" className="underline-offset-4 hover:underline">Forgot password?</Link>
        <Link href="/signup" className="font-semibold underline-offset-4 hover:underline">Create an account</Link>
      </div>
    </>
  );
}
