import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { Destination } from "@/models/Destination";
import { Card, PageHeader, buttonClass } from "@/components/ui";
import { SHEETS } from "@/lib/master-sheet/spec";
import { ImportPanel } from "./import-panel";

export const metadata = { title: "Import / export" };

export default async function MasterImportPage() {
  const me = await requirePermission("masterData");
  const p = me.role.permissions;
  const canExport = can(p, "masterData", "export");
  const canImport = can(p, "masterData", "create") || can(p, "masterData", "edit");
  await dbConnect();
  const dests = await Destination.find().select("name active").sort({ name: 1 }).lean();
  const tabs = SHEETS.map((s) => s.name);

  return (
    <>
      <PageHeader
        title="Import / export"
        subtitle="One Excel sheet for the whole team: download it, fill or change rows, upload it. The CRM checks every row and shows what will change before anything is saved."
      />
      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <Card className="space-y-4 p-5">
          <div>
            <h2 className="font-semibold">1. Download the master sheet</h2>
            <p className="mt-1 text-muted">
              Always start from a fresh download: it has today&apos;s data, dropdowns and a &quot;How to fill&quot; tab. Tabs: {tabs.join(", ")}.
            </p>
          </div>
          {canExport ? (
            <form action="/master-data/import/sheet" method="get" className="flex flex-wrap items-center gap-2">
              <select name="destination" defaultValue="" aria-label="Destination"
                className="h-9 rounded-md border border-border bg-surface px-3 pr-8 outline-none focus:border-brand">
                <option value="">All destinations</option>
                {dests.map((d) => (
                  <option key={String(d._id)} value={String(d._id)}>{d.name}{d.active === false ? " (inactive)" : ""}</option>
                ))}
              </select>
              <button type="submit" className={buttonClass("primary")}>Download sheet</button>
            </form>
          ) : (
            <p className="text-muted">Your role can&apos;t download master data{canImport ? "; you can still get a blank sheet below." : "."}</p>
          )}
          {(canExport || canImport) && (
            <p className="text-sm">
              <a href="/master-data/import/sheet?empty=1" className="text-brand hover:underline">Blank sheet</a>
              <span className="text-muted"> (headers and dropdowns only, e.g. for a supplier to fill)</span>
            </p>
          )}
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            <li>A row updates the record with the same name; a new name adds one. Removing a row deletes nothing.</li>
            <li>Blank cells leave existing values as they are. To hide something, set Active to No.</li>
            <li>Day plans, packages, routes and add-ons stay in the app. No prices: those are typed into each quote.</li>
          </ul>
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold">2. Upload it</h2>
          {canImport ? <ImportPanel /> : <p className="mt-1 text-muted">Your role can view master data but not change it.</p>}
        </Card>
      </div>
    </>
  );
}
