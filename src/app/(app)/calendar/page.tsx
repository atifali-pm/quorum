import { PhasePlaceholder } from "@/components/phase-placeholder";

export const metadata = { title: "Calendar" };

export default function CalendarPage() {
  return (
    <PhasePlaceholder
      kicker="Phase 5"
      title="Compliance calendar"
      description="Per-jurisdiction filing deadlines with auto-generated document checklists. Ships alongside the filing-prep agent so a deadline lands with the packet it needs."
      bullets={[
        "Jurisdiction-aware filing rules (annual report, franchise tax, beneficial ownership)",
        "Reminder timeline with owner assignment",
        "Auto-generated checklist of required documents per filing",
      ]}
    />
  );
}
