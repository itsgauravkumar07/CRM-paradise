import Link from "next/link";
import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { str } from "@/lib/format";
import { destinationOptions } from "@/lib/master-queries";
import { Hotel } from "@/models/Hotel";
import { Destination } from "@/models/Destination";
import { Alert, Badge, PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/action-button";
import { HotelForm } from "../hotel-form";
import { setHotelActive } from "../actions";

export const metadata = { title: "Hotel" };

export default async function HotelPage({ params, searchParams }: PageProps<"/master-data/hotels/[id]">) {
  const me = await requirePermission("masterData");
  const { id } = await params;
  const sp = await searchParams;
  const created = str(sp.created);
  if (!mongoose.isValidObjectId(id)) notFound();
  await dbConnect();
  const h = await Hotel.findById(id).lean();
  if (!h) notFound();

  const [destinations, dest] = await Promise.all([destinationOptions(), Destination.findById(h.destinationId).select("name").lean()]);
  const canEdit = can(me.role.permissions, "masterData", "edit");
  const cityName = destinations.flatMap((d) => d.cities).find((c) => c.id === String(h.cityId))?.name;

  return (
    <div className="max-w-6xl">
      <Link href="/master-data/hotels" className="text-muted hover:text-foreground">← Hotels</Link>
      <div className="mt-2">
        <PageHeader
          title={h.name}
          subtitle={[cityName, dest?.name, h.category, h.stars ? `${h.stars} star` : null].filter(Boolean).join(" · ")}
          actions={
            <>
              {!h.active && <Badge>Inactive</Badge>}
              {canEdit && (
                <ActionButton
                  variant={h.active ? "danger" : "primary"}
                  action={setHotelActive.bind(null, id, !h.active)}
                  confirmText={h.active ? `Deactivate ${h.name}? It won't be offered in new itineraries.` : undefined}
                >
                  {h.active ? "Deactivate" : "Activate"}
                </ActionButton>
              )}
            </>
          }
        />
      </div>
      {created && <div className="mb-4"><Alert tone="success">Hotel created.</Alert></div>}

      <div className="space-y-5">
        <HotelForm
          readOnly={!canEdit}
          destinations={destinations}
          hotel={{
            id,
            name: h.name,
            destinationId: String(h.destinationId),
            cityId: String(h.cityId),
            category: h.category,
            stars: h.stars ?? 0,
            address: h.address ?? "",
            phone: h.phone ?? "",
            email: h.email ?? "",
            checkIn: h.checkIn ?? "12:00",
            checkOut: h.checkOut ?? "11:00",
            roomTypes: h.roomTypes,
            amenities: h.amenities,
            images: h.images,
            notes: h.notes ?? "",
          }}
        />
      </div>
    </div>
  );
}
