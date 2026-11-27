"use client";
import { useActionState, useTransition, useState } from "react";
import { createUser, resetPassword, setUserStatus, updateUser } from "./actions";
import { Alert, Button, Card, Field, Input, Select } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { ActionForm } from "@/components/action-form";
import type { FormState } from "@/lib/form";

type RoleOpt = { id: string; name: string };
type UserData = { id: string; name: string; email: string; phone: string; roleId: string; status: string };

function genPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const arr = new Uint32Array(10);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => chars[n % chars.length]).join("");
}

function PasswordInput({ name }: { name: string }) {
  const [value, setValue] = useState("");
  return (
    <div className="flex gap-2">
      <Input name={name} value={value} onChange={(e) => setValue(e.target.value)} required minLength={8} autoComplete="off" />
      <Button type="button" variant="secondary" onClick={() => setValue(genPassword())}>Generate</Button>
    </div>
  );
}

function Fields({ roles, user }: { roles: RoleOpt[]; user?: UserData }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Full name" required><Input name="name" defaultValue={user?.name} required /></Field>
      <Field label="Email" required><Input name="email" type="email" defaultValue={user?.email} required /></Field>
      <Field label="Phone"><Input name="phone" type="tel" defaultValue={user?.phone} /></Field>
      <Field label="Role" required>
        <Select name="roleId" defaultValue={user?.roleId ?? ""} required>
          <option value="" disabled>Choose a role…</option>
          {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </Select>
      </Field>
    </div>
  );
}

export function CreateUserForm({ roles }: { roles: RoleOpt[] }) {
  const [state, action] = useActionState(createUser, undefined);
  return (
    <Card className="p-6">
      <ActionForm action={action} state={state} className="space-y-5">
        {state?.error && <Alert>{state.error}</Alert>}
        <Fields roles={roles} />
        <Field label="Temporary password" hint="The user must change it on first sign-in. Share it with them privately." required>
          <PasswordInput name="password" />
        </Field>
        <SubmitButton>Create user</SubmitButton>
      </ActionForm>
    </Card>
  );
}

export function EditUserForm({ roles, user }: { roles: RoleOpt[]; user: UserData }) {
  const [state, action] = useActionState(updateUser.bind(null, user.id), undefined);
  return (
    <Card className="p-6">
      <h2 className="mb-4 font-semibold">Details</h2>
      <ActionForm action={action} state={state} className="space-y-5">
        {state?.error && <Alert>{state.error}</Alert>}
        {state?.ok && <Alert tone="success">{state.message}</Alert>}
        <Fields roles={roles} user={user} />
        <SubmitButton>Save changes</SubmitButton>
      </ActionForm>
    </Card>
  );
}

export function ResetPasswordForm({ userId }: { userId: string }) {
  const [state, action] = useActionState(resetPassword.bind(null, userId), undefined);
  return (
    <Card className="p-6">
      <h2 className="font-semibold">Reset password</h2>
      <p className="mb-4 mt-1 text-muted">Signs the user out everywhere and unlocks the account.</p>
      <ActionForm action={action} state={state} resetOnSuccess className="space-y-4">
        {state?.error && <Alert>{state.error}</Alert>}
        {state?.ok && <Alert tone="success">{state.message}</Alert>}
        <Field label="New temporary password"><PasswordInput name="password" /></Field>
        <SubmitButton variant="secondary">Reset password</SubmitButton>
      </ActionForm>
    </Card>
  );
}

export function StatusControl({ user, isSelf }: { user: UserData; isSelf: boolean }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<FormState>();
  const active = user.status === "active";
  return (
    <Card className="p-6">
      <h2 className="font-semibold">Status</h2>
      <p className="mb-4 mt-1 text-muted">
        {active
          ? "Deactivated users can't sign in. Their itineraries keep their name. Users are never deleted."
          : "This user cannot sign in."}
      </p>
      {state?.error && <div className="mb-3"><Alert>{state.error}</Alert></div>}
      {state?.ok && <div className="mb-3"><Alert tone="success">{state.message}</Alert></div>}
      <Button
        variant={active ? "danger" : "primary"}
        disabled={pending || (active && isSelf)}
        onClick={() => {
          if (active && !confirm(`Deactivate ${user.name}? They will be signed out immediately.`)) return;
          start(async () => setState(await setUserStatus(user.id, active ? "inactive" : "active")));
        }}
      >
        {active ? "Deactivate user" : "Reactivate user"}
      </Button>
      {active && isSelf && <p className="mt-2 text-xs text-muted">You can&apos;t deactivate your own account.</p>}
    </Card>
  );
}
