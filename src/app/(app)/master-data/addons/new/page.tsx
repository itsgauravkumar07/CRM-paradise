import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { Destination } from "@/models/Destination";
import { PageHeader } from "@/components/ui";
import { AddOnForm } from "../addon-form";

export const metadata = { title: "Add add-on" };

export default async function NewAddOnPage() {
  await requirePermission("masterData", "create");
  await dbConnect();
  const dests = await Destination.find({ active: true }).sort({ type: 1, name: 1 }).select("name").lean();
  return (
    <div className="max-w-5xl">
      <Link href="/master-data/addons" className="text-muted hover:text-foreground">← Add-ons & visa</Link>
      <div className="mt-2"><PageHeader title="Add add-on" subtitle="Visa, insurance, permits and other extras. Prices are typed into each quote." /></div>
      <AddOnForm
        destinations={dests.map((d) => ({ id: String(d._id), name: d.name }))}
        addOn={{ id: null, name: "", kind: "visa", destinationId: "", description: "", processingDays: null, documents: [], notes: "" }}
      />
    </div>
  );
}
