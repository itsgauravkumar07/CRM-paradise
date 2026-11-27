import Link from "next/link";
import mongoose from "mongoose";
import { requirePermission } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { str } from "@/lib/format";
import { dayString, todayUTC } from "@/lib/master";
import { builderOptions } from "@/lib/itineraries";
import { Destination } from "@/models/Destination";
import { Package } from "@/models/Package";
import { NewTripWizard } from "./new-trip-wizard";

export const metadata = { title: "New itinerary" };

/**
 * New itinerary: client + dates + travellers → destination → ready package (matching nights first) or custom trip,
 * then the builder already filled in (all in NewTripWizard). ?destination= loads that destination's builder options;
 * the wizard sets it when a destination is picked.
 */
export default async function NewItineraryPage({ searchParams }: PageProps<"/itineraries/new">) {
  await requirePermission("itineraries", "create");
  const sp = await searchParams;
  await dbConnect();
  const [dests, counts] = await Promise.all([
    Destination.find({ active: true }).sort({ type: 1, name: 1 }).select("name type").lean(),
    Package.aggregate<{ _id: mongoose.Types.ObjectId; n: number }>([{ $match: { active: true } }, { $group: { _id: "$destinationId", n: { $sum: 1 } } }]),
  ]);
  const count = new Map(counts.map((c) => [String(c._id), c.n]));
  const destinations = dests.map((d) => ({ id: String(d._id), name: d.name, type: d.type, packages: count.get(String(d._id)) ?? 0 }));

  const wanted = str(sp.destination);
  const destId = destinations.some((d) => d.id === wanted) ? wanted : "";
  const options = destId ? await builderOptions(destId) : null;

  return (
    <div>
      <Link href="/itineraries" className="text-muted hover:text-foreground">← Itineraries</Link>
      <div className="mt-2">
        <NewTripWizard destinations={destinations} destId={destId} options={options} today={dayString(todayUTC())} />
      </div>
    </div>
  );
}
