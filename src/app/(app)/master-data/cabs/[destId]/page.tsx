import Link from "next/link";
import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { Destination } from "@/models/Destination";
import { City } from "@/models/City";
import { Vehicle } from "@/models/Vehicle";
import { CabRoute } from "@/models/CabRoute";
import { PageHeader } from "@/components/ui";
import { RouteManager, VehicleManager } from "../cab-panels";

export const metadata = { title: "Cabs" };

const str = (v: unknown) => (v ? String(v) : "");

export default async function DestinationCabsPage({ params }: PageProps<"/master-data/cabs/[destId]">) {
  const me = await requirePermission("masterData");
  const { destId } = await params;
  if (!mongoose.isValidObjectId(destId)) notFound();
  await dbConnect();
  const d = await Destination.findById(destId).select("name").lean();
  if (!d) notFound();

  const [cities, vehicles, routes] = await Promise.all([
    City.find({ destinationId: destId, active: true }).sort({ name: 1 }).select("name").lean(),
    Vehicle.find({ destinationId: destId }).sort({ active: -1, capacity: 1, name: 1 }).lean(),
    CabRoute.find({ destinationId: destId }).sort({ active: -1, name: 1 }).lean(),
  ]);
  const p = me.role.permissions;
  const perms = { canCreate: can(p, "masterData", "create"), canEdit: can(p, "masterData", "edit"), canDelete: can(p, "masterData", "delete") };

  return (
    <div className="max-w-6xl">
      <Link href="/master-data/cabs" className="text-muted hover:text-foreground">← Cabs</Link>
      <div className="mt-2">
        <PageHeader title={`Cabs in ${d.name}`} subtitle="Vehicles offered in quotes, and named routes for transfer days" />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <VehicleManager
          destId={destId}
          vehicles={vehicles.map((v) => ({
            id: String(v._id), name: v.name, capacity: v.capacity, luggage: v.luggage ?? null, ac: !!v.ac, notes: v.notes ?? "", image: v.image ?? "", active: v.active,
          }))}
          {...perms}
        />
        <RouteManager
          destId={destId}
          cities={cities.map((c) => ({ id: String(c._id), name: c.name }))}
          routes={routes.map((r) => ({
            id: String(r._id), name: r.name, kind: r.kind ?? "transfer", fromCityId: str(r.fromCityId), toCityId: str(r.toCityId),
            km: r.km ?? null, hours: r.hours ?? null, active: r.active,
          }))}
          {...perms}
        />
      </div>
    </div>
  );
}
