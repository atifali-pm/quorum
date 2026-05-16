-- RLS for Phase 3 vault tables.

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['documents', 'document_chunks'] LOOP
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

-- HNSW cosine index for vault retrieval.
CREATE INDEX IF NOT EXISTS document_chunks_embedding_hnsw
  ON document_chunks USING hnsw (embedding vector_cosine_ops);
