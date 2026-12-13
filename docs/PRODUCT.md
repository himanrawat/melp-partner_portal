# Product

## Platform

web

## Stack

Styling uses Tailwind CSS v4 with Melp brand tokens. Astryx is not used (user decision, 2026-12-05, reversing the earlier choice). The rest of the stack is a proposal awaiting the user's decision: a monorepo with a Next.js frontend, a separate TypeScript API service, and PostgreSQL.

AI search and AI actions are planned for a later phase. Early look-and-feel mockups may be single HTML files.

## Users

Staff at Melp partner organizations, served by one role-aware Home:

- **Partner sales reps** register deals and referrals and check their status several times a week.
- **Partner admins and owners** run the Melp relationship: tier progress, earnings, team, agreements and brand approvals, checked weekly or monthly.
- **Partner finance** reviews earnings, payouts, and tax and bank details.
- Melp's own channel team works in a separate admin app on the same records: an existing application outside this repository that calls the portal's API. It is not the audience for the partner Home.

What a user sees depends on their role, as in Microsoft Partner Center, where workspaces appear according to permissions.

## Product Purpose

The Melp App Partner Portal turns Melp's public partner program into a managed one. Today, eight partner tracks all end in an inquiry form, with terms agreed case by case. The portal handles onboarding, pre-sale deal registration, earnings, enablement and co-marketing. Success means partners register deals early, see where every deal and payment stands without emailing Melp, and grow from Registered to Enabled to Select.

## Positioning

The portal is the partner relationship manager (PRM) layer. Melp App itself is the collaboration layer underneath: an accepted joint deal opens a Melp shared workspace with one click. Melp's own partner-collaboration page argues for this split, and the portal is Melp using its own product for its own channel.

## Operating Context

- **Four motions** over Melp's eight public tracks: Refer (affiliate, referral), Sell (reseller, distributor, service provider), Deliver (services partner), Build (technology alliance, platform developer).
- **Tiers:** Registered, Enabled, Select. Entry gates differ by motion, and tiers are reviewed every six months.
- **Deal registration:** pre-sale. Melp aims to accept within 2 business days. Protection lasts 90 days from acceptance, with one 30-day extension. There is one compensation owner per deal, and partners see only their own deals; the single exception is a distributor seeing deals its sub-resellers assign to it.
- **Earnings ledger:** accrued, eligible, held, paid. Payouts are monthly with a USD 100 minimum, once the customer's 60-day refund window has passed and tax and bank details are verified.
- **Functional reference:** Microsoft Partner Center (`docs/partner-center.pdf`). Borrowed patterns: workspaces grouped by role, Action Center (mandatory and recommended actions; transactional and promotional notifications), time-range filters, per-widget data-refresh notes, Inbound / Outbound / Favorites deal tabs, account picker, activity log.
- Full program design: the proposal doc at https://claude.ai/artifact/RjrVhJcUeWFmEQjczjxwfe

## Capabilities and Constraints

- Phase 1 workspaces: Home, Deals & referrals, Customers (pilot resellers), Quotes & orders (manual, finance-approved), Earnings, Enablement & certification, Marketing kit, Affiliate links, Support, Team & settings.
- Sign-in uses Google, Microsoft or Melp identity.
- Commission and discount rates are proposals still awaiting validation by finance. Do not present them as published terms.
- Undecided: the final rates, the Redington and Tata Tele contract models, data-hosting regions, and the price-book figures (melp.us/pricing currently contradicts itself).

## Brand Commitments

The Melp Brand Guidelines (`docs/melp-brand_guidelines/index.html`) are binding:

- **Colour:** Inter type. White and Ink #222020 lead. Melp Red #EE4136 is for the one primary action and attention moments only. Red 600 #D42F25 carries white text below 18px bold; Red 700 #B0241B is used for small red text. Accents are used sparingly, for status and charts: Blue #1F5FBF, Green #176E45, Amber #F5A524, AI Violet #5639C4.
- **Restrictions:** no pale red tints behind icons, buttons, chips or cards. Icons are ink or white with a 1.6px stroke and never sit on tinted tiles. All colour pairings meet WCAG 2.1 AA.
- **Logo:** never re-create it. Use only the supplied files, which are not yet in this repo.
- **Voice:** clear, calm, brief, human. Write "Melp App" first, then "Melp", and never use Melp as a verb. Trust claims are factual and link to melp.us/trust-center.
- **Simplicity bar** (user decision, 2026-12-05): the portal follows the familiar CRM pattern, built to HubSpot's level of craft and simplicity. Patterns studied in the user's HubSpot account:
  - a dark shell framing a rounded white canvas, with grouped navigation;
  - one coloured pill action per view;
  - sentence headlines that state status;
  - cards that pair one sentence with one action;
  - time-range chips on every widget, and empty states that explain themselves.

  HubSpot sets the bar for craft and simplicity only. Colours, type and assets stay Melp's.

- **Reference split:** Partner Center is the functional reference only. The portal's look is distinct and led by the Melp brand, not Fluent or Microsoft styling (user decision, 2026-12-05).

## Evidence on Hand

- Brand guidelines, with photography in `docs/melp-brand_guidelines/img/`.
- melp.us pages: partners, pricing, trust center.
- `docs/partner-center.pdf`.
- **Absent, never to be fabricated:** real partner names beyond Redington and Tata Tele (and those only as "working with Melp"), real customer data, testimonials, and partner metrics. Mockups use clearly fictional companies.

## Product Principles

1. Status without asking: every deal, payout and approval shows where it stands, who acts next and by when.
2. Role decides what comes first, but nothing a role is allowed to see is hidden.
3. Empty is a starting line: a new partner sees the next step, not a page of zeros.
4. Melp's collaboration layer is part of the portal, not a link out of it.
5. Precision over decoration: this is a tool used weekly, and brand lives in the details.

## Accessibility & Inclusion

WCAG 2.1 AA, as required by the brand guidelines. The site already ships in 8 locales (EN, AR, DE, ES, FR, HI, PT, VI), including right-to-left Arabic and Devanagari script.
