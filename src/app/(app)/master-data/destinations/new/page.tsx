import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { DestinationForm } from "../destination-forms";

export const metadata = { title: "Add destination" };

export default async function NewDestinationPage() {
  await requirePermission("masterData", "create");
  return (
    <div className="max-w-3xl">
      <Link href="/master-data/destinations" className="text-muted hover:text-foreground">← Destinations</Link>
      <div className="mt-2"><PageHeader title="Add destination" /></div>
      <DestinationForm dest={{ id: null, name: "", type: "domestic", country: "", currency: "INR", description: "", coverImage: "", images: [] }} />
    </div>
  );
}
