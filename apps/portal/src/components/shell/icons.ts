import {
  Building2,
  FileText,
  GraduationCap,
  Handshake,
  House,
  LifeBuoy,
  Link2,
  Palette,
  Settings,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { PageId } from "./nav";

/** One icon per workspace page (ink or white, 1.6px stroke per brand). */
export const PAGE_ICON: Record<PageId, LucideIcon> = {
  home: House,
  deals: Handshake,
  customers: Building2,
  quotes: FileText,
  earnings: Wallet,
  enablement: GraduationCap,
  brand: Palette,
  affiliates: Link2,
  team: Users,
  support: LifeBuoy,
  settings: Settings,
};
