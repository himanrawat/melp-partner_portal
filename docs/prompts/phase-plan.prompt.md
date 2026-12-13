# Prompt: write the phase-wise delivery plan for the Melp Partner Portal

Copy everything below the line into an AI coding agent (Claude Code or Codex CLI) started at the root of this repository.

---

You are a senior product engineer planning the build of the **Melp App Partner Portal**. Write a phase-wise delivery plan as one Markdown file at `docs/PHASES.md` in this repository. Engineers, the product owner and Melp's channel team will use it to plan and track the build, so it must be specific, buildable and honest about what is still undecided.

## 1. Read these sources first

Read each one before writing. Where they conflict, the newer decision wins; the order below runs from most to least authoritative.

1. `docs/PRODUCT.md`: users, purpose, operating rules, brand commitments, stack decisions and open questions. The source of truth.
2. `docs/melp-brand_guidelines/index.html`: colours, Inter type, logo rules, voice, and partner brand rules (partnership lockup, no "Melp" in ads without approval, 7-day revocation).
3. `docs/mockups/partner-home.html`: an exploratory mockup of the Home dashboard. **No UI has been approved.** Use it only to understand intended content and states, never as a design to follow. The plan must include a UI design and approval step before any screen is built.
4. `docs/partner-center.pdf`: Microsoft Partner Center documentation, 7,670 pages. A text extract may exist; otherwise run `pdftotext docs/partner-center.pdf` and grep it. Use it only as a functional reference: workspaces by role, Action Center, deal registration, earnings, roles. Never copy Microsoft-specific mechanics such as CSP direct bill, Azure thresholds or designations.

## 2. Decisions already made (do not reopen them)

**Program**

- Melp's 8 public partner tracks are grouped into 4 motions:
  - **Refer:** affiliate, referral.
  - **Sell:** reseller, distributor, service provider.
  - **Deliver:** services partner.
  - **Build:** technology alliance, platform developer.
- **Proposed economics.** Mark these as proposals pending finance in every place they appear:
  - Affiliate: 15/18/20% of first-12-month net collected revenue, stepped by qualified volume, 90-day attribution.
  - Referral: 10–15% one-time.
  - Reseller: 20/25/30% discount by tier, plus 5 points on an accepted registered incremental deal, capped at 35%.
  - Distributor: a 30–40% two-level pool.
  - Service provider: 25–35% wholesale.
  - Services partner: keeps its own fees.
  - Build: no default cash.
- **Tiers:** Registered → Enabled → Select. Gates differ by motion; tiers are reviewed every 6 months.
- **Deal registration:** pre-sale. Melp accepts or rejects within 2 business days. Protection lasts 90 days from acceptance, with one 30-day extension. One compensation owner per deal. Partners see only their own deals; the only exception is a distributor seeing deals its sub-resellers explicitly assign to it, with recorded consent and an audit trail.
- **Payouts:** monthly, USD 100 minimum carried forward. A payout becomes eligible after net cash is collected and the 60-day refund window passes. Tax and bank details are verified first. Partner companies generally file W-8BEN-E.
- **Accepted joint deals** (reseller, distributor, service provider, services, co-sell) offer a one-click Melp shared deal workspace. Referrals get status updates only; affiliates never get a workspace or customer data.
- **Named partners:** Redington and Tata Tele get manual accounts in Phase 1, pending contract and operating-model verification.

**Phases already agreed** (expand them; do not change their order or gates)

- **Launch gate (before Phase 1):** signed track schedules, a finance-approved price book, and named owners for CRM, billing, brand approval and access review.
- **Phase 1 (MVP):** Refer, Deliver and a pilot reseller cohort. Workspaces:
  - Home;
  - Apply and onboard (existing 4-step form → approval → e-signed agreement → tax and bank verification → training);
  - Deals and referrals, with manual CRM conflict checks;
  - Customers (read-only, for pilots);
  - Quotes and orders (manual, finance-approved);
  - Earnings ledger;
  - Enablement and certification;
  - Marketing kit, with brand-approval requests;
  - Affiliate links;
  - Support;
  - Team and settings;
  - plus a Melp-side admin console for the same records.
- **Gate 2:** one quarter of baseline metrics, named-partner contracts verified, and proven demand for automation.
- **Phase 2:**
  - distributor hierarchy and credit;
  - provisioning and a multi-tenant MSP console;
  - self-serve ordering and automated invoices and payouts;
  - MDF requests and claims;
  - CRM sync and automatic conflict detection;
  - tier auto-evaluation;
  - API keys and webhooks;
  - the technology alliance track.
- **Gate 3:** Build-tier thresholds set and an API security review process running.
- **Phase 3:**
  - integration marketplace;
  - self-serve developer portal and sandbox;
  - partner directory;
  - co-sell with technology partners;
  - an AI assistant over partner data.

**Stack** (verified by two independent reviews)

- One TypeScript monorepo (Turborepo + pnpm). Apps: `apps/portal` (Next.js App Router), `apps/admin` (Next.js) and `apps/api` (NestJS). Packages: `packages/ui` (Tailwind CSS v4 with Melp tokens), `packages/contracts` (Zod) and `packages/db`.
- PostgreSQL. The ORM is Drizzle or Prisma 8, chosen by a 2–3 day spike. BullMQ + Redis for jobs. Astryx is **not** used.
- Sign-in through Better Auth (Google/Microsoft), plus WorkOS only if partners need enterprise SSO. next-intl for 8 locales, including right-to-left Arabic.
- Payouts through Tipalti or Stripe Connect, after finance confirms. E-signature, email and S3 are chosen later.
- Zero-downtime deploys:
  - immutable versions with skew protection;
  - rolling or blue-green deploys with health checks;
  - graceful shutdown;
  - expand-and-contract migrations;
  - idempotent jobs;
  - feature flags with instant rollback;
  - 2 or more replicas across availability zones;
  - Multi-AZ Postgres and highly available Redis.
- **AI comes later,** on pgvector 0.8+ inside the same Postgres; there is no dedicated vector database now.
  - Store each document's owner, partner, visibility, version and deletion status from Phase 1.
  - Design every API action as a typed, permission-checked command, so the same commands become the AI's tools later.
  - Re-check live permissions before any text reaches the model, and again before showing a result or taking an action.

## 3. Write `docs/PHASES.md` with this structure

1. **Title, date and a two-sentence summary** of the plan and the next decision needed.
2. **Phase 0: Foundations.** Add this phase before the launch gate:
   - repository and CI/CD;
   - environments;
   - the ORM spike;
   - sign-in;
   - roles and row-level security;
   - UI design and approval: design the visual direction and key screens, and get sign-off before building them;
   - the design system in `packages/ui`, built from the approved design;
   - the audit log;
   - the zero-downtime deploy pipeline;
   - observability;
   - i18n scaffolding.
3. **For each gate:** its exit criteria as a checklist, and who signs it off (a role, not a person).
4. **For each phase (0, 1, 2, 3, plus "AI phase" inside Phase 3), use the same subsections:**
   - **Goal:** one sentence on the outcome.
   - **In scope / Out of scope:** tracks, workspaces and features.
   - **User stories:** grouped by role (partner admin, sales, finance, marketing; Melp channel manager, finance approver, brand approver, program admin). Write each as "As a …, I can …, so that …", with acceptance criteria.
   - **Screens:** list each screen, with its empty, error and loading states.
   - **Data model:** the entities and key fields added or changed in this phase. Store money as integer minor units in an append-only ledger.
   - **API:** the commands and queries this phase adds, each with its permission rule.
   - **Background jobs:** with their triggers and idempotency keys.
   - **Integrations:** the external services used, and what must be decided before using them.
   - **Non-functional requirements:** security and tenant isolation, WCAG 2.1 AA, the 8 locales and right-to-left layout, performance, and zero-downtime deploys.
   - **Testing:** unit, integration and end-to-end (Playwright). Include tests that prove partners cannot see each other's data.
   - **Metrics:** how this phase is judged. Targets are set after a one-quarter baseline; do not invent numbers.
   - **Risks and mitigations.**
   - **Dependencies:** on earlier phases, decisions or contracts.
   - **Exit checklist:** what must be true before the next gate.
5. **Cross-phase sections:**
   - **A timeline as a Mermaid Gantt chart.** Use relative weeks, label each duration "estimate", and show the gates as milestones.
   - **A RACI table** with columns per role, not per person.
   - **The open-questions list** from `docs/PRODUCT.md`, each with an owner role and the phase it blocks.
   - **A decision log:** decisions made so far, with dates.

## 4. Rules

- **Truth first.** Never invent rates, customers, metrics, dates or contract terms. Label proposed figures "proposed, pending finance". Label effort "estimate" and give it as a range.
- **No fabricated names.** Use only Redington and Tata Tele, and describe them as "working with Melp". Example companies must be clearly fictional.
- **Keep scope where it was agreed.** Do not pull Phase 2 or 3 features into Phase 1.
- **Write clearly.** Plain, short sentences in Melp's voice: clear, calm, no hype, no buzzwords. Write "Melp App" first, then "Melp". Never use Melp as a verb.
- **Use the right form.** Tables for comparisons; checklists (`- [ ]`) for exit criteria; numbered lists for sequences.
- **Cite sources.** Cite the file and section, or a `docs/partner-center.pdf` page or line, wherever a requirement comes from those sources.
- **Ask, don't guess.** If a source is missing or contradicts this prompt, stop and list the conflict at the top of the file rather than guessing.
- **Check before finishing.**
  - The file renders as valid Markdown, including the Mermaid block.
  - Every phase has every subsection.
  - Every gate has an exit checklist.
  - No unlabelled numbers appear.
- **Finish with a summary.** End with a short summary in chat: the file path, the phase count, and the top 5 open questions blocking Phase 1.
