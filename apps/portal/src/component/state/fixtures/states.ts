import type { StateKind } from "../state-kind";

/*
 * Development preview only (state-dev-preview.tsx, served at /templates/states,
 * which answers 404 in production). Sample English copy to show each state;
 * real views pass their own next-intl messages to StatePanel.
 */

export type StatePreviewCopy = Readonly<{
  kind: StateKind;
  label: string;
  title: string;
  description: string;
  primary: string;
  secondary?: string;
  detail?: string;
  tone: "red" | "ink" | "quiet";
}>;

export const STATE_PREVIEW: readonly StatePreviewCopy[] = [
  {
    kind: "empty",
    label: "Empty",
    title: "No deals yet",
    description: "Register a customer before you pitch. Melp protects accepted deals for the term in your deal policy.",
    primary: "Register a deal",
    secondary: "How protection works",
    tone: "red",
  },
  {
    kind: "noResults",
    label: "No results",
    title: "No deals match these filters",
    description: "Try removing a filter. Your deals are still here; they just don't match all of them.",
    primary: "Clear filters",
    tone: "ink",
  },
  {
    kind: "loadFailed",
    label: "Load failed",
    title: "We couldn't load your deals",
    description: "Your data is safe. This is usually a short connection problem.",
    primary: "Try again",
    secondary: "Contact support",
    detail: "Ref [REQUEST-ID]",
    tone: "ink",
  },
  {
    kind: "noAccess",
    label: "No access",
    title: "Earnings are for admins",
    description: "Your role can't see payouts. Ask your partner admin for Finance access.",
    primary: "Request access",
    tone: "quiet",
  },
  {
    kind: "notFound",
    label: "Not found",
    title: "This deal isn't here anymore",
    description: "It may have been withdrawn or merged, or the link is mistyped.",
    primary: "Search deals",
    secondary: "Back to Home",
    tone: "ink",
  },
  {
    kind: "locked",
    label: "Locked",
    title: "Unlocks at the next tier",
    description: "This opens when you meet the tier criteria. Your progress is saved.",
    primary: "See criteria",
    tone: "quiet",
  },
  {
    kind: "pending",
    label: "Pending",
    title: "Your account is in review",
    description: "Melp checks every new partner. Deal registration opens once you're approved.",
    primary: "What happens next",
    tone: "quiet",
  },
  {
    kind: "success",
    label: "Success",
    title: "Deal sent for review",
    description: "The customer is held for you while Melp reviews. We'll email you the decision.",
    primary: "View deal",
    secondary: "Register another",
    tone: "ink",
  },
];
