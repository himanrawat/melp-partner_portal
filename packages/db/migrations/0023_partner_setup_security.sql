-- Hand-written (ADR 0013): grants for the partner agreement and payout
-- details. The policies in 0022 decide which rows: the accepted admin accepts
-- the agreement once (it never changes) and members read it; admins and
-- finance members send payout details; only Melp staff verify or reject them.
GRANT SELECT, INSERT ON partner_agreement TO melp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON partner_payout TO melp_app;
--> statement-breakpoint
GRANT UPDATE (status, tax_id, account_holder, account, bank_code, submitted_at, submitted_by, decided_at, reason, updated_at) ON partner_payout TO melp_app;
