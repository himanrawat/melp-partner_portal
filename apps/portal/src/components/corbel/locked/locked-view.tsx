"use client";

import { type ReactNode } from "react";
import { motion } from "motion/react";
import { Lock } from "lucide-react";
import { Land } from "../components/land";
import { FULL } from "../data/full-pages";
import { FullView, PAGES } from "../data/navigation";
import { EXPO } from "../lib/motion";
import { AnalyticsSketch } from "./sketches/analytics";
import { AutomationsSketch } from "./sketches/automations";
import { CustomersSketch } from "./sketches/customers";
import { EmailSketch } from "./sketches/email";
import { FeedbackSketch } from "./sketches/feedback";
import { HelpSketch } from "./sketches/help";
import { IntegrationsSketch } from "./sketches/integrations";
import { MessagesSketch } from "./sketches/messages";
import { ProductsSketch } from "./sketches/products";
import { WorkspaceSketch } from "./sketches/workspace";

export const SKETCH: Record<FullView, () => ReactNode> = {
  workspace: WorkspaceSketch,
  products: ProductsSketch,
  customers: CustomersSketch,
  feedback: FeedbackSketch,
  messages: MessagesSketch,
  email: EmailSketch,
  analytics: AnalyticsSketch,
  automations: AutomationsSketch,
  integrations: IntegrationsSketch,
  help: HelpSketch,
};

export function LockedView({ id }: Readonly<{ id: FullView }>) {
  const page = PAGES[id];
  const Icon = page.icon;
  const Sketch = SKETCH[id];
  return (
    <div className="cb-locked">
      <Land i={0} className="cb-pane flex flex-col p-3 sm:p-4" label={`${page.label} in the full template`}>
        <div className="cb-callout relative overflow-hidden rounded-[18px] p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-white/15">
              <Icon size={20} strokeWidth={1.9} aria-hidden="true" />
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[12.5px] font-semibold tracking-[0.01em]">
              <Lock size={14} strokeWidth={2.2} aria-hidden="true" />
              Included in the full Corbel template
            </span>
          </div>
          <h2 className="mt-4 text-[26px] leading-[1.12] font-semibold tracking-[-0.03em] sm:text-[30px]">
            What this page holds in the full template
          </h2>
          <p className="mt-2 text-[15px] leading-[1.45] text-white/80">
            {page.label} is one of the pages in the complete Corbel app. Here is what it does:
          </p>
        </div>
        <ul className="m-0 mt-5 grid list-none gap-3.5 px-1.5 pb-1.5">
          {FULL[id].map((pt, i) => (
            <motion.li
              key={pt}
              className="flex gap-3 text-[15.5px] leading-normal font-medium"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: EXPO, delay: 0.2 + i * 0.06 }}
            >
              <span aria-hidden="true" className="mt-2 h-2.5 w-2.5 flex-none rounded-full bg-(--cb-primary)" />
              {pt}
            </motion.li>
          ))}
        </ul>
      </Land>
      <motion.div
        aria-hidden="true"
        className="cb-pane flex min-h-110 min-w-0 flex-col overflow-hidden p-3 sm:p-4"
        initial={{ opacity: 0, y: 26, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.9, ease: EXPO, delay: 0.12 }}
      >
        <div className="cb-sk cb-well pointer-events-none flex flex-1 flex-col rounded-[18px] p-2.5 select-none sm:p-3">
          <Sketch />
        </div>
      </motion.div>
    </div>
  );
}
