// Shared by server and client: no server-only imports here.

export const MODULES = [
  { key: "users", label: "Users and roles" },
  { key: "settings", label: "Settings" },
  { key: "masterData", label: "Master data (hotels, cabs, rates…)" },
  { key: "packages", label: "Packages" },
  { key: "itineraries", label: "Itineraries" },
  { key: "operations", label: "Operations (confirmed trips: bookings, vouchers)" },
  { key: "dashboard", label: "Dashboard" },
  { key: "activityLog", label: "Activity log" },
] as const;

export const ACTIONS = ["view", "create", "edit", "delete", "export"] as const;

export type ModuleKey = (typeof MODULES)[number]["key"];
export type Action = (typeof ACTIONS)[number];
export type Permissions = Partial<Record<ModuleKey, Action[]>>;

/**
 * Money access. Since 2026-11-26 prices are typed into each quote (no supplier rates, no margin), so:
 * - final / net: the quote price only ("net" is a leftover level that now works like "final")
 * - full:        also supplier payments (Operations: what was paid to hotels, cabs… and their screenshots)
 */
export const PRICING_VISIBILITY = [
  { key: "final", label: "Quote price only", help: "Sees and types the price of quotes. No supplier payments." },
  { key: "net", label: "Quote price only (old level)", help: "Works the same as Quote price only." },
  { key: "full", label: "Quote price + supplier payments", help: "Also sees and records payments to suppliers (hotels, cabs…) on confirmed trips." },
] as const;
export type PricingVisibility = (typeof PRICING_VISIBILITY)[number]["key"];

export type RoleFlags = {
  pricingVisibility: PricingVisibility;
  /** Can edit itineraries created by other users. */
  editOthers: boolean;
  /** Unused since prices are typed in (there is no margin); kept so stored roles stay valid. */
  approveLowMargin: boolean;
};

export type DefaultRole = { name: string; description: string; permissions: Permissions; flags: RoleFlags };

const all: Action[] = [...ACTIONS];

export const DEFAULT_ROLES: DefaultRole[] = [
  {
    name: "Admin",
    description: "Full access to everything",
    permissions: Object.fromEntries(MODULES.map((m) => [m.key, all])) as Permissions,
    flags: { pricingVisibility: "full", editOthers: true, approveLowMargin: true },
  },
  {
    name: "Manager",
    description: "Runs the sales team and master data",
    permissions: {
      users: ["view"],
      settings: ["view"],
      masterData: all,
      packages: all,
      itineraries: all,
      operations: ["view", "edit"],
      dashboard: ["view", "export"],
      activityLog: ["view"],
    },
    flags: { pricingVisibility: "full", editOthers: true, approveLowMargin: true },
  },
  {
    name: "Sales",
    description: "Builds itineraries for clients",
    permissions: {
      masterData: ["view"],
      packages: ["view"],
      itineraries: ["view", "create", "edit", "export"],
      dashboard: ["view"],
    },
    flags: { pricingVisibility: "net", editOthers: false, approveLowMargin: false },
  },
  {
    name: "Operations",
    description: "Books hotels, cabs and activities for confirmed trips",
    permissions: {
      masterData: ["view"],
      itineraries: ["view"],
      operations: ["view", "edit"],
      dashboard: ["view"],
    },
    // Full: operations pays the suppliers, so it needs the cost of every line.
    flags: { pricingVisibility: "full", editOthers: false, approveLowMargin: false },
  },
  {
    name: "Data entry",
    description: "Enters hotels, cabs, rates and packages",
    permissions: {
      masterData: ["view", "create", "edit", "export"],
      packages: ["view", "create", "edit"],
    },
    flags: { pricingVisibility: "full", editOthers: false, approveLowMargin: false },
  },
  {
    name: "Viewer",
    description: "Read-only access",
    permissions: {
      masterData: ["view"],
      packages: ["view"],
      itineraries: ["view"],
      dashboard: ["view"],
    },
    flags: { pricingVisibility: "final", editOthers: false, approveLowMargin: false },
  },
];

export function can(perms: Permissions | undefined, module: ModuleKey, action: Action = "view") {
  return !!perms?.[module]?.includes(action);
}
