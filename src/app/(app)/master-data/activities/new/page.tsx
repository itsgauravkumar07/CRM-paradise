import Link from "next/link";
import mongoose from "mongoose";
import { requirePermission } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { str } from "@/lib/format";
import { destinationOptions } from "@/lib/master-queries";
import { PageHeader } from "@/components/ui";
import { ActivityForm } from "../activity-form";

export const metadata = { title: "Add activity" };

export default async function NewActivityPage({ searchParams }: PageProps<"/master-data/activities/new">) {
  await requirePermission("masterData", "create");
  const dest = str((await searchParams).destination);
  await dbConnect();
  const destinations = await destinationOptions();
  return (
    <div className="max-w-5xl">
      <Link href="/master-data/activities" className="text-muted hover:text-foreground">← Activities</Link>
      <div className="mt-2"><PageHeader title="Add activity" subtitle="Name, city and description. Prices are typed into each quote." /></div>
      <ActivityForm
        destinations={destinations}
        activity={{
          id: null, name: "", destinationId: mongoose.isValidObjectId(dest) ? dest : "", cityId: "", category: "Sightseeing",
          duration: "", description: "", images: [], notes: "",
        }}
      />
    </div>
  );
}
