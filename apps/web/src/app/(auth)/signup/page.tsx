import Link from "next/link";
import { SetupNotice } from "@/components/setup-notice";
import { supabaseReady } from "@/lib/env";
import { signUpAction } from "../actions";
import { SignUpForm } from "../auth-form";

export const metadata = { title: "Create your account" };

export default function SignUpPage() {
  return (
    <>
      <h1 className="text-5xl">Add try-on to your store</h1>
      <p className="mt-3 mb-8 text-muted-foreground">14-day trial with 20 free try-on credits. No new store, no catalogue to rebuild.</p>
      {!supabaseReady ? (
        <div className="mb-6"><SetupNotice service="Supabase">The form validates, but accounts can't be created until Supabase is connected (see docs/SETUP.md).</SetupNotice></div>
      ) : null}
      <SignUpForm action={signUpAction} />
      <p className="mt-6 text-sm">Already have an account? <Link href="/login" className="font-semibold underline-offset-4 hover:underline">Log in</Link></p>
    </>
  );
}
