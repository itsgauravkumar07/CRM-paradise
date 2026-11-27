import "server-only";
import type { CurrentUser } from "@/lib/auth";

/**
 * Roles with pricing visibility "full" handle supplier money: they see and record supplier payments (and their
 * screenshots). Other roles see only the client price. (There are no supplier rates any more.)
 */
export function canSeeCosts(user: CurrentUser) {
  return user.role.flags.pricingVisibility === "full";
}
