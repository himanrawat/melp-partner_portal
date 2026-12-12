import type { HomeSection } from "../../components/home/home-overview";
import type { PageId } from "../../components/shell/nav";

/**
 * The nav pages Home shows a section card for. A plain module, not the client
 * home-overview, so server pages can filter with it.
 */
const HOME_SECTIONS: ReadonlySet<PageId> = new Set<HomeSection>(["deals", "earnings", "brand", "team"]);

function isHomeSection(id: PageId): id is HomeSection {
  return HOME_SECTIONS.has(id);
}

/** Only pages Home has a section card for; any other nav page (pilot-only or newer) gets none. */
export function homeSectionsOf(pages: readonly PageId[]): HomeSection[] {
  return pages.filter(isHomeSection);
}
