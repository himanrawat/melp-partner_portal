import { MessageSquare, Package, ShoppingCart, TriangleAlert, type LucideIcon } from "lucide-react";

/* ── notifications ──────────────────────────────────────────────────────── */
export interface Notice {
  id: string;
  icon: LucideIcon;
  text: string;
  ago: number;
}
export const NOTICES: Notice[] = [
  { id: "n1", icon: ShoppingCart, text: "New order #10482 from Sofia Bianchi", ago: 22 },
  { id: "n2", icon: MessageSquare, text: "Sofia Bianchi sent you a message", ago: 4 },
  { id: "n3", icon: TriangleAlert, text: "Enamel Colander is out of stock", ago: 180 },
  { id: "n4", icon: Package, text: "Wren & Field Café order is packed", ago: 300 },
];
