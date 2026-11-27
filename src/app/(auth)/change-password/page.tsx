import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { ChangePasswordForm } from "../auth-forms";

export const metadata: Metadata = { title: "Change password" };

export default async function ChangePasswordPage() {
  const user = await requireUser();
  return (
    <>
      <ChangePasswordForm forced={user.mustChangePassword} />
      {!user.mustChangePassword && (
        <p className="mt-4 text-center">
          <Link href="/" className="text-brand hover:underline">Back to the app</Link>
        </p>
      )}
    </>
  );
}
