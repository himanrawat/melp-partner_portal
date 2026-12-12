-- Hand-written (ADR 0011): grants for the partner application. The policies
-- in 0017 decide which rows: an organization's admin (pending or active)
-- reads it and edits it while it is a draft; self sign-up creates the
-- draft; Melp staff read and approve it. Nobody deletes one.
GRANT SELECT, INSERT ON partner_application TO melp_app;
--> statement-breakpoint
GRANT UPDATE (status, draft, answers, track, saved_at, submitted_at, submitted_by, decided_at) ON partner_application TO melp_app;
