import type { Web3Activity, Web3Allocation, Web3Card, Web3Liquidity, Web3Staking } from "./types";

/* Placeholder figures for previewing the template. Replace with API data. */

/** Seeded random walk, smoothed over four days, so the demo is the same on every render. */
function walk(seed: number, n: number, start: number, drift: number, vol: number): number[] {
  let h = seed;
  const rnd = () => {
    h = (h * 16807) % 2147483647;
    return h / 2147483647;
  };
  const out: number[] = [];
  let v = start;
  for (let i = 0; i < n; i++) {
    v *= 1 + drift + (rnd() - 0.5) * vol;
    out.push(v);
  }
  return out.map((_, i) => {
    const w = out.slice(Math.max(0, i - 3), i + 1);
    return w.reduce((s, x) => s + x, 0) / w.length;
  });
}

export const web3Sample = {
  account: "vasnev.eth",
  network: "Ethereum",
  history: walk(7, 365, 61000, 0.0011, 0.045),
  benchmark: walk(11, 365, 61000, 0.0006, 0.05),
  allocation: [
    { symbol: "ETH", value: 58200 },
    { symbol: "USDC", value: 21400 },
    { symbol: "ARB", value: 9800 },
    { symbol: "OP", value: 6100 },
    { symbol: "Other", value: 4300 },
  ] satisfies Web3Allocation[],
  staking: { asset: "ETH", staked: 32, apy: 3.42, rewards: 0.41837215, usdPrice: 3368.5 } satisfies Web3Staking,
  liquidity: {
    pair: "ETH / USDC",
    fee: "0.05%",
    min: 3120,
    max: 3640,
    price: 3368.5,
    fees: 412.8,
  } satisfies Web3Liquidity,
  activity: [
    {
      id: "a1",
      kind: "bridge",
      title: "Bridge to Base",
      detail: "via Across",
      amount: "−1.20 ETH",
      status: "pending",
      time: "now",
    },
    {
      id: "a2",
      kind: "swap",
      title: "Swap ETH → USDC",
      detail: "Uniswap v4",
      amount: "+4,210 USDC",
      status: "confirmed",
      time: "12m",
    },
    { id: "a3", kind: "stake", title: "Stake", detail: "Lido", amount: "−2.00 ETH", status: "confirmed", time: "2h" },
    {
      id: "a4",
      kind: "mint",
      title: "Mint · Genesis Pass #418",
      detail: "Zora",
      amount: "−0.01 ETH",
      status: "confirmed",
      time: "1d",
    },
    {
      id: "a5",
      kind: "receive",
      title: "Received",
      detail: "from 0x8f…21c4",
      amount: "+500 USDC",
      status: "confirmed",
      time: "2d",
    },
  ] satisfies Web3Activity[],
};

/** Default card stack, back to front. The front card takes the main accent. */
export const sampleCards = (accent: string): Web3Card[] => [
  {
    id: "k3",
    label: "Savings",
    last4: "3368",
    holder: "Roman Vasnev",
    expiry: "09/29",
    balance: "$12,480",
    color: "oklch(0.82 0.11 55)",
    color2: "oklch(0.7 0.15 30)",
    ink: "oklch(0.25 0.05 40)",
  },
  {
    id: "k2",
    label: "Virtual",
    last4: "4352",
    holder: "Roman Vasnev",
    expiry: "03/28",
    balance: "$2,910",
    color: "oklch(0.8 0.1 300)",
    color2: "oklch(0.64 0.15 285)",
    ink: "oklch(0.2 0.06 290)",
  },
  {
    id: "k1",
    label: "Main",
    last4: "6902",
    holder: "Roman Vasnev",
    expiry: "07/27",
    balance: "$84,316",
    color: accent,
    color2: "oklch(0.74 0.17 165)",
    ink: "oklch(0.22 0.06 140)",
  },
];
