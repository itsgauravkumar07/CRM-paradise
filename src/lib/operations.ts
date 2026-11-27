// Operations for confirmed trips. Shared by server and client: no server-only imports here.

/** Booking checklist. Only the items a trip actually needs are shown (see opsChecksFor). */
export const OPS_CHECKS = [
  { key: "hotels", label: "Hotels booked" },
  { key: "cab", label: "Cab booked" },
  { key: "activities", label: "Activities booked" },
  { key: "extras", label: "Add-ons / visa / extras arranged" },
  { key: "vouchers", label: "Vouchers and final itinerary sent to the client" },
] as const;
export type OpsCheck = (typeof OPS_CHECKS)[number]["key"];
export const isOpsCheck = (k: string): k is OpsCheck => OPS_CHECKS.some((c) => c.key === k);

type TripLike = {
  days?: { stay?: { hotelId?: unknown; hotelName?: string | null } | null; cab?: string | null; activityIds?: unknown[] | null; customActivities?: string[] | null }[] | null;
  addOnIds?: unknown[] | null;
};

/** The checklist items this trip needs (vouchers always). */
export function opsChecksFor(t: TripLike): OpsCheck[] {
  const days = t.days ?? [];
  const out: OpsCheck[] = [];
  if (days.some((d) => d.stay?.hotelId || d.stay?.hotelName)) out.push("hotels");
  if (days.some((d) => d.cab && d.cab !== "none")) out.push("cab");
  if (days.some((d) => (d.activityIds ?? []).length > 0 || (d.customActivities ?? []).length > 0)) out.push("activities");
  if ((t.addOnIds ?? []).length > 0) out.push("extras");
  out.push("vouchers");
  return out;
}

/**
 * Where operations is with a confirmed trip:
 * new = nobody has taken it and nothing is ticked; ready = every needed item ticked; otherwise in progress.
 */
export type OpsState = "new" | "in_progress" | "ready";
export const OPS_STATE_LABEL: Record<OpsState, string> = { new: "New", in_progress: "In progress", ready: "Ready" };
export const OPS_STATE_TONE = { new: "amber", in_progress: "teal", ready: "green" } as const satisfies Record<OpsState, string>;

export type OpsLike = { assignedTo?: unknown; checks?: string[] | null } | null | undefined;

export function opsState(t: TripLike & { ops?: OpsLike }): OpsState {
  const done = new Set(t.ops?.checks ?? []);
  const needed = opsChecksFor(t);
  if (needed.every((c) => done.has(c))) return "ready";
  if (!t.ops?.assignedTo && needed.every((c) => !done.has(c))) return "new";
  return "in_progress";
}

/** Where the trip is in time (day numbers are UTC midnights, like startDate). */
export type TripPhase = "upcoming" | "travelling" | "completed";
export function tripEnd(startDate: Date, dayCount: number) {
  return new Date(startDate.getTime() + Math.max(dayCount - 1, 0) * 86400000);
}
export function tripPhase(startDate: Date, dayCount: number, today: Date): TripPhase {
  if (startDate.getTime() > today.getTime()) return "upcoming";
  return tripEnd(startDate, dayCount).getTime() >= today.getTime() ? "travelling" : "completed";
}
