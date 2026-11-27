import Link from "next/link";
import mongoose from "mongoose";
import { requirePermission } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { ActivityLog } from "@/models/ActivityLog";
import { User } from "@/models/User";
import { fmtDateTime, str } from "@/lib/format";
import { FilterSelect } from "@/components/filter-select";
import { Badge, Button, EmptyState, Input, PageHeader, Table, buttonClass } from "@/components/ui";

export const metadata = { title: "Activity log" };

const PAGE = 50;
const MODULE_LABELS: Record<string, string> = { auth: "Sign-in", users: "Users", roles: "Roles", masterData: "Master data" };

export default async function ActivityPage({ searchParams }: PageProps<"/admin/activity">) {
  await requirePermission("activityLog");
  const sp = await searchParams;
  const userId = str(sp.user);
  const mod = str(sp.module);
  const from = str(sp.from);
  const to = str(sp.to);
  const page = Math.max(1, Number(str(sp.page)) || 1);

  await dbConnect();
  const filter: Record<string, unknown> = {};
  if (mongoose.isValidObjectId(userId)) filter.userId = userId;
  if (mod) filter.module = mod;
  const at: Record<string, Date> = {};
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) at.$gte = new Date(`${from}T00:00:00+05:30`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) at.$lte = new Date(`${to}T23:59:59.999+05:30`);
  if (Object.keys(at).length) filter.at = at;

  const [rows, total, users, modules] = await Promise.all([
    ActivityLog.find(filter).sort({ at: -1 }).skip((page - 1) * PAGE).limit(PAGE).lean(),
    ActivityLog.countDocuments(filter),
    User.find().select("name").sort({ name: 1 }).lean(),
    ActivityLog.distinct("module"),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const qs = (p: number) => {
    const s = new URLSearchParams({ ...(userId && { user: userId }), ...(mod && { module: mod }), ...(from && { from }), ...(to && { to }), page: String(p) });
    return `/admin/activity?${s}`;
  };

  return (
    <>
      <PageHeader title="Activity log" subtitle={`${total} event${total === 1 ? "" : "s"}`} />
      <form key={[userId, mod, from, to].join("|")} className="mb-4 flex flex-wrap items-center gap-2">
        <FilterSelect name="user" defaultValue={userId} className="w-auto">
          <option value="">All users</option>
          {users.map((u) => <option key={String(u._id)} value={String(u._id)}>{u.name}</option>)}
        </FilterSelect>
        <FilterSelect name="module" defaultValue={mod} className="w-auto">
          <option value="">All modules</option>
          {modules.map((m) => <option key={m} value={m}>{MODULE_LABELS[m] ?? m}</option>)}
        </FilterSelect>
        <Input type="date" name="from" defaultValue={from} className="w-auto" aria-label="From date" />
        <span className="text-muted">to</span>
        <Input type="date" name="to" defaultValue={to} className="w-auto" aria-label="To date" />
        <Button variant="secondary">Filter</Button>
        {(userId || mod || from || to) && <Link href="/admin/activity" className={buttonClass("ghost")}>Clear</Link>}
      </form>

      {rows.length === 0 ? (
        <EmptyState title="No activity for these filters" />
      ) : (
        <Table>
          <thead><tr><th>When</th><th>User</th><th>Module</th><th>What happened</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={String(r._id)}>
                <td className="whitespace-nowrap text-muted">{fmtDateTime(r.at)}</td>
                <td className="whitespace-nowrap">{r.userName || "—"}</td>
                <td><Badge>{MODULE_LABELS[r.module] ?? r.module}</Badge></td>
                <td>{r.summary || r.action}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      {pages > 1 && (
        <div className="mt-4 flex items-center justify-between">
          <span className="text-muted">Page {page} of {pages}</span>
          <div className="flex gap-2">
            {page > 1 && <Link href={qs(page - 1)} className={buttonClass("secondary")}>Previous</Link>}
            {page < pages && <Link href={qs(page + 1)} className={buttonClass("secondary")}>Next</Link>}
          </div>
        </div>
      )}
    </>
  );
}
