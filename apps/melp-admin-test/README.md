# melp-admin-test (temporary)

A plain test page for the Melp staff API ([docs/STAFF_API.md](../../docs/STAFF_API.md)). It lets you run the partner flows end to end before Melp's real admin portal is connected. It is not that admin portal (ADR 0007). It is for local development only: every page returns "not found" in production.

It covers partner and join requests (accept with "allow members" and a role, or decline), creating a partner (the temporary password is shown once), organizations, their people, role changes, "allow members", the subdomain, and the partner application. The **Document** tab shows the staff API guide, read from `docs/STAFF_API.md` on each request, so the guide stays in `docs/` when this app is removed.

## Run it

1. In the repository `.env`, set `MELP_STAFF_API_TOKEN` (any 32+ character value locally) and restart the API.
2. Copy `.env.example` to `.env.local` here and set the same token. `MELP_API_URL` defaults to `http://localhost:3002`.
3. `pnpm --filter @melp/melp-admin-test dev`, then open http://localhost:3001.

The page calls the API from its server with the token. The token never reaches the browser.

## Remove it

Delete `apps/melp-admin-test`, run `pnpm install`, and remove the "Test page" section of `docs/STAFF_API.md`. Nothing else depends on it. The staff API and its documentation stay.
