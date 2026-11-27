"use client";
import { useActionState, useState } from "react";
import { saveHotel } from "./actions";
import { Alert, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { ActionForm } from "@/components/action-form";
import { PhotoField } from "@/components/photo-field";
import { DEFAULT_ROOM_TYPES, HOTEL_CATEGORIES } from "@/lib/master";

export type HotelData = {
  id: string | null;
  name: string;
  destinationId: string;
  cityId: string;
  category: string;
  stars: number;
  address: string;
  phone: string;
  email: string;
  checkIn: string;
  checkOut: string;
  roomTypes: string[];
  amenities: string[];
  images: string[];
  notes: string;
};

export type DestOption = { id: string; name: string; cities: { id: string; name: string }[] };

export function HotelForm({ hotel, destinations, readOnly }: { hotel: HotelData; destinations: DestOption[]; readOnly?: boolean }) {
  const [state, action] = useActionState(saveHotel.bind(null, hotel.id), undefined);
  const [destId, setDestId] = useState(hotel.destinationId);
  const cities = destinations.find((d) => d.id === destId)?.cities ?? [];

  return (
    <Card className="p-6">
      <ActionForm action={action} state={state} className="space-y-5">
        {state?.error && <Alert>{state.error}</Alert>}
        {state?.ok && <Alert tone="success">{state.message}</Alert>}
        <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2 lg:col-span-1">
            <Field label="Hotel name" required><Input name="name" defaultValue={hotel.name} required /></Field>
          </div>
          <Field label="Destination" required>
            <Select value={destId} onChange={(e) => setDestId(e.target.value)} required>
              <option value="" disabled>Choose…</option>
              {destinations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
          </Field>
          <Field label="City" required>
            <Select name="cityId" defaultValue={hotel.cityId} key={destId} required>
              <option value="">{destId ? "Choose a city…" : "Choose a destination first"}</option>
              {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Category" required>
            <Select name="category" defaultValue={hotel.category || "Deluxe"}>
              {HOTEL_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label="Star rating">
            <Select name="stars" defaultValue={String(hotel.stars)}>
              {[0, 1, 2, 3, 4, 5, 6, 7].map((s) => <option key={s} value={s}>{s === 0 ? "Unrated" : `${s} star`}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Check-in"><Input name="checkIn" type="time" defaultValue={hotel.checkIn} /></Field>
            <Field label="Check-out"><Input name="checkOut" type="time" defaultValue={hotel.checkOut} /></Field>
          </div>
          <Field label="Reservations phone"><Input name="phone" type="tel" defaultValue={hotel.phone} /></Field>
          <Field label="Reservations email"><Input name="email" type="email" defaultValue={hotel.email} /></Field>
          <div className="sm:col-span-2 lg:col-span-3">
            <Field label="Address"><Input name="address" defaultValue={hotel.address} /></Field>
          </div>
          <Field label="Room types" required hint="One per line. Sales picks one for each night of a quote.">
            <Textarea name="roomTypes" rows={5} defaultValue={(hotel.roomTypes.length ? hotel.roomTypes : DEFAULT_ROOM_TYPES).join("\n")} />
          </Field>
          <Field label="Amenities" hint="One per line or comma-separated">
            <Textarea name="amenities" rows={5} defaultValue={hotel.amenities.join("\n")} placeholder={"Wi-Fi\nRestaurant\nRoom heater"} />
          </Field>
          <div className="sm:col-span-2 lg:col-span-3">
            <PhotoField label="Photos" name="images" defaultValue={hotel.images} disabled={readOnly}
              hint="Shown in the photo PDF styles (hotel table and day pages). Up to 20." />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <Field label="Internal notes" hint="Not shown to clients"><Textarea name="notes" rows={2} defaultValue={hotel.notes} /></Field>
          </div>
        </fieldset>
        {!readOnly && <SubmitButton>{hotel.id ? "Save hotel" : "Create hotel"}</SubmitButton>}
      </ActionForm>
    </Card>
  );
}
