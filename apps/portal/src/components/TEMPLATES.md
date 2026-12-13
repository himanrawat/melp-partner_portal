# UI component references

Four dashboard references from the 21st.dev registry live alongside product components under `src/components/`. Their demo data and whole dashboards remain preview-only. Product screens use Corbel's `Land` card component and `cb-pane`, `cb-ocean`, and `cb-tile` surfaces, plus the adapted shell in `shell/`.

| Folder             | Source                              | What it is                                                                                 |
| ------------------ | ----------------------------------- | ------------------------------------------------------------------------------------------ |
| `corbel/`          | codeandchill/corbel-sales-dashboard | Full app shell: dock, tabs, dashboard, orders, settings                                    |
| `analytics-bento/` | romanvasnev/analytics-bento         | Revenue, sessions, category treemap, seasonality radar                                     |
| `finance-bento/`   | romanvasnev/finance-bento           | Net worth, allocation, KPIs, cash flow, crypto, stocks                                     |
| `web3-bento/`      | romanvasnev/web3-bento              | Dark portfolio tiles                                                                       |
| `shared/`          | —                                   | Hooks (`useMediaQuery`, `useMounted`, `useElementSize`), `cn`, the vasnev.art credit badge |

`theme.css` holds the shadcn-style tokens the bentos use, scoped to `.tpl-theme` (add `.dark` on an ancestor for dark). It is imported once in `app/globals.css`.

## Previews

`pnpm dev`, then open `/templates`. The routes live in `app/(dev)/templates/` and return 404 in production builds.

## Layout of each template

- `index.ts`: the public surface. Import from here, not from inner files.
- `types.ts`: props and data shapes.
- `sample-data.ts` (or `corbel/data/`): **placeholder figures only**. Real data comes from the API; "no business numbers in code" applies once adopted.
- `components/` (Corbel: `components/`, `dashboard/`, `orders/`, `settings/`, `shell/`, `locked/`): one component per file.
- `lib/`: formatting, easing, path helpers.

## Changes from the originals

- Everything was split into small files; behaviour and look are unchanged.
- **Finance bento was rewritten in React.** The original built its cards with `innerHTML` strings, which would be an XSS risk with partner-supplied names.
- React Compiler lint rules are satisfied: no state copied in effects, no ref reads during render, `useSyncExternalStore` for media queries.
- Values computed with trig or a sin-hash are rounded so server and browser render the same markup (no hydration warnings).

## Adopted so far

The portal frame adopts Corbel's shell: `shell/` holds the dock, top bar, pill tabs, toasts and menus, restyled to Melp tokens in `shell.css` (`--m-*`, black-and-white palette, Melp Red for the one primary action), logical properties, next-intl text, and real routes instead of in-memory views. Product cards render Corbel's `Land` component and its own card surfaces, with live account context and no sample business figures. Settings › Preferences uses Corbel's light/dark switch and colour palettes (`lib/appearance.ts` keeps the choice in cookies, the root layout renders it, and `shell.css` holds the dark `--m-*` tokens). Home reuses the gauge and the KPI tile look. Corbel's dashboard view, orders, notifications and `locked/` sketches remain preview-only. Credit to Code and Chill is kept in the adapted files.

## Before adopting a piece

- **Corbel's `locked/` pages** are sketches that advertise the paid Corbel template. Delete them; don't ship them.
- **Attribution.** The bentos are by vasnev.art (`CreditBadge`, the `credit` prop); Corbel is by Code and Chill. Check each licence on 21st.dev before shipping and keep credit where it is required.
- **Fonts.** The templates expect Geist, Geist Mono and Urbanist, which are not loaded; some labels fall back to a serif. Use Melp's fonts instead.
- **Text** is hard-coded English. Move it into `next-intl` messages.
- **CSS** uses physical properties (`left`, `pl-*`, `ml-*`). Switch to logical ones (`start`, `ps-*`, `ms-*`) for Arabic.
- Corbel injects its own stylesheet (`corbel/styles.ts`) and `--cb-*` tokens. Map those to Melp tokens rather than keeping a second theme.
