-- Custom SQL migration file, put your code below! --
-- Phase 0 model postlude: generated tables in 0010, manually reviewed access and immutability here.
ALTER TABLE audit_event FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE calculation FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE calculation_rule FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE rule_approval FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT ON audit_event TO melp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON calculation, calculation_rule TO melp_app;
--> statement-breakpoint
CREATE TRIGGER audit_event_append_only BEFORE UPDATE OR DELETE ON audit_event
  FOR EACH ROW EXECUTE FUNCTION forbid_change();
--> statement-breakpoint
CREATE TRIGGER calculation_append_only BEFORE UPDATE OR DELETE ON calculation
  FOR EACH ROW EXECUTE FUNCTION forbid_change();
--> statement-breakpoint
CREATE TRIGGER calculation_rule_append_only BEFORE UPDATE OR DELETE ON calculation_rule
  FOR EACH ROW EXECUTE FUNCTION forbid_change();
--> statement-breakpoint
CREATE TRIGGER rule_approval_append_only BEFORE UPDATE OR DELETE ON rule_approval
  FOR EACH ROW EXECUTE FUNCTION forbid_change();
