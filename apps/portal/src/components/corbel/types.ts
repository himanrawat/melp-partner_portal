export type CorbelPalette = "mono" | "pastel" | "ocean" | "sage";
export type CorbelTheme = "light" | "dark";

export interface CorbelDashboardProps {
  /** Shop name in the top bar. */
  storeName?: string;
  /** The signed-in owner; initials are taken from it. */
  ownerName?: string;
  /** Starting colour palette: black and white (the default), pastel, ocean or sage. Settings changes it afterwards. */
  palette?: CorbelPalette;
  /** Starting theme; the dock button and Settings switch it afterwards. */
  theme?: CorbelTheme;
  className?: string;
}

export interface Member {
  initials: string;
  name: string;
  hue: number;
}
