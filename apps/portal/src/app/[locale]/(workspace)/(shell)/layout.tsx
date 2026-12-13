import type { ReactNode } from "react";
import { ShellFrame } from "../../../../components/shell/shell-frame";
import { shellFrame } from "../../../../components/shell/workspace-shell";

/**
 * Mounts Corbel's frame once for every workspace page, so the top bar, dock
 * and tab pill persist (and animate) across navigation. Each page still
 * resolves the account and keeps the frame current (WorkspaceShell).
 */
export default async function ShellLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <ShellFrame initial={await shellFrame()}>{children}</ShellFrame>;
}
