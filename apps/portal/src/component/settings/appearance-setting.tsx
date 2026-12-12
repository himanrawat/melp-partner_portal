"use client";

import { useState } from "react";
import { useReducedMotion } from "motion/react";
import { useTranslations } from "next-intl";
import { Segmented } from "../../components/corbel/components/segmented";
import { switchThemeWithWipe } from "../../components/corbel/lib/theme-transition";
import { Row, SetCard } from "../../components/corbel/settings/form-controls";
import { PalettePicker } from "../../components/corbel/settings/palette-picker";
import { PALETTE_COOKIE, THEME_COOKIE, THEMES, preferenceCookie, type Palette, type Theme } from "../../lib/appearance";

const PALETTE_LABEL_ID = "settings-palette";

/** Sets the look on the page at once and remembers it on this device (the server reads it on the next load). */
function applyTheme(theme: Theme) {
  document.body.dataset.theme = theme;
  document.cookie = preferenceCookie(THEME_COOKIE, theme);
}

function applyPalette(palette: Palette) {
  document.body.dataset.palette = palette;
  document.cookie = preferenceCookie(PALETTE_COOKIE, palette);
}

/** Light or dark and the colour palette, as in the Corbel template's Appearance card. */
export function AppearanceSetting({ i, initialTheme, initialPalette }: Readonly<{ i: number; initialTheme: Theme; initialPalette: Palette }>) {
  const t = useTranslations("Settings");
  const reduce = useReducedMotion() ?? false;
  const [theme, setTheme] = useState(initialTheme);
  const [palette, setPalette] = useState(initialPalette);

  const chooseTheme = (next: Theme) => {
    if (next === theme) return;
    const origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    switchThemeWithWipe(next, (value) => {
      applyTheme(value);
      setTheme(value);
    }, origin, reduce);
  };
  const choosePalette = (next: Palette) => {
    applyPalette(next);
    setPalette(next);
  };

  return (
    <SetCard i={i} title={t("appearance")} sub={t("appearanceSub")}>
      <Row title={t("theme")} desc={t("themeBody")}>
        <Segmented<Theme> items={THEMES.map((id) => ({ id, label: t(`theme_${id}`) }))} value={theme} label={t("theme")} onChange={chooseTheme} />
      </Row>
      <div className="border-t border-(--cb-line) pt-4">
        <Row id={PALETTE_LABEL_ID} title={t("palette")} desc={t("paletteBody")}>
          <PalettePicker
            value={palette}
            onChange={choosePalette}
            labelledBy={PALETTE_LABEL_ID}
            labels={{ mono: t("palette_mono"), pastel: t("palette_pastel"), ocean: t("palette_ocean"), sage: t("palette_sage") }}
          />
        </Row>
      </div>
    </SetCard>
  );
}
