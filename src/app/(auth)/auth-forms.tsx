"use client";
import { useActionState } from "react";
import { changePassword, login, setupAdmin } from "./actions";
import { Alert, Card, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { ActionForm } from "@/components/action-form";

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(login, undefined);
  return (
    <Card className="p-6">
      <h1 className="mb-4 text-lg font-semibold">Sign in</h1>
      <ActionForm action={action} state={state} className="space-y-4">
        <input type="hidden" name="next" value={next ?? "/"} />
        {state?.error && <Alert>{state.error}</Alert>}
        <Field label="Email">
          <Input name="email" type="email" autoComplete="email" required autoFocus />
        </Field>
        <Field label="Password">
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
        <SubmitButton className="w-full" pendingText="Signing in…">Sign in</SubmitButton>
      </ActionForm>
    </Card>
  );
}

export function SetupForm() {
  const [state, action] = useActionState(setupAdmin, undefined);
  return (
    <Card className="p-6">
      <h1 className="text-lg font-semibold">Create the admin account</h1>
      <p className="mb-4 mt-1 text-muted">First-time setup. This account can then add the rest of the team.</p>
      <ActionForm action={action} state={state} className="space-y-4">
        {state?.error && <Alert>{state.error}</Alert>}
        <Field label="Full name" required><Input name="name" required autoFocus /></Field>
        <Field label="Email" required><Input name="email" type="email" required /></Field>
        <Field label="Phone"><Input name="phone" type="tel" /></Field>
        <Field label="Password" hint="At least 8 characters" required>
          <Input name="password" type="password" autoComplete="new-password" required minLength={8} />
        </Field>
        <SubmitButton className="w-full" pendingText="Creating…">Create admin and sign in</SubmitButton>
      </ActionForm>
    </Card>
  );
}

export function ChangePasswordForm({ forced }: { forced: boolean }) {
  const [state, action] = useActionState(changePassword, undefined);
  return (
    <Card className="p-6">
      <h1 className="text-lg font-semibold">Change password</h1>
      {forced && <p className="mt-1 text-muted">Please set your own password before continuing.</p>}
      <ActionForm action={action} state={state} className="mt-4 space-y-4">
        {state?.error && <Alert>{state.error}</Alert>}
        <Field label="Current password"><Input name="current" type="password" autoComplete="current-password" required /></Field>
        <Field label="New password" hint="At least 8 characters">
          <Input name="password" type="password" autoComplete="new-password" required minLength={8} />
        </Field>
        <Field label="Confirm new password"><Input name="confirm" type="password" autoComplete="new-password" required /></Field>
        <SubmitButton className="w-full">Save password</SubmitButton>
      </ActionForm>
    </Card>
  );
}
