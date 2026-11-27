import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { Destination } from "@/models/Destination";
import { City } from "@/models/City";
import { Hotel } from "@/models/Hotel";
import { Vehicle } from "@/models/Vehicle";
import { CabRoute } from "@/models/CabRoute";
import { Activity } from "@/models/Activity";
import { DayPlan } from "@/models/DayPlan";
import { AddOn } from "@/models/AddOn";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Master data" };

export default async function MasterDataPage() {
  await requirePermission("masterData");
  await dbConnect();
  const [domestic, international, cities, hotels, vehicles, routes, activities, dayPlans, addOns] = await Promise.all([
    Destination.countDocuments({ active: true, type: "domestic" }),
    Destination.countDocuments({ active: true, type: "international" }),
    City.countDocuments({ active: true }),
    Hotel.countDocuments({ active: true }),
    Vehicle.countDocuments({ active: true }),
    CabRoute.countDocuments({ active: true }),
    Activity.countDocuments({ active: true }),
    DayPlan.countDocuments({ active: true }),
    AddOn.countDocuments({ active: true }),
  ]);

  const stats = [
    { label: "Destinations", value: domestic + international, sub: `${domestic} domestic · ${international} international`, href: "/master-data/destinations" },
    { label: "Cities", value: cities, sub: "across all destinations", href: "/master-data/destinations" },
    { label: "Hotels", value: hotels, sub: "active", href: "/master-data/hotels" },
    { label: "Cab vehicles", value: vehicles, sub: `${routes} route${routes === 1 ? "" : "s"}`, href: "/master-data/cabs" },
    { label: "Activities", value: activities, sub: "sightseeing, tickets, rides", href: "/master-data/activities" },
    { label: "Day plans", value: dayPlans, sub: "reusable days", href: "/master-data/day-plans" },
    { label: "Add-ons & visa", value: addOns, sub: "visa, insurance, permits…", href: "/master-data/addons" },
  ];

  return (
    <>
      <PageHeader title="Master data" subtitle="Everything quotes are built from. Entered once, reused in every itinerary." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href}>
            <Card className="p-5 transition-colors hover:border-brand">
              <p className="text-xs uppercase tracking-wide text-muted">{s.label}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{s.value}</p>
              <p className="mt-0.5 text-xs text-muted">{s.sub}</p>
            </Card>
          </Link>
        ))}
      </div>

    </>
  );
}
