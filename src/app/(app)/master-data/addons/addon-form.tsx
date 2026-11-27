"use client";
import { useActionState, useState } from "react";
import { saveAddOn } from "./actions";
import { Alert, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { ActionForm } from "@/components/action-form";
import { ADDON_KINDS } from "@/lib/master";

export type AddOnData = {
  id: string | null;
  name: string;
  kind: string;
  destinationId: string;
  description: string;
  processingDays: number | null;
  documents: string[];
  notes: string;
};

export function AddOnForm({ addOn, destinations, readOnly }: { addOn: AddOnData; destinations: { id: string; name: string }[]; readOnly?: boolean }) {
  const [state, action] = useActionState(saveAddOn.bind(null, addOn.id), undefined);
  const [kind, setKind] = useState(addOn.kind || "visa");

  return (
    <Card className="p-6">
      <ActionForm action={action} state={state} className="space-y-5">
        {state?.error && <Alert>{state.error}</Alert>}
        {state?.ok && <Alert tone="success">{state.message}</Alert>}
        <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <Field label="Name" required hint="e.g. Dubai 30-day tourist visa, Travel insurance (Asia)">
              <Input name="name" defaultValue={addOn.name} required />
            </Field>
          </div>
          <Field label="Type" required>
            <Select name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
              {ADDON_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Destination" hint="Leave as All destinations for things like insurance">
              <Select name="destinationId" defaultValue={addOn.destinationId}>
                <option value="">All destinations</option>
                {destinations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
            </Field>
          </div>
          {kind === "visa" && (
            <Field label="Processing time (days)">
              <Input name="processingDays" type="number" min={0} max={365} defaultValue={addOn.processingDays ?? ""} />
            </Field>
          )}
          <div className="sm:col-span-2 lg:col-span-4">
            <Field label="Description for clients" hint="Shown in the itinerary PDF">
              <Textarea name="description" rows={3} defaultValue={addOn.description} />
            </Field>
          </div>
          {kind === "visa" && (
            <div className="sm:col-span-2">
              <Field label="Documents required" hint="One per line. Shown to the client.">
                <Textarea name="documents" rows={5} defaultValue={addOn.documents.join("\n")} placeholder={"Passport (6 months validity)\nPassport-size photo\nConfirmed return ticket"} />
              </Field>
            </div>
          )}
          <div className="sm:col-span-2">
            <Field label="Internal notes" hint="Not shown to clients"><Textarea name="notes" rows={5} defaultValue={addOn.notes} /></Field>
          </div>
        </fieldset>
        {!readOnly && <SubmitButton>{addOn.id ? "Save add-on" : "Create add-on"}</SubmitButton>}
      </ActionForm>
    </Card>
  );
}
