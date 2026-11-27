"use client";
import { useActionState, useState, useTransition } from "react";
import { deleteRole, duplicateRole, saveRole } from "./actions";
import { ACTIONS, MODULES, PRICING_VISIBILITY, type Permissions, type RoleFlags } from "@/lib/permissions";
import { Alert, Button, Card, Field, Input, cx } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { ActionForm } from "@/components/action-form";
import type { FormState } from "@/lib/form";

export type RoleData = {
  id: string | null;
  name: string;
  description: string;
  permissions: Permissions;
  flags: RoleFlags;
  isSystem: boolean;
};

const ACTION_LABEL: Record<string, string> = { view: "View", create: "Create", edit: "Edit", delete: "Delete", export: "Export" };

export function RoleForm({ role, canEdit, canDelete, canCreate, userCount }: {
  role: RoleData; canEdit: boolean; canDelete: boolean; canCreate: boolean; userCount: number;
}) {
  const [state, action] = useActionState(saveRole.bind(null, role.id), undefined);
  const [perms, setPerms] = useState<Permissions>(role.permissions);
  const [pending, start] = useTransition();
  const [delState, setDelState] = useState<FormState>();
  const locked = role.isSystem || !canEdit;

  const has = (m: string, a: string) => !!perms[m as keyof Permissions]?.includes(a as never);
  function toggle(m: string, a: string, on: boolean) {
    setPerms((p) => {
      const cur = new Set(p[m as keyof Permissions] ?? []);
      if (on) {
        cur.add(a as never);
        cur.add("view"); // any action implies view
      } else {
        cur.delete(a as never);
        if (a === "view") cur.clear(); // removing view removes everything
      }
      return { ...p, [m]: ACTIONS.filter((x) => cur.has(x)) };
    });
  }

  return (
    <ActionForm action={action} state={state} className="space-y-5">
      {role.isSystem && <Alert tone="success">The Admin role always has full access. Create or duplicate a role to customise permissions.</Alert>}
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.ok && <Alert tone="success">{state.message}</Alert>}

      <Card className="grid gap-4 p-6 sm:grid-cols-2">
        <Field label="Role name" required><Input name="name" defaultValue={role.name} required disabled={locked} /></Field>
        <Field label="Description"><Input name="description" defaultValue={role.description} disabled={locked} /></Field>
      </Card>

      <Card className="overflow-x-auto">
        <div className="px-6 pt-5">
          <h2 className="font-semibold">Permissions</h2>
          <p className="mt-1 text-muted">Ticking any action also gives View.</p>
        </div>
        <table className="mt-3 w-full min-w-[560px] text-left">
          <thead>
            <tr className="text-xs uppercase tracking-wide text-muted">
              <th className="px-6 py-2 font-medium">Module</th>
              {ACTIONS.map((a) => <th key={a} className="px-3 py-2 text-center font-medium">{ACTION_LABEL[a]}</th>)}
            </tr>
          </thead>
          <tbody>
            {MODULES.map((m) => (
              <tr key={m.key} className="border-t border-border">
                <td className="px-6 py-2.5">{m.label}</td>
                {ACTIONS.map((a) => (
                  <td key={a} className="px-3 py-2.5 text-center">
                    <input
                      type="checkbox"
                      name={`perm.${m.key}.${a}`}
                      checked={has(m.key, a)}
                      onChange={(e) => toggle(m.key, a, e.target.checked)}
                      disabled={locked}
                      className="size-4 accent-brand"
                      aria-label={`${m.label}: ${ACTION_LABEL[a]}`}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="h-3" />
      </Card>

      <Card className="p-6">
        <h2 className="font-semibold">Money access</h2>
        <p className="mt-1 text-muted">Everyone who builds quotes types the price. Supplier payments are only for roles that pay suppliers.</p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {PRICING_VISIBILITY.filter((p) => p.key !== "net" || role.flags.pricingVisibility === "net").map((p) => (
            <label
              key={p.key}
              className={cx(
                "block cursor-pointer rounded-lg border border-border p-4 has-[:checked]:border-brand has-[:checked]:bg-brand-soft",
                locked && "cursor-default opacity-80",
              )}
            >
              <span className="flex items-center gap-2 font-medium">
                <input type="radio" name="pricingVisibility" value={p.key} defaultChecked={role.flags.pricingVisibility === p.key} disabled={locked} className="accent-brand" />
                {p.label}
              </span>
              <span className="mt-1 block text-xs text-muted">{p.help}</span>
            </label>
          ))}
        </div>

        <h2 className="mt-6 font-semibold">Special permissions</h2>
        <div className="mt-3 space-y-3">
          <label className="flex items-start gap-2.5">
            <input type="checkbox" name="editOthers" defaultChecked={role.flags.editOthers} disabled={locked} className="mt-0.5 size-4 accent-brand" />
            <span><span className="font-medium">Edit others&apos; itineraries</span><span className="block text-xs text-muted">Without this, users can only edit itineraries they created.</span></span>
          </label>
          {role.flags.approveLowMargin && <input type="hidden" name="approveLowMargin" value="on" />}
        </div>
      </Card>

      {delState?.error && <Alert>{delState.error}</Alert>}
      <div className="flex flex-wrap items-center gap-2">
        {!locked && <SubmitButton>{role.id ? "Save role" : "Create role"}</SubmitButton>}
        {role.id && canCreate && (
          <Button type="button" variant="secondary" disabled={pending} onClick={() => start(() => duplicateRole(role.id!))}>
            Duplicate
          </Button>
        )}
        {role.id && !role.isSystem && canDelete && (
          <Button
            type="button"
            variant="danger"
            className="ml-auto"
            disabled={pending}
            title={userCount ? "Move its users to another role first" : undefined}
            onClick={() => {
              if (!confirm(`Delete the role "${role.name}"?`)) return;
              start(async () => setDelState(await deleteRole(role.id!)));
            }}
          >
            Delete role
          </Button>
        )}
      </div>
    </ActionForm>
  );
}
