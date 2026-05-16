-- RLS for the Phase 1 governance tables. Pattern matches 001_rls.sql:
-- the row is visible iff the active tenant GUC matches its tenant_id, or
-- the system bypass GUC is on.

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'entities',
    'relationships',
    'officers',
    'directors',
    'share_ledger'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I_isolation ON %I', t, t);
    EXECUTE format(
      'CREATE POLICY %I_isolation ON %I '
      'USING (app_bypass_rls() OR tenant_id = app_current_tenant()) '
      'WITH CHECK (app_bypass_rls() OR tenant_id = app_current_tenant())',
      t, t
    );
  END LOOP;
END
$$;

-- Touch updated_at on entities for every UPDATE.
CREATE OR REPLACE FUNCTION entities_touch_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS entities_touch_updated_at ON entities;
CREATE TRIGGER entities_touch_updated_at
BEFORE UPDATE ON entities
FOR EACH ROW EXECUTE FUNCTION entities_touch_updated_at();
