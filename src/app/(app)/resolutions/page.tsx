import { PhasePlaceholder } from "@/components/phase-placeholder";

export const metadata = { title: "Resolutions" };

export default function ResolutionsPage() {
  return (
    <PhasePlaceholder
      kicker="Phase 2"
      title="AI resolution drafting"
      description="Board and shareholder resolutions drafted from a prompt. Template library on the side, clause-level retrieval over prior resolutions on the back, Anthropic Claude doing the long-context pass on the final draft."
      bullets={[
        "Template library: board resolution, shareholder resolution, written consent",
        "Clause-level retrieval over prior resolutions via pgvector",
        "Langfuse trace on every draft call so prompt quality is auditable",
      ]}
    />
  );
}
