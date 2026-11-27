import type { ReactNode } from "react";
import { requirePermission } from "@/lib/auth";
import { MasterTabs } from "./tabs";

export default async function MasterDataLayout({ children }: { children: ReactNode }) {
  await requirePermission("masterData");
  return (
    <>
      <MasterTabs />
      {children}
    </>
  );
}
