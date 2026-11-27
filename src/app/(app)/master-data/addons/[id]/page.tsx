import Link from "next/link";
import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { ADDON_KINDS } from "@/lib/master";
import { AddOn } from "@/models/AddOn";
import { Destination } from "@/models/Destination";
import { Alert, Badge, PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/action-button";
import { AddOnForm } from "../addon-form";
import { setAddOnActive } from "../actions";

export const metadata = { title: "Add-on" };

export default async function AddOnPage({ params, searchParams }: PageProps<"/master-data/addons/[id]">) {
  const me = await requirePermission("masterData");
  const { id } = await params;
  const { created } = await searchParams;
  if (!mongoose.isValidObjectId(id)) notFound();
  await dbConnect();
  const a = await AddOn.findById(id).lean();
  if (!a) notFound();

  const dests = await Destination.find({ active: true }).sort({ type: 1, name: 1 }).select("name").lean();
  const dest = dests.find((d) => String(d._id) === String(a.destinationId));
  const canEdit = can(me.role.permissions, "masterData", "edit");

  return (
    <div className="max-w-6xl">
      <Link href="/master-data/addons" className="text-muted hover:text-foreground">← Add-ons & visa</Link>
      <div className="mt-2">
        <PageHeader
          title={a.name}
          subtitle={[ADDON_KINDS.find((k) => k.key === a.kind)?.label, dest?.name ?? "All destinations"].join(" · ")}
          actions={
            <>
              {!a.active && <Badge>Inactive</Badge>}
              {canEdit && (
                <ActionButton
                  variant={a.active ? "danger" : "primary"}
                  action={setAddOnActive.bind(null, id, !a.active)}
                  confirmText={a.active ? `Deactivate ${a.name}? It won't be offered in new itineraries.` : undefined}
                >
                  {a.active ? "Deactivate" : "Activate"}
                </ActionButton>
              )}
            </>
          }
        />
      </div>
      {created && <div className="mb-4"><Alert tone="success">Add-on created.</Alert></div>}

      <AddOnForm
        readOnly={!canEdit}
        destinations={dests.map((d) => ({ id: String(d._id), name: d.name }))}
        addOn={{
          id, name: a.name, kind: a.kind, destinationId: a.destinationId ? String(a.destinationId) : "",
          description: a.description ?? "", processingDays: a.processingDays ?? null, documents: a.documents, notes: a.notes ?? "",
        }}
      />
    </div>
  );
}
