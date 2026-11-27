"use client";
import { useActionState, useState } from "react";
import { deleteRoute, deleteVehicle, saveRoute, saveVehicle } from "./actions";
import { Badge, Button, Card, Input, Select, cx } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { ActionForm } from "@/components/action-form";
import { ActionButton } from "@/components/action-button";
import { PhotoBox } from "@/components/photo-field";
import { ROUTE_KINDS } from "@/lib/master";
import type { FormState } from "@/lib/form";

type Perms = { canCreate: boolean; canEdit: boolean; canDelete: boolean };
type Option = { id: string; name: string };

const InlineError = ({ state }: { state: FormState }) =>
  state?.error ? <span role="alert" className="w-full text-xs text-red-700">{state.error}</span> : null;

// ---------------- Vehicles

export type VehicleRow = { id: string; name: string; capacity: number; luggage: number | null; ac: boolean; notes: string; image: string; active: boolean };

function VehicleFields({ v, photoKey = 0 }: { v?: VehicleRow; photoKey?: number }) {
  return (
    <>
      <Input name="name" defaultValue={v?.name} placeholder="Vehicle, e.g. Innova Crysta" required className="w-48" aria-label="Vehicle name" />
      <Input name="capacity" type="number" min={1} max={60} defaultValue={v?.capacity} placeholder="Seats" required className="w-20" aria-label="Passenger seats" />
      <Input name="luggage" type="number" min={0} max={60} defaultValue={v?.luggage ?? ""} placeholder="Bags" className="w-20" aria-label="Luggage (bags)" />
      <label className="flex h-9 items-center gap-1.5 text-muted">
        <input type="checkbox" name="ac" defaultChecked={v?.ac ?? true} className="accent-brand" /> AC
      </label>
      <Input name="notes" defaultValue={v?.notes} placeholder="Notes (optional)" className="w-48" aria-label="Notes" />
      <div className="w-full max-w-md" title="Vehicle photo (shown in the quote PDF)">
        <PhotoBox key={photoKey} name="image" max={1} compact defaultValue={[v?.image ?? ""]} />
      </div>
    </>
  );
}

function VehicleItem({ destId, v, canEdit, canDelete }: { destId: string; v: VehicleRow; canEdit: boolean; canDelete: boolean }) {
  const [editing, setEditing] = useState(false);
  const [state, action] = useActionState(async (p: FormState, fd: FormData) => {
    const r = await saveVehicle(destId, v.id, p, fd);
    if (r?.ok) setEditing(false);
    return r;
  }, undefined);

  if (editing)
    return (
      <li className="border-t border-border px-5 py-3">
        <ActionForm action={action} state={state} className="flex flex-wrap items-start gap-2">
          <VehicleFields v={v} />
          <label className="flex h-9 items-center gap-1.5 text-muted">
            <input type="checkbox" name="active" defaultChecked={v.active} className="accent-brand" /> Active
          </label>
          <SubmitButton>Save</SubmitButton>
          <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
          <InlineError state={state} />
        </ActionForm>
      </li>
    );

  return (
    <li className={cx("flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border px-5 py-2.5", !v.active && "text-muted")}>
      <span className="font-medium">{v.name}</span>
      <span className="text-xs text-muted">
        {v.capacity} seats{v.luggage !== null ? ` · ${v.luggage} bags` : ""} · {v.ac ? "AC" : "Non-AC"}
      </span>
      {!v.active && <Badge>Inactive</Badge>}
      {v.image && <span className="text-xs text-brand">Photo ✓</span>}
      {v.notes && <span className="w-full text-xs text-muted">{v.notes}</span>}
      <span className="ml-auto flex gap-1">
        {canEdit && <Button variant="ghost" onClick={() => setEditing(true)}>Edit</Button>}
        {canDelete && <ActionButton variant="ghost" action={() => deleteVehicle(v.id)} confirmText={`Delete ${v.name}?`}>Delete</ActionButton>}
      </span>
    </li>
  );
}

export function VehicleManager({ destId, vehicles, canCreate, canEdit, canDelete }: { destId: string; vehicles: VehicleRow[] } & Perms) {
  // The photo box keeps its own state: a new key clears it after a vehicle is added (the form reset can't).
  const [added, setAdded] = useState(0);
  const [state, action] = useActionState(async (p: FormState, fd: FormData) => {
    const r = await saveVehicle(destId, null, p, fd);
    if (r?.ok) setAdded((n) => n + 1);
    return r;
  }, undefined);
  return (
    <Card>
      <div className="px-5 pb-3 pt-5">
        <h2 className="font-semibold">Vehicles</h2>
        <p className="mt-0.5 text-muted">Vehicle types your cab suppliers offer here. Seats decide which vehicle fits a group.</p>
      </div>
      <ul>
        {vehicles.map((v) => <VehicleItem key={JSON.stringify(v)} destId={destId} v={v} canEdit={canEdit} canDelete={canDelete} />)}
        {vehicles.length === 0 && <li className="border-t border-border px-5 py-4 text-muted">No vehicles yet.</li>}
      </ul>
      {canCreate && (
        <ActionForm action={action} state={state} resetOnSuccess className="flex flex-wrap items-start gap-2 border-t border-border bg-background/50 px-5 py-3">
          <VehicleFields photoKey={added} />
          <SubmitButton variant="secondary" pendingText="Adding…">Add vehicle</SubmitButton>
          <InlineError state={state} />
        </ActionForm>
      )}
    </Card>
  );
}

// ---------------- Routes

export type RouteRow = {
  id: string; name: string; kind: string; fromCityId: string; toCityId: string; km: number | null; hours: number | null; active: boolean;
};

function RouteFields({ r, cities }: { r?: RouteRow; cities: Option[] }) {
  return (
    <>
      <Input name="name" defaultValue={r?.name} placeholder="Route, e.g. Srinagar Airport → Houseboat" required className="w-72" aria-label="Route name" />
      <Select name="kind" defaultValue={r?.kind ?? "transfer"} className="w-auto" aria-label="Route type">
        {ROUTE_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
      </Select>
      <Select name="fromCityId" defaultValue={r?.fromCityId ?? ""} className="w-40" aria-label="From city">
        <option value="">From city…</option>
        {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </Select>
      <Select name="toCityId" defaultValue={r?.toCityId ?? ""} className="w-40" aria-label="To city">
        <option value="">To city…</option>
        {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </Select>
      <Input name="km" inputMode="decimal" defaultValue={r?.km ?? ""} placeholder="Km" className="w-20" aria-label="Approx. km" />
      <Input name="hours" inputMode="decimal" defaultValue={r?.hours ?? ""} placeholder="Hours" className="w-20" aria-label="Approx. hours" />
    </>
  );
}

function RouteItem({ destId, r, cities, canEdit, canDelete }: { destId: string; r: RouteRow; cities: Option[]; canEdit: boolean; canDelete: boolean }) {
  const [editing, setEditing] = useState(false);
  const [state, action] = useActionState(async (p: FormState, fd: FormData) => {
    const res = await saveRoute(destId, r.id, p, fd);
    if (res?.ok) setEditing(false);
    return res;
  }, undefined);
  const city = (id: string) => cities.find((c) => c.id === id)?.name;

  if (editing)
    return (
      <li className="border-t border-border px-5 py-3">
        <ActionForm action={action} state={state} className="flex flex-wrap items-start gap-2">
          <RouteFields r={r} cities={cities} />
          <label className="flex h-9 items-center gap-1.5 text-muted">
            <input type="checkbox" name="active" defaultChecked={r.active} className="accent-brand" /> Active
          </label>
          <SubmitButton>Save</SubmitButton>
          <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
          <InlineError state={state} />
        </ActionForm>
      </li>
    );

  const kind = ROUTE_KINDS.find((k) => k.key === r.kind)?.label;
  const cityText = [city(r.fromCityId), city(r.toCityId)].filter(Boolean).join(" → ");
  return (
    <li className={cx("flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border px-5 py-2.5", !r.active && "text-muted")}>
      <span className="font-medium">{r.name}</span>
      <Badge tone="teal">{kind}</Badge>
      {!r.active && <Badge>Inactive</Badge>}
      <span className="text-xs text-muted">
        {[cityText, r.km !== null && `${r.km} km`, r.hours !== null && `${r.hours} h`].filter(Boolean).join(" · ")}
      </span>
      <span className="ml-auto flex gap-1">
        {canEdit && <Button variant="ghost" onClick={() => setEditing(true)}>Edit</Button>}
        {canDelete && <ActionButton variant="ghost" action={() => deleteRoute(r.id)} confirmText={`Delete route ${r.name}?`}>Delete</ActionButton>}
      </span>
    </li>
  );
}

export function RouteManager({ destId, routes, cities, canCreate, canEdit, canDelete }: { destId: string; routes: RouteRow[]; cities: Option[] } & Perms) {
  const [state, action] = useActionState(saveRoute.bind(null, destId, null), undefined);
  return (
    <Card>
      <div className="px-5 pb-3 pt-5">
        <h2 className="font-semibold">Routes and transfers</h2>
        <p className="mt-0.5 text-muted">Named trips (airport transfers, sightseeing loops…) a day can use for its cab.</p>
      </div>
      <ul>
        {routes.map((r) => <RouteItem key={JSON.stringify(r)} destId={destId} r={r} cities={cities} canEdit={canEdit} canDelete={canDelete} />)}
        {routes.length === 0 && <li className="border-t border-border px-5 py-4 text-muted">No routes yet. Not needed if suppliers only charge per day.</li>}
      </ul>
      {canCreate && (
        <ActionForm action={action} state={state} resetOnSuccess className="flex flex-wrap items-start gap-2 border-t border-border bg-background/50 px-5 py-3">
          <RouteFields cities={cities} />
          <SubmitButton variant="secondary" pendingText="Adding…">Add route</SubmitButton>
          <InlineError state={state} />
        </ActionForm>
      )}
    </Card>
  );
}
