import Link from "next/link";
import mongoose from "mongoose";
import { requirePermission } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { str } from "@/lib/format";
import { dayPlanOptions } from "@/lib/master-queries";
import { PageHeader } from "@/components/ui";
import { DayPlanForm } from "../day-plan-form";

export const metadata = { title: "Add day plan" };

export default async function NewDayPlanPage({ searchParams }: PageProps<"/master-data/day-plans/new">) {
  await requirePermission("masterData", "create");
  const dest = str((await searchParams).destination);
  await dbConnect();
  const destinations = await dayPlanOptions();
  return (
    <div className="max-w-5xl">
      <Link href="/master-data/day-plans" className="text-muted hover:text-foreground">← Day plans</Link>
      <div className="mt-2"><PageHeader title="Add day plan" /></div>
      <DayPlanForm
        destinations={destinations}
        plan={{
          id: null, title: "", destinationId: mongoose.isValidObjectId(dest) ? dest : "", cityId: "", overnightCityId: "",
          cab: "day", cabRouteId: "", activityIds: [], description: "", notes: "",
        }}
      />
    </div>
  );
}
