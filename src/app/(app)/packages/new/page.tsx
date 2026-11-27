import Link from "next/link";
import mongoose from "mongoose";
import { requirePermission } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { str } from "@/lib/format";
import { packageOptions } from "@/lib/packages";
import { Destination } from "@/models/Destination";
import { Button, Card, Field, PageHeader, Select } from "@/components/ui";
import { PackageEditor } from "../package-editor";

export const metadata = { title: "Add package" };

export default async function NewPackagePage({ searchParams }: PageProps<"/packages/new">) {
  await requirePermission("packages", "create");
  const destId = str((await searchParams).destination);
  await dbConnect();
  const dest = mongoose.isValidObjectId(destId) ? await Destination.findOne({ _id: destId, active: true }).select("name").lean() : null;

  if (!dest) {
    const dests = await Destination.find({ active: true }).sort({ type: 1, name: 1 }).select("name").lean();
    return (
      <div className="max-w-xl">
        <Link href="/packages" className="text-muted hover:text-foreground">← Packages</Link>
        <div className="mt-2"><PageHeader title="Add package" subtitle="Choose the destination first. It can't be changed later." /></div>
        <Card className="p-6">
          <form className="flex flex-wrap items-end gap-3">
            <div className="min-w-60 flex-1">
              <Field label="Destination" required>
                <Select name="destination" defaultValue="" required>
                  <option value="" disabled>Choose…</option>
                  {dests.map((d) => <option key={String(d._id)} value={String(d._id)}>{d.name}</option>)}
                </Select>
              </Field>
            </div>
            <Button>Continue</Button>
          </form>
        </Card>
      </div>
    );
  }

  const options = await packageOptions(destId);
  return (
    <div className="max-w-5xl">
      <Link href="/packages" className="text-muted hover:text-foreground">← Packages</Link>
      <div className="mt-2"><PageHeader title="Add package" subtitle={dest.name} /></div>
      <PackageEditor
        destinationId={destId}
        destinationName={dest.name}
        info={{ id: null, name: "", description: "", coverImage: "", inclusions: [], exclusions: [], notes: "" }}
        initial={{ tiers: [], days: [], addOnIds: [] }}
        options={options}
      />
    </div>
  );
}
