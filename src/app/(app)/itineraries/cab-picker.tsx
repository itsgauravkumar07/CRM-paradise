"use client";
import { useState } from "react";
import { Button, Input, Select, cx } from "@/components/ui";
import { newVehicleId } from "@/lib/itinerary-shape";

type Vehicle = { id: string; name: string; capacity: number; active: boolean };
const MAX_CARS = 6;
const TYPE_VEHICLE = "__type";

/** Cars of this type needed to seat everyone. */
export const carsNeeded = (capacity: number, travellers: number) => Math.min(MAX_CARS, Math.max(1, Math.ceil(travellers / Math.max(1, capacity))));

const carLabel = (v: Vehicle, n: number) => (n > 1 ? `${n} cars: ${v.name} (${v.capacity * n} seats in total)` : `${v.name} (${v.capacity} seats)`);

/**
 * One dropdown for the cab: each option already includes how many cars it takes to seat the group
 * ("2 cars: Innova (14 seats in total)"), so sales never sets a count. "Change number of cars" is there for
 * luggage / comfort cases. `sameAsTrip` adds an empty first option (per-day cab: use the trip's cab).
 */
export function CabPicker({ vehicles, vehicleId, count, travellers, onChange, sameAsTrip, label }: {
  vehicles: Vehicle[];
  vehicleId: string;
  count: number;
  travellers: number;
  onChange: (vehicleId: string, count: number) => void;
  sameAsTrip?: string;
  label: string;
}) {
  const [showCount, setShowCount] = useState(false);
  const [typing, setTyping] = useState(false);
  const [name, setName] = useState("");
  const [seatsText, setSeatsText] = useState("");
  const typedSeats = Number(seatsText);
  const canAdd = name.trim().length >= 2 && Number.isInteger(typedSeats) && typedSeats >= 1 && typedSeats <= 60;
  const addTyped = () => {
    if (!canAdd) return;
    const same = vehicles.find((x) => x.name.replace(/ \(new\)$/, "").toLowerCase() === name.trim().replace(/\s+/g, " ").toLowerCase());
    if (same) onChange(same.id, carsNeeded(same.capacity, travellers));
    else onChange(newVehicleId(name, typedSeats), carsNeeded(typedSeats, travellers));
    setTyping(false);
    setName("");
    setSeatsText("");
  };
  const v = vehicles.find((x) => x.id === vehicleId);
  const n = Math.max(1, count || 1);
  const seats = v ? v.capacity * n : 0;
  const list = vehicles.filter((x) => x.active || x.id === vehicleId);

  if (typing)
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={name} onChange={(e) => setName(e.target.value)} placeholder="Vehicle, e.g. Tempo Traveller" maxLength={60} autoFocus
          className="w-auto min-w-56 flex-1" aria-label={`${label}: vehicle name`}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTyped(); } if (e.key === "Escape") setTyping(false); }}
        />
        <Input
          value={seatsText} onChange={(e) => setSeatsText(e.target.value.replace(/\D/g, ""))} placeholder="Seats" inputMode="numeric" maxLength={2}
          className="w-20" aria-label={`${label}: seats (without driver)`}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTyped(); } }}
        />
        <Button type="button" variant="secondary" onClick={addTyped} disabled={!canAdd}>OK</Button>
        <Button type="button" variant="ghost" onClick={() => setTyping(false)}>Cancel</Button>
        <p className="w-full text-xs text-muted">Seats without the driver. Saving the quote adds this vehicle to the destination&apos;s list.</p>
      </div>
    );

  return (
    <div className="space-y-1.5">
      <Select
        value={vehicleId}
        onChange={(e) => {
          if (e.target.value === TYPE_VEHICLE) return setTyping(true);
          const nv = vehicles.find((x) => x.id === e.target.value);
          onChange(e.target.value, nv ? carsNeeded(nv.capacity, travellers) : 0);
        }}
        className="w-auto min-w-64 max-w-full"
        aria-label={label}
      >
        {sameAsTrip !== undefined ? <option value="">{sameAsTrip}</option> : <option value="">{list.length ? "Choose a car…" : "No saved vehicles yet: type one below"}</option>}
        {list.map((x) => (
          <option key={x.id} value={x.id}>{carLabel(x, x.id === vehicleId ? n : carsNeeded(x.capacity, travellers))}</option>
        ))}
        <option value={TYPE_VEHICLE}>+ Other vehicle (type it)…</option>
      </Select>

      {v && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          {seats >= travellers ? (
            <span className="text-emerald-700">✓ {seats} seats for {travellers} traveller{travellers === 1 ? "" : "s"}</span>
          ) : (
            <span className="font-medium text-red-700">Only {seats} seats for {travellers} travellers: choose a bigger car or more cars</span>
          )}
          {showCount || n > carsNeeded(v.capacity, travellers) || seats < travellers ? (
            <label className="flex items-center gap-2 text-muted">
              Number of cars
              <Select value={n} onChange={(e) => onChange(vehicleId, Number(e.target.value))} className={cx("h-8 w-16")} aria-label={`${label}: number of cars`}>
                {Array.from({ length: MAX_CARS }, (_, k) => k + 1).map((k) => <option key={k} value={k}>{k}</option>)}
              </Select>
            </label>
          ) : (
            <button type="button" className="text-brand hover:underline" onClick={() => setShowCount(true)}>Need more cars (luggage, comfort)?</button>
          )}
        </p>
      )}
    </div>
  );
}
