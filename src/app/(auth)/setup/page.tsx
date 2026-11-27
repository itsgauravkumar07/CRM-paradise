import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { Metadata } from "next";
import { hasAnyUser } from "@/lib/bootstrap";
import { SetupForm } from "../auth-forms";

export const metadata: Metadata = { title: "Setup" };

export default async function SetupPage() {
  await connection(); // reads the DB on every request, never at build time
  if (await hasAnyUser()) redirect("/login");
  return <SetupForm />;
}
