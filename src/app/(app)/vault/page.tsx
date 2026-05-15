import { PhasePlaceholder } from "@/components/phase-placeholder";

export const metadata = { title: "Vault" };

export default function VaultPage() {
  return (
    <PhasePlaceholder
      kicker="Phase 3"
      title="Document vault with RAG Q&A"
      description="Charters, bylaws, stockholder agreements, board minutes. Upload, chunk clause-aware (not naive token-split), embed into pgvector, ask questions with citations linking back to the source paragraph."
      bullets={[
        "Cloudflare R2 or S3-compatible storage for raw documents",
        "Clause-aware chunker for legal text",
        "OpenAI text-embedding-3-small into pgvector with HNSW index",
        "Q&A endpoint with paragraph-level citations",
      ]}
    />
  );
}
