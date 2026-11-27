import Link from "next/link";
import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { dayPlanOptions } from "@/lib/master-queries";
import type { DayPlanCab } from "@/lib/master";
import { DayPlan } from "@/models/DayPlan";
import { Alert, Badge, PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/action-button";
import { DayPlanForm } from "../day-plan-form";
import { setDayPlanActive } from "../actions";

export const metadata = { title: "Day plan" };

export default async function DayPlanPage({ params, searchParams }: PageProps<"/master-data/day-plans/[id]">) {
  const me = await requirePermission("masterData");
  const { id } = await params;
  const { created } = await searchParams;
  if (!mongoose.isValidObjectId(id)) notFound();
  await dbConnect();
  const p = await DayPlan.findById(id).lean();
  if (!p) notFound();
  const destinations = await dayPlanOptions();
  const canEdit = can(me.role.permissions, "masterData", "edit");
  const dest = destinations.find((d) => d.id === String(p.destinationId));

  return (
    <div className="max-w-5xl">
      <Link href="/master-data/day-plans" className="text-muted hover:text-foreground">← Day plans</Link>
      <div className="mt-2">
        <PageHeader
          title={p.title}
          subtitle={dest?.name ?? "Inactive destination"}
          actions={
            <>
              {!p.active && <Badge>Inactive</Badge>}
              {canEdit && (
                <ActionButton
                  variant={p.active ? "danger" : "primary"}
                  action={setDayPlanActive.bind(null, id, !p.active)}
                  confirmText={p.active ? `Deactivate ${p.title}? It won't be offered in new itineraries.` : undefined}
                >
                  {p.active ? "Deactivate" : "Activate"}
                </ActionButton>
              )}
            </>
          }
        />
      </div>
      {created && <div className="mb-4"><Alert tone="success">Day plan created.</Alert></div>}
      <DayPlanForm
        readOnly={!canEdit}
        destinations={destinations}
        plan={{
          id, title: p.title, destinationId: String(p.destinationId), cityId: String(p.cityId),
          overnightCityId: p.overnightCityId ? String(p.overnightCityId) : "", cab: (p.cab ?? "day") as DayPlanCab,
          cabRouteId: p.cabRouteId ? String(p.cabRouteId) : "", activityIds: p.activityIds.map(String),
          description: p.description ?? "", notes: p.notes ?? "",
        }}
      />
    </div>
  );
}
