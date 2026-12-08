/** Local presentation flags. Authorization still belongs to the API. */
export function teamPreviewEnabled(value: string | undefined): boolean {
  if (value === undefined || value === "true") return true;
  if (value === "false") return false;
  throw new Error("TEAM_PREVIEW_ENABLED must be true or false");
}
