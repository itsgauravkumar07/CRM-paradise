import Link from "next/link";
import mongoose from "mongoose";
import { requirePermission } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { str } from "@/lib/format";
import { destinationOptions } from "@/lib/master-queries";
import { PageHeader } from "@/components/ui";
import { HotelForm } from "../hotel-form";

export const metadata = { title: "Add hotel" };

export default async function NewHotelPage({ searchParams }: PageProps<"/master-data/hotels/new">) {
  await requirePermission("masterData", "create");
  const dest = str((await searchParams).destination);
  await dbConnect();
  const destinations = await destinationOptions();
  return (
    <div className="max-w-5xl">
      <Link href="/master-data/hotels" className="text-muted hover:text-foreground">← Hotels</Link>
      <div className="mt-2"><PageHeader title="Add hotel" subtitle="Room types, photos and details. Prices are typed into each quote." /></div>
      <HotelForm
        destinations={destinations}
        hotel={{
          id: null, name: "", destinationId: mongoose.isValidObjectId(dest) ? dest : "", cityId: "", category: "Deluxe", stars: 3,
          address: "", phone: "", email: "", checkIn: "12:00", checkOut: "11:00", roomTypes: [], amenities: [], images: [], notes: "",
        }}
      />
    </div>
  );
}
