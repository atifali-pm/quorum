import { PhasePlaceholder } from "@/components/phase-placeholder";

export const metadata = { title: "Entities" };

export default function EntitiesPage() {
  return (
    <PhasePlaceholder
      kicker="Phase 1"
      title="Entity graph"
      description="Parent and subsidiary tree, jurisdictions, officers, directors, and share ledger. Lands as a graph view on top of a tenant-scoped Drizzle model."
      bullets={[
        "entities, relationships, officers, directors, share_ledger tables",
        "React Flow visualisation of ownership chains",
        "Jurisdiction tagging on every entity",
      ]}
    />
  );
}
