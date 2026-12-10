"use client";

import { WorkspaceUnavailable } from "../../../components/shell/workspace-unavailable";

/**
 * The API could not be reached while resolving the account. Says so plainly:
 * an outage must never look like "no access" or "nothing here".
 */
export default function WorkspaceError({ reset }: Readonly<{ reset: () => void }>) {
  return <WorkspaceUnavailable reset={reset} />;
}
