import Link from "next/link";
import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { destinationOptions } from "@/lib/master-queries";
import { Activity } from "@/models/Activity";
import { Destination } from "@/models/Destination";
import { Alert, Badge, PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/action-button";
import { ActivityForm } from "../activity-form";
import { setActivityActive } from "../actions";

export const metadata = { title: "Activity" };

export default async function ActivityPage({ params, searchParams }: PageProps<"/master-data/activities/[id]">) {
  const me = await requirePermission("masterData");
  const { id } = await params;
  const { created } = await searchParams;
  if (!mongoose.isValidObjectId(id)) notFound();
  await dbConnect();
  const a = await Activity.findById(id).lean();
  if (!a) notFound();

  const [destinations, dest] = await Promise.all([destinationOptions(), Destination.findById(a.destinationId).select("name").lean()]);
  const canEdit = can(me.role.permissions, "masterData", "edit");
  const cityName = destinations.flatMap((d) => d.cities).find((c) => c.id === String(a.cityId))?.name;

  return (
    <div className="max-w-6xl">
      <Link href="/master-data/activities" className="text-muted hover:text-foreground">← Activities</Link>
      <div className="mt-2">
        <PageHeader
          title={a.name}
          subtitle={[cityName, dest?.name, a.category, a.duration].filter(Boolean).join(" · ")}
          actions={
            <>
              {!a.active && <Badge>Inactive</Badge>}
              {canEdit && (
                <ActionButton
                  variant={a.active ? "danger" : "primary"}
                  action={setActivityActive.bind(null, id, !a.active)}
                  confirmText={a.active ? `Deactivate ${a.name}? It won't be offered in new itineraries.` : undefined}
                >
                  {a.active ? "Deactivate" : "Activate"}
                </ActionButton>
              )}
            </>
          }
        />
      </div>
      {created && <div className="mb-4"><Alert tone="success">Activity created.</Alert></div>}

      <ActivityForm
        readOnly={!canEdit}
        destinations={destinations}
        activity={{
          id, name: a.name, destinationId: String(a.destinationId), cityId: String(a.cityId), category: a.category,
          duration: a.duration ?? "", description: a.description ?? "", images: a.images, notes: a.notes ?? "",
        }}
      />
    </div>
  );
}
