"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { switchThemeWithWipe } from "../../components/corbel/lib/theme-transition";
import { BACK } from "../../components/corbel/lib/motion";
import type { Theme } from "../../lib/appearance";
import { applyTheme, useTheme } from "../appearance/theme";
import { TOP_BAR_BUTTON } from "./top-bar-button";

/** Light or dark in one press, with the template's circular wipe from the button (instant with reduced motion). */
export function ThemeToggle({ initial }: Readonly<{ initial: Theme }>) {
  const t = useTranslations("Nav");
  const reduce = useReducedMotion() ?? false;
  const theme = useTheme(initial);
  const next: Theme = theme === "dark" ? "light" : "dark";
  const Icon = theme === "dark" ? Sun : Moon;
  return (
    <button
      type="button"
      onClick={(e) => switchThemeWithWipe(next, applyTheme, e.currentTarget, reduce)}
      aria-label={t(next === "light" ? "themeToLight" : "themeToDark")}
      className={TOP_BAR_BUTTON}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={theme} className="inline-flex" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={{ duration: 0.3, ease: BACK }}>
          <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
