import Link from "next/link";
import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { Destination } from "@/models/Destination";
import { City } from "@/models/City";
import { Hotel } from "@/models/Hotel";
import { Alert, Badge, PageHeader, buttonClass } from "@/components/ui";
import { ActionButton } from "@/components/action-button";
import { CityManager, DestinationForm } from "../destination-forms";
import { setDestinationActive } from "../actions";

export const metadata = { title: "Destination" };

export default async function DestinationPage({ params, searchParams }: PageProps<"/master-data/destinations/[id]">) {
  const me = await requirePermission("masterData");
  const { id } = await params;
  const { created } = await searchParams;
  if (!mongoose.isValidObjectId(id)) notFound();
  await dbConnect();
  const d = await Destination.findById(id).lean();
  if (!d) notFound();

  const [cities, hotelCounts] = await Promise.all([
    City.find({ destinationId: id }).sort({ name: 1 }).lean(),
    Hotel.aggregate<{ _id: unknown; n: number }>([{ $match: { destinationId: d._id } }, { $group: { _id: "$cityId", n: { $sum: 1 } } }]),
  ]);
  const hotelsByCity = new Map(hotelCounts.map((h) => [String(h._id), h.n]));
  const totalHotels = hotelCounts.reduce((s, h) => s + h.n, 0);
  const p = me.role.permissions;
  const canEdit = can(p, "masterData", "edit");

  return (
    <div className="max-w-4xl">
      <Link href="/master-data/destinations" className="text-muted hover:text-foreground">← Destinations</Link>
      <div className="mt-2">
        <PageHeader
          title={d.name}
          subtitle={`${d.type === "domestic" ? "Domestic" : "International"} · ${d.country} · ${d.currency}`}
          actions={
            <>
              {!d.active && <Badge>Inactive</Badge>}
              <Link href={`/master-data/hotels?destination=${id}`} className={buttonClass("secondary")}>
                Hotels ({totalHotels})
              </Link>
              {canEdit && (
                <ActionButton
                  variant={d.active ? "danger" : "primary"}
                  action={setDestinationActive.bind(null, id, !d.active)}
                  confirmText={d.active ? `Deactivate ${d.name}? It won't be offered in new itineraries.` : undefined}
                >
                  {d.active ? "Deactivate" : "Activate"}
                </ActionButton>
              )}
            </>
          }
        />
      </div>
      {created && <div className="mb-4"><Alert tone="success">Destination created. Add its cities below.</Alert></div>}

      <div className="space-y-5">
        <DestinationForm
          readOnly={!canEdit}
          dest={{ id, name: d.name, type: d.type, country: d.country, currency: d.currency ?? "INR", description: d.description ?? "", coverImage: d.coverImage ?? "", images: d.images ?? [] }}
        />
        <CityManager
          destId={id}
          cities={cities.map((c) => ({ id: String(c._id), name: c.name, codes: c.codes ?? "", hotels: hotelsByCity.get(String(c._id)) ?? 0 }))}
          canCreate={can(p, "masterData", "create")}
          canEdit={canEdit}
          canDelete={can(p, "masterData", "delete")}
        />
      </div>
    </div>
  );
}
