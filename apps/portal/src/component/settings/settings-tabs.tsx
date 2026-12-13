"use client";

import { useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { Segmented, segmentTabId } from "../../components/corbel/components/segmented";
import { CALM } from "../../components/corbel/lib/motion";
import type { SettingsTab } from "../../components/shell/nav";

const PANEL_ID = "settings-panel";

/** Drops `step` once the person picks a tab themselves, so a reload shows what they chose. */
function rememberTab(tab: SettingsTab) {
  const url = new URL(window.location.href);
  url.searchParams.set("tab", tab);
  url.searchParams.delete("step");
  window.history.replaceState(null, "", url);
}

/**
 * Settings as the Corbel template lays it out: a segmented tab bar over one
 * panel. Every tab's content stays mounted (hidden when not chosen), so an
 * application in progress keeps what was typed when another tab is opened.
 */
export function SettingsTabs({
  tabs,
  initial,
  panels,
}: Readonly<{
  tabs: readonly SettingsTab[];
  initial: SettingsTab;
  panels: Readonly<Record<SettingsTab, ReactNode>>;
}>) {
  const t = useTranslations("Settings");
  const [tab, setTab] = useState(initial);
  const choose = (next: SettingsTab) => {
    setTab(next);
    rememberTab(next);
  };
  return (
    <div className="grid gap-4 pb-2">
      <div className="m-noscroll -mx-1 overflow-x-auto px-1 py-0.5">
        <Segmented<SettingsTab>
          items={tabs.map((id) => ({ id, label: t(`tab_${id}`) }))}
          value={tab}
          onChange={choose}
          label={t("tabsLabel")}
          tabs
          panelId={PANEL_ID}
        />
      </div>
      <div id={PANEL_ID} role="tabpanel" aria-labelledby={segmentTabId(PANEL_ID, tab)}>
        {tabs.map((id) => {
          const on = id === tab;
          return (
            <motion.div
              key={id}
              hidden={!on}
              className="grid gap-4 max-sm:gap-3"
              initial={false}
              animate={on ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
              transition={{ duration: 0.45, ease: CALM }}
            >
              {panels[id]}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
