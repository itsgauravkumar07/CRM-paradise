"use client";
import { useActionState, useState } from "react";
import { saveDayPlan } from "./actions";
import { Alert, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { ActionForm } from "@/components/action-form";
import { DAY_PLAN_CAB, type DayPlanCab } from "@/lib/master";

export type DayPlanData = {
  id: string | null;
  title: string;
  destinationId: string;
  cityId: string;
  overnightCityId: string;
  cab: DayPlanCab;
  cabRouteId: string;
  activityIds: string[];
  description: string;
  notes: string;
};

/** Everything the form can pick from, per destination. */
export type DayPlanDestOption = {
  id: string;
  name: string;
  cities: { id: string; name: string }[];
  routes: { id: string; name: string }[];
  activities: { id: string; name: string; cityId: string; duration: string }[];
};

export function DayPlanForm({ plan, destinations, readOnly }: { plan: DayPlanData; destinations: DayPlanDestOption[]; readOnly?: boolean }) {
  const [state, action] = useActionState(saveDayPlan.bind(null, plan.id), undefined);
  const [destId, setDestId] = useState(plan.destinationId);
  const [cab, setCab] = useState<DayPlanCab>(plan.cab);
  const dest = destinations.find((d) => d.id === destId);
  const cityName = new Map((dest?.cities ?? []).map((c) => [c.id, c.name]));
  const byCity = new Map<string, DayPlanDestOption["activities"]>();
  for (const a of dest?.activities ?? []) byCity.set(a.cityId, [...(byCity.get(a.cityId) ?? []), a]);

  return (
    <Card className="p-6">
      <ActionForm action={action} state={state} className="space-y-5">
        {state?.error && <Alert>{state.error}</Alert>}
        {state?.ok && <Alert tone="success">{state.message}</Alert>}
        <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2">
            <Field label="Title" required hint="Shown as the day heading in the itinerary, e.g. Srinagar → Gulmarg day trip">
              <Input name="title" defaultValue={plan.title} required />
            </Field>
          </div>
          <Field label="Destination" required>
            <Select name="destinationId" value={destId} onChange={(e) => setDestId(e.target.value)} required>
              <option value="" disabled>Choose…</option>
              {destinations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
          </Field>
          <Field label="Day starts in" required>
            <Select name="cityId" defaultValue={plan.cityId} key={`c${destId}`} required>
              <option value="">{destId ? "Choose a city…" : "Choose a destination first"}</option>
              {dest?.cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Overnight in" hint="Decides the hotel for this night. Blank on the departure day.">
            <Select name="overnightCityId" defaultValue={plan.overnightCityId} key={`o${destId}`}>
              <option value="">No overnight (departure)</option>
              {dest?.cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Cab" required hint="Which cab this day needs. The price is typed into each quote.">
            <Select name="cab" value={cab} onChange={(e) => setCab(e.target.value as DayPlanCab)}>
              {DAY_PLAN_CAB.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </Select>
          </Field>
          {cab === "route" && (
            <Field label="Cab route" required>
              <Select name="cabRouteId" defaultValue={plan.cabRouteId} key={`r${destId}`} required>
                <option value="">{dest?.routes.length ? "Choose a route…" : "No routes yet: add them under Cabs"}</option>
                {dest?.routes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </Select>
            </Field>
          )}
          <div className="sm:col-span-2 lg:col-span-3">
            <Field label="Day description for clients" required hint="The paragraph shown for this day in the itinerary PDF">
              <Textarea name="description" rows={6} defaultValue={plan.description} />
            </Field>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <p className="mb-1.5 font-medium">Activities included</p>
            {!dest ? (
              <p className="text-muted">Choose a destination first.</p>
            ) : dest.activities.length === 0 ? (
              <p className="text-muted">No activities in {dest.name} yet. Add them under Activities.</p>
            ) : (
              <div className="grid gap-x-6 gap-y-3 rounded-md border border-border p-3 sm:grid-cols-2 lg:grid-cols-3" key={`a${destId}`}>
                {[...byCity.entries()].map(([cityId, acts]) => (
                  <div key={cityId}>
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{cityName.get(cityId) ?? "Other"}</p>
                    {acts.map((a) => (
                      <label key={a.id} className="flex items-start gap-2 py-0.5">
                        <input type="checkbox" name="activityIds" value={a.id} defaultChecked={plan.activityIds.includes(a.id)} className="mt-1 accent-brand" />
                        <span>{a.name}{a.duration && <span className="text-xs text-muted"> · {a.duration}</span>}</span>
                      </label>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <Field label="Internal notes" hint="Not shown to clients"><Textarea name="notes" rows={2} defaultValue={plan.notes} /></Field>
          </div>
        </fieldset>
        {!readOnly && <SubmitButton>{plan.id ? "Save day plan" : "Create day plan"}</SubmitButton>}
      </ActionForm>
    </Card>
  );
}
