-- RLS for Phase 2 tables. resolution_templates is special: globally shared
-- templates (tenant_id NULL) are visible to everyone; tenant-specific
-- templates only to that tenant.

ALTER TABLE resolution_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE resolution_templates FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS resolution_templates_isolation ON resolution_templates;
CREATE POLICY resolution_templates_isolation ON resolution_templates
  USING (
    app_bypass_rls()
    OR tenant_id IS NULL
    OR tenant_id = app_current_tenant()
  )
  WITH CHECK (
    app_bypass_rls()
    OR tenant_id IS NULL
    OR tenant_id = app_current_tenant()
  );

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['resolutions', 'resolution_chunks'] LOOP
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

-- updated_at trigger for resolutions.
CREATE OR REPLACE FUNCTION resolutions_touch_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS resolutions_touch_updated_at ON resolutions;
CREATE TRIGGER resolutions_touch_updated_at
BEFORE UPDATE ON resolutions
FOR EACH ROW EXECUTE FUNCTION resolutions_touch_updated_at();

-- pgvector index for clause-level retrieval. HNSW handles small dimensions
-- and small row counts without a training step, unlike ivfflat.
CREATE INDEX IF NOT EXISTS resolution_chunks_embedding_hnsw
  ON resolution_chunks USING hnsw (embedding vector_cosine_ops);
