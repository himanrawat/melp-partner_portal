/* ── orders ─────────────────────────────────────────────────────────────── */
export type Channel = "online" | "store";
export type OrderStatus = "pending" | "paid" | "packed" | "shipped" | "delivered";
export const FLOW: OrderStatus[] = ["pending", "paid", "packed", "shipped", "delivered"];
export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Pending",
  paid: "Paid",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
};
export const STATUS_DOT: Record<OrderStatus, string> = {
  pending: "var(--cb-warn)",
  paid: "var(--cb-primary)",
  packed: "var(--cb-sea)",
  shipped: "var(--cb-primary)",
  delivered: "var(--cb-up)",
};
export const STAFF = ["Leo Tanaka", "Jonah Okafor"];
export interface Line {
  name: string;
  qty: number;
  price: number;
  hue: number;
}
export interface OrderEvent {
  status: OrderStatus;
  ago: number;
  by: string;
}
export interface Order {
  id: string;
  customer: string;
  city: string;
  hue: number;
  channel: Channel;
  payment: string;
  status: OrderStatus;
  placed: number;
  lines: Line[];
  address: string;
  history: OrderEvent[];
}
export const PRODUCTS: Record<string, [number, number]> = {
  "Stoneware Mug, Fog": [24, 210],
  "Linen Tea Towels, set of 3": [32, 30],
  "Oak Serving Board": [58, 35],
  "Copper Watering Can": [74, 20],
  "Ceramic Planter, Sand": [38, 40],
  "Waffle Bath Towel": [42, 190],
  "Brass Desk Lamp": [129, 45],
  "Walnut Pen Tray": [36, 25],
  "Glass Carafe, 1 L": [28, 195],
  "Wool Throw, Moss": [118, 110],
  "Beeswax Candles, pair": [22, 48],
  "Cast Iron Skillet": [64, 230],
  "Pour-over Kettle": [89, 200],
};
export const L = (name: string, qty: number): Line => ({
  name,
  qty,
  price: PRODUCTS[name]?.[0] ?? 0,
  hue: PRODUCTS[name]?.[1] ?? 200,
});
/** Who moved a demo order to step `step`: checkout, then payment, then one of the staff. */
function eventActor(id: string, step: number): string {
  if (step === 0) return "Checkout";
  if (step === 1) return "Payment";
  return STAFF[(id.charCodeAt(id.length - 1) + step) % 2] ?? "Leo Tanaka";
}

export function seedOrder(
  id: string,
  customer: string,
  city: string,
  hue: number,
  placed: number,
  channel: Channel,
  payment: string,
  status: OrderStatus,
  lines: Line[],
  street: string,
): Order {
  const reach = FLOW.indexOf(status);
  const history: OrderEvent[] = FLOW.slice(0, reach + 1).map((s, i) => ({
    status: s,
    ago: Math.max(2, placed - i * (placed / (reach + 1.4))),
    by: eventActor(id, i),
  }));
  return {
    id,
    customer,
    city,
    hue,
    channel,
    payment,
    status,
    placed,
    lines,
    history,
    address: channel === "store" ? "Collected in store" : `${street}, ${city}`,
  };
}
export const SEED_ORDERS: Order[] = [
  seedOrder(
    "#10482",
    "Sofia Bianchi",
    "Brooklyn, NY",
    181,
    22,
    "online",
    "Apple Pay",
    "pending",
    [L("Oak Serving Board", 1), L("Beeswax Candles, pair", 2)],
    "412 Willow St",
  ),
  seedOrder(
    "#10481",
    "Ravi Kapoor",
    "Phoenix, AZ",
    60,
    100,
    "online",
    "Card",
    "pending",
    [L("Stoneware Mug, Fog", 2)],
    "88 Cedar St",
  ),
  seedOrder(
    "#10480",
    "Hana Sato",
    "San Diego, CA",
    350,
    190,
    "online",
    "PayPal",
    "pending",
    [L("Wool Throw, Moss", 1)],
    "731 Maple St",
  ),
  seedOrder(
    "#10479",
    "Amara Okoye",
    "Austin, TX",
    25,
    300,
    "store",
    "Card",
    "paid",
    [L("Brass Desk Lamp", 1), L("Walnut Pen Tray", 1)],
    "",
  ),
  seedOrder(
    "#10478",
    "Wren & Field Café",
    "Denver, CO",
    150,
    420,
    "online",
    "Card",
    "packed",
    [L("Stoneware Mug, Fog", 24), L("Glass Carafe, 1 L", 12)],
    "19 Birch St",
  ),
  seedOrder(
    "#10477",
    "Theo Lindqvist",
    "Seattle, WA",
    200,
    560,
    "online",
    "Apple Pay",
    "paid",
    [L("Pour-over Kettle", 1)],
    "506 Alder St",
  ),
  seedOrder(
    "#10476",
    "Marcus Hale",
    "Chicago, IL",
    215,
    700,
    "store",
    "Cash",
    "delivered",
    [L("Cast Iron Skillet", 1), L("Linen Tea Towels, set of 3", 1)],
    "",
  ),
  seedOrder(
    "#10475",
    "Elena Marsh",
    "Portland, OR",
    330,
    900,
    "online",
    "Card",
    "shipped",
    [L("Wool Throw, Moss", 1), L("Beeswax Candles, pair", 1)],
    "240 Willow St",
  ),
  seedOrder(
    "#10474",
    "The Linen Room",
    "Charleston, SC",
    209,
    1150,
    "online",
    "Card",
    "shipped",
    [L("Waffle Bath Towel", 18)],
    "77 Maple St",
  ),
  seedOrder(
    "#10473",
    "Oliver Grant",
    "Boston, MA",
    45,
    1500,
    "store",
    "Card",
    "delivered",
    [L("Ceramic Planter, Sand", 2)],
    "",
  ),
  seedOrder(
    "#10472",
    "Kofi Mensah",
    "Atlanta, GA",
    170,
    1900,
    "online",
    "PayPal",
    "delivered",
    [L("Copper Watering Can", 1)],
    "903 Cedar St",
  ),
  seedOrder(
    "#10471",
    "Greta Novak",
    "Minneapolis, MN",
    209,
    2400,
    "store",
    "Apple Pay",
    "delivered",
    [L("Glass Carafe, 1 L", 1), L("Stoneware Mug, Fog", 2)],
    "",
  ),
  seedOrder(
    "#10470",
    "Ines Duarte",
    "Miami, FL",
    10,
    2900,
    "online",
    "Card",
    "packed",
    [L("Linen Tea Towels, set of 3", 1), L("Beeswax Candles, pair", 1)],
    "15 Alder St",
  ),
  seedOrder(
    "#10469",
    "Clara Jensen",
    "Madison, WI",
    190,
    3500,
    "store",
    "Card",
    "delivered",
    [L("Walnut Pen Tray", 1)],
    "",
  ),
];
export const subtotal = (o: Order) => o.lines.reduce((s, l) => s + l.qty * l.price, 0);
export const shippingOf = (o: Order) => (o.channel === "store" || subtotal(o) > 75 ? 0 : 6.5);
export const orderTotal = (o: Order) => subtotal(o) + shippingOf(o);
export const itemsOf = (o: Order) => o.lines.reduce((s, l) => s + l.qty, 0);
export const isOpen = (o: Order) => o.status === "pending" || o.status === "paid" || o.status === "packed";
