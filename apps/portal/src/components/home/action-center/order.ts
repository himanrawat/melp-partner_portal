import type { ActionItem, ActionKind, ActionModule } from "@melp/contracts/draft";
import type { PartnerRole } from "../../shell/nav";

/** Who has to move first: work that needs the partner, then work with Melp, then suggestions. */
const KIND_RANK: Readonly<Record<ActionKind, number>> = { required: 0, waiting: 1, recommended: 2 };

/**
 * Modules each role checks first, in PRODUCT.md §Users order: sales reps
 * register deals and referrals; admins run tier progress, earnings, team,
 * agreements and brand approvals; finance reviews earnings, payouts and tax
 * and bank details (verification lives in onboarding). Marketing is not
 * described there: brand requests are its only section (nav.ts). Presentation
 * only: the API decides which actions a member may see at all.
 */
export const ROLE_FIRST: Readonly<Record<PartnerRole, readonly ActionModule[]>> = {
  partner_admin: ["earnings", "team", "onboarding", "brand"],
  partner_sales: ["deals", "customers", "quotes"],
  partner_finance: ["earnings", "onboarding"],
  partner_marketing: ["brand"],
};

const time = (iso: string | null) => (iso === null ? Number.POSITIVE_INFINITY : Date.parse(iso));

/**
 * Action Center order (PRODUCT.md principle 2, "role decides what comes first"):
 * kind, then the role's own modules, then the nearest deadline (none last),
 * then the oldest, then id so equal items never swap between renders.
 */
export function orderActions(items: readonly ActionItem[], role: PartnerRole): ActionItem[] {
  const first = ROLE_FIRST[role];
  const roleRank = (m: ActionModule) => {
    const i = first.indexOf(m);
    return i === -1 ? first.length : i;
  };
  return [...items].sort(
    (a, b) =>
      KIND_RANK[a.kind] - KIND_RANK[b.kind] ||
      roleRank(a.module) - roleRank(b.module) ||
      time(a.dueAt) - time(b.dueAt) ||
      time(a.createdAt) - time(b.createdAt) ||
      a.id.localeCompare(b.id),
  );
}
