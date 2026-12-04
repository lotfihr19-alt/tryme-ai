import Link from "next/link";
import { SetupNotice } from "@/components/setup-notice";
import { supabaseReady } from "@/lib/env";
import { signUpAction } from "../actions";
import { SignUpForm } from "../auth-form";

export const metadata = { title: "Create your account" };

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const { role } = await searchParams;
  return (
    <>
      <h1 className="text-5xl">Create your account</h1>
      <p className="mt-3 mb-8 text-muted-foreground">Stores get a 14-day trial with 20 free try-on credits.</p>
      {!supabaseReady ? (
        <div className="mb-6"><SetupNotice service="Supabase">The form validates, but accounts can't be created until Supabase is connected (see docs/SETUP.md).</SetupNotice></div>
      ) : null}
      <SignUpForm action={signUpAction} defaultRole={role === "customer" ? "customer" : "merchant"} />
      <p className="mt-6 text-sm">Already have an account? <Link href="/login" className="font-semibold underline-offset-4 hover:underline">Log in</Link></p>
    </>
  );
}
