import Link from "next/link";
import { forgotPasswordAction } from "../actions";
import { SimpleForm } from "../auth-form";

export const metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="text-5xl">Reset your password</h1>
      <p className="mt-3 mb-8 text-muted-foreground">We'll email you a link to choose a new one.</p>
      <SimpleForm action={forgotPasswordAction} submit="Send reset link" fields={[{ name: "email", label: "Email", type: "email", autoComplete: "email" }]} />
      <p className="mt-6 text-sm"><Link href="/login" className="underline-offset-4 hover:underline">Back to log in</Link></p>
    </>
  );
}
