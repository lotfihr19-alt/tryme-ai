import { updatePasswordAction } from "../actions";
import { SimpleForm } from "../auth-form";

export const metadata = { title: "Choose a new password" };

export default function UpdatePasswordPage() {
  return (
    <>
      <h1 className="text-5xl">Choose a new password</h1>
      <p className="mt-3 mb-8 text-muted-foreground">Use at least 8 characters.</p>
      <SimpleForm action={updatePasswordAction} submit="Save password" fields={[{ name: "password", label: "New password", type: "password", autoComplete: "new-password" }]} />
    </>
  );
}
