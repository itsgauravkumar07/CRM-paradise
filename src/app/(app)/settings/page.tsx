import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { getCompanySettings } from "@/lib/settings";
import { PageHeader } from "@/components/ui";
import { CompanyForm } from "./company-form";

export const metadata = { title: "Settings" };

/** Company details and quote defaults. (The pricing tab went away with the rate engine: prices are typed per quote.) */
export default async function SettingsPage() {
  const me = await requirePermission("settings");
  const readOnly = !can(me.role.permissions, "settings", "edit");
  await dbConnect();
  return (
    <div className="max-w-5xl">
      <PageHeader title="Settings" subtitle="Company and quotes" />
      <CompanyForm company={await getCompanySettings()} readOnly={readOnly} />
    </div>
  );
}
