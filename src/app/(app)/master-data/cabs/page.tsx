import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { dbConnect } from "@/lib/db";
import { Destination } from "@/models/Destination";
import { Vehicle } from "@/models/Vehicle";
import { CabRoute } from "@/models/CabRoute";
import { EmptyState, PageHeader, Table } from "@/components/ui";

export const metadata = { title: "Cabs" };

type Count = { _id: unknown; n: number };
const countBy = async (p: Promise<Count[]>) => new Map((await p).map((c) => [String(c._id), c.n]));

export default async function CabsPage() {
  await requirePermission("masterData");
  await dbConnect();
  const [dests, vehicles, routes] = await Promise.all([
    Destination.find({ active: true }).sort({ type: 1, name: 1 }).select("name type").lean(),
    countBy(Vehicle.aggregate<Count>([{ $match: { active: true } }, { $group: { _id: "$destinationId", n: { $sum: 1 } } }])),
    countBy(CabRoute.aggregate<Count>([{ $match: { active: true } }, { $group: { _id: "$destinationId", n: { $sum: 1 } } }])),
  ]);

  return (
    <>
      <PageHeader title="Cabs" subtitle="Vehicles and routes are kept per destination. Pick one to manage." />
      {dests.length === 0 ? (
        <EmptyState title="No destinations yet">Add a destination first.</EmptyState>
      ) : (
        <Table>
          <thead>
            <tr><th>Destination</th><th>Vehicles</th><th>Routes</th></tr>
          </thead>
          <tbody>
            {dests.map((d) => {
              const id = String(d._id);
              const v = vehicles.get(id) ?? 0;
              return (
                <tr key={id} className="hover:bg-background/60">
                  <td>
                    <Link href={`/master-data/cabs/${id}`} className="font-medium text-brand hover:underline">{d.name}</Link>
                    <span className="ml-2 text-xs text-muted">{d.type === "domestic" ? "Domestic" : "International"}</span>
                  </td>
                  <td className="tabular-nums">{v}</td>
                  <td className="tabular-nums">{routes.get(id) ?? 0}</td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </>
  );
}
