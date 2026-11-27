"use client";
import { useActionState, useState } from "react";
import { addCity, deleteCity, saveDestination, updateCity } from "./actions";
import { Alert, Button, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { ActionForm } from "@/components/action-form";
import { ActionButton } from "@/components/action-button";
import { PhotoField } from "@/components/photo-field";
import { CURRENCIES } from "@/lib/master";

export type DestinationData = {
  id: string | null;
  name: string;
  type: string;
  country: string;
  currency: string;
  description: string;
  coverImage: string;
  images: string[];
};

export function DestinationForm({ dest, readOnly }: { dest: DestinationData; readOnly?: boolean }) {
  const [state, action] = useActionState(saveDestination.bind(null, dest.id), undefined);
  const [type, setType] = useState(dest.type || "domestic");
  return (
    <Card className="p-6">
      <ActionForm action={action} state={state} className="space-y-5">
        {state?.error && <Alert>{state.error}</Alert>}
        {state?.ok && <Alert tone="success">{state.message}</Alert>}
        <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2">
          <Field label="Destination name" required hint="As clients know it, e.g. Jammu and Kashmir, Bali">
            <Input name="name" defaultValue={dest.name} required />
          </Field>
          <Field label="Type" required>
            <Select name="type" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="domestic">Domestic</option>
              <option value="international">International</option>
            </Select>
          </Field>
          <Field label="Country" required>
            <Input name="country" defaultValue={dest.country || (type === "domestic" ? "India" : "")} key={type} required />
          </Field>
          <Field label="Local currency" required hint="The currency used in this destination">
            <Select name="currency" defaultValue={dest.currency || "INR"}>
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Short description"><Textarea name="description" defaultValue={dest.description} rows={3} /></Field>
          </div>
          <div className="sm:col-span-2">
            <PhotoField label="Cover photo" name="coverImage" max={1} defaultValue={[dest.coverImage]} disabled={readOnly}
              hint="Big photo at the top of quote PDFs (a package's own cover wins)." />
          </div>
          <div className="sm:col-span-2">
            <PhotoField label="More photos" name="images" max={12} defaultValue={dest.images} disabled={readOnly}
              hint="Up to 12. Used for the photo gallery in the PDF styles that show one." />
          </div>
        </fieldset>
        {!readOnly && <SubmitButton>{dest.id ? "Save destination" : "Create destination"}</SubmitButton>}
      </ActionForm>
    </Card>
  );
}

// ---------------- Cities

type CityRow = { id: string; name: string; codes: string; hotels: number };

function CityRowEdit({ city, canEdit, canDelete }: { city: CityRow; canEdit: boolean; canDelete: boolean }) {
  const [editing, setEditing] = useState(false);
  const [state, action] = useActionState(async (p: Parameters<typeof updateCity>[1], fd: FormData) => {
    const r = await updateCity(city.id, p, fd);
    if (r?.ok) setEditing(false);
    return r;
  }, undefined);

  if (editing)
    return (
      <li className="border-t border-border px-5 py-3">
        <ActionForm action={action} state={state} className="flex flex-wrap items-start gap-2">
          <Input name="name" defaultValue={city.name} required className="w-48" aria-label="City name" autoFocus />
          <Input name="codes" defaultValue={city.codes} placeholder="Airport / rail codes" className="w-44" aria-label="Codes" />
          <SubmitButton>Save</SubmitButton>
          <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
          {state?.error && <span role="alert" className="w-full text-xs text-red-700">{state.error}</span>}
        </ActionForm>
      </li>
    );

  return (
    <li className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-2.5">
      <span className="font-medium">{city.name}</span>
      {city.codes && <span className="text-xs text-muted">{city.codes}</span>}
      <span className="text-xs text-muted">{city.hotels} hotel{city.hotels === 1 ? "" : "s"}</span>
      <span className="ml-auto flex gap-1">
        {canEdit && <Button variant="ghost" onClick={() => setEditing(true)}>Edit</Button>}
        {canDelete && (
          <ActionButton variant="ghost" action={() => deleteCity(city.id)} confirmText={`Delete ${city.name}?`}>
            Delete
          </ActionButton>
        )}
      </span>
    </li>
  );
}

export function CityManager({ destId, cities, canCreate, canEdit, canDelete }: {
  destId: string; cities: CityRow[]; canCreate: boolean; canEdit: boolean; canDelete: boolean;
}) {
  const [state, action] = useActionState(addCity.bind(null, destId), undefined);
  return (
    <Card>
      <div className="px-5 pb-3 pt-5">
        <h2 className="font-semibold">Cities and stops</h2>
        <p className="mt-0.5 text-muted">Hotels, day plans and transfers are linked to these.</p>
      </div>
      <ul>
        {cities.map((c) => <CityRowEdit key={c.id + c.name + c.codes} city={c} canEdit={canEdit} canDelete={canDelete} />)}
        {cities.length === 0 && <li className="border-t border-border px-5 py-4 text-muted">No cities yet.</li>}
      </ul>
      {canCreate && (
        <ActionForm action={action} state={state} resetOnSuccess className="flex flex-wrap items-start gap-2 border-t border-border bg-background/50 px-5 py-3">
          <Input name="name" placeholder="New city, e.g. Gulmarg" required className="w-48" aria-label="New city name" />
          <Input name="codes" placeholder="Codes (optional)" className="w-40" aria-label="New city codes" />
          <SubmitButton variant="secondary" pendingText="Adding…">Add city</SubmitButton>
          {state?.error && <span role="alert" className="w-full text-xs text-red-700">{state.error}</span>}
        </ActionForm>
      )}
    </Card>
  );
}
