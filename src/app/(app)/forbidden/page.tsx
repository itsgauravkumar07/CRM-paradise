import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "No access" };

export default function Forbidden() {
  return (
    <>
      <PageHeader title="No access" />
      <EmptyState title="Your role doesn't include this section.">
        Ask an admin if you need access. <Link href="/" className="text-brand hover:underline">Go to dashboard</Link>
      </EmptyState>
    </>
  );
}
