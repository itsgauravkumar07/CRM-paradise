"use client";
import { useActionState, useState } from "react";
import { saveActivity } from "./actions";
import { Alert, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { ActionForm } from "@/components/action-form";
import { PhotoField } from "@/components/photo-field";
import { ACTIVITY_CATEGORIES } from "@/lib/master";
import type { DestOption } from "../hotels/hotel-form";

export type ActivityData = {
  id: string | null;
  name: string;
  destinationId: string;
  cityId: string;
  category: string;
  duration: string;
  description: string;
  images: string[];
  notes: string;
};

export function ActivityForm({ activity, destinations, readOnly }: { activity: ActivityData; destinations: DestOption[]; readOnly?: boolean }) {
  const [state, action] = useActionState(saveActivity.bind(null, activity.id), undefined);
  const [destId, setDestId] = useState(activity.destinationId);
  const cities = destinations.find((d) => d.id === destId)?.cities ?? [];

  return (
    <Card className="p-6">
      <ActionForm action={action} state={state} className="space-y-5">
        {state?.error && <Alert>{state.error}</Alert>}
        {state?.ok && <Alert tone="success">{state.message}</Alert>}
        <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2 lg:col-span-1">
            <Field label="Activity name" required hint="e.g. Gulmarg Gondola Phase 1, Shikara ride (1 hour)">
              <Input name="name" defaultValue={activity.name} required />
            </Field>
          </div>
          <Field label="Destination" required>
            <Select value={destId} onChange={(e) => setDestId(e.target.value)} required>
              <option value="" disabled>Choose…</option>
              {destinations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
          </Field>
          <Field label="City" required>
            <Select name="cityId" defaultValue={activity.cityId} key={destId} required>
              <option value="">{destId ? "Choose a city…" : "Choose a destination first"}</option>
              {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Category" required>
            <Select name="category" defaultValue={activity.category || "Sightseeing"}>
              {ACTIVITY_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label="Duration" hint="e.g. 2 hours, Half day"><Input name="duration" defaultValue={activity.duration} /></Field>
          <div className="sm:col-span-2 lg:col-span-3">
            <Field label="Description for clients" hint="Shown in the itinerary PDF">
              <Textarea name="description" rows={3} defaultValue={activity.description} />
            </Field>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <PhotoField label="Photos" name="images" defaultValue={activity.images} disabled={readOnly}
              hint="Shown with the day in the photo PDF styles. Up to 20." />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <Field label="Internal notes" hint="Not shown to clients"><Textarea name="notes" rows={3} defaultValue={activity.notes} /></Field>
          </div>
        </fieldset>
        {!readOnly && <SubmitButton>{activity.id ? "Save activity" : "Create activity"}</SubmitButton>}
      </ActionForm>
    </Card>
  );
}
