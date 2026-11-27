import Link from "next/link";
import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { packageOptions, toStructure } from "@/lib/packages";
import { Package } from "@/models/Package";
import { Destination } from "@/models/Destination";
import { Alert, Badge, PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/action-button";
import { PackageEditor } from "../package-editor";
import { duplicatePackage, setPackageActive } from "../actions";

export const metadata = { title: "Package" };

export default async function PackagePage({ params, searchParams }: PageProps<"/packages/[id]">) {
  const me = await requirePermission("packages");
  const { id } = await params;
  const { created, copied } = await searchParams;
  if (!mongoose.isValidObjectId(id)) notFound();
  await dbConnect();
  const p = await Package.findById(id).lean();
  if (!p) notFound();
  const [dest, options] = await Promise.all([
    Destination.findById(p.destinationId).select("name").lean(),
    packageOptions(String(p.destinationId)),
  ]);
  const perms = me.role.permissions;
  const canEdit = can(perms, "packages", "edit");

  return (
    <div className="max-w-5xl">
      <Link href="/packages" className="text-muted hover:text-foreground">← Packages</Link>
      <div className="mt-2">
        <PageHeader
          title={p.name}
          subtitle={dest?.name}
          actions={
            <>
              {!p.active && <Badge>Inactive</Badge>}
              {can(perms, "packages", "create") && (
                <ActionButton action={duplicatePackage.bind(null, id)}>Duplicate</ActionButton>
              )}
              {canEdit && (
                <ActionButton
                  variant={p.active ? "danger" : "primary"}
                  action={setPackageActive.bind(null, id, !p.active)}
                  confirmText={p.active ? `Deactivate ${p.name}? It won't be offered for new itineraries.` : undefined}
                >
                  {p.active ? "Deactivate" : "Activate"}
                </ActionButton>
              )}
            </>
          }
        />
      </div>
      {created && <div className="mb-4"><Alert tone="success">Package created.</Alert></div>}
      {copied && <div className="mb-4"><Alert tone="success">This is a copy (inactive). Rename it, make your changes, then activate it.</Alert></div>}
      <PackageEditor
        readOnly={!canEdit}
        destinationId={String(p.destinationId)}
        destinationName={dest?.name ?? ""}
        info={{
          id, name: p.name, description: p.description ?? "", coverImage: p.coverImage ?? "",
          inclusions: p.inclusions, exclusions: p.exclusions, notes: p.notes ?? "",
        }}
        initial={toStructure(p)}
        options={options}
      />
    </div>
  );
}
