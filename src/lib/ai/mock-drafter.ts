// Deterministic fallback drafter used when ANTHROPIC_API_KEY is not set.
// Produces a multi-section resolution that looks plausible for screenshots
// and demos. NOT a substitute for the real model in any compliance context.

import type { DraftInput } from "./types";

const KIND_TITLES: Record<string, string> = {
  board: "Resolution of the Board of Directors",
  shareholder: "Resolution of the Shareholders",
  written_consent: "Action by Written Consent",
  officer_consent: "Officer's Certificate of Resolution",
  unanimous_written_consent: "Unanimous Written Consent",
};

function bulletize(prompt: string): string[] {
  // Very rough: split the user prompt into 2-4 resolution items.
  const sentences = prompt
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length === 0) {
    return [prompt.trim() || "the matters described herein"];
  }
  return sentences.slice(0, 4);
}

export function draftMock(input: DraftInput): {
  title: string;
  body: string;
} {
  const today = new Date().toISOString().slice(0, 10);
  const heading = KIND_TITLES[input.kind] ?? "Resolution";
  const items = bulletize(input.prompt);

  const directorBlock = input.entity.directors.length
    ? input.entity.directors
        .map((d) => `- ${d.name}${d.isChair ? " (Chair)" : ""}`)
        .join("\n")
    : "- (No directors of record)";

  const officerBlock = input.entity.officers.length
    ? input.entity.officers.map((o) => `- ${o.name}, ${o.title}`).join("\n")
    : "- (No officers of record)";

  const citations =
    input.retrieved.length > 0
      ? input.retrieved
          .map(
            (c, i) =>
              `> [${i + 1}] ${c.snippet.slice(0, 220)}${c.snippet.length > 220 ? "..." : ""}\n>\n> *Source: ${c.resolutionTitle}*`,
          )
          .join("\n\n")
      : "_No prior resolutions retrieved._";

  const resolutionItems = items
    .map(
      (s, i) =>
        `**${roman(i + 1)}.** RESOLVED, that ${decapitalize(s).replace(/\.$/u, "")}; and it is further`,
    )
    .join("\n\n");

  return {
    title: synthesizeTitle(input),
    body: `# ${heading}

**${input.entity.name}** (the "Company")
${input.entity.jurisdiction} · ${today}

---

## Recitals

WHEREAS, the Company is a duly organised ${entityTypePhrase(input.entity.entityType)} under the laws of ${input.entity.jurisdiction}; and

WHEREAS, the ${authorityPhrase(input.kind)} has considered the matter referenced in the request below and has determined it advisable and in the best interests of the Company:

> ${input.prompt.trim() || "the matters described herein"}

## Resolved

${resolutionItems}

**FINAL.** RESOLVED, that the appropriate officers of the Company be, and each of them hereby is, authorised, empowered, and directed, in the name and on behalf of the Company, to take any and all such further actions, to execute and deliver such other agreements, certificates, instruments, and documents, and to pay such fees and expenses, as such officer or officers may deem necessary, appropriate, or advisable to effect the intent of the foregoing resolutions.

## Authority of record

**Directors of the Company**
${directorBlock}

**Officers of the Company**
${officerBlock}

## Sources retrieved from the resolution vault

${citations}

---

_Drafted by Quorum AI on ${today}. This is a working draft prepared from a deterministic local model; review by counsel is required prior to execution._
`,
  };
}

function synthesizeTitle(input: DraftInput): string {
  const prompt = input.prompt.trim();
  if (!prompt) return `${kindLabel(input.kind)} – ${input.entity.name}`;
  const first = prompt.split(/[.!?\n]/)[0]!.trim();
  const shortened = first.length > 80 ? `${first.slice(0, 77)}...` : first;
  return `${kindLabel(input.kind)}: ${capitalize(shortened)}`;
}

function kindLabel(kind: string): string {
  return kind
    .split("_")
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(" ");
}

function entityTypePhrase(t: string): string {
  const map: Record<string, string> = {
    corporation: "corporation",
    llc: "limited liability company",
    lp: "limited partnership",
    llp: "limited liability partnership",
    trust: "trust",
    foundation: "foundation",
    branch: "branch",
  };
  return map[t] ?? "entity";
}

function authorityPhrase(kind: string): string {
  switch (kind) {
    case "board":
    case "written_consent":
    case "unanimous_written_consent":
      return "Board of Directors";
    case "shareholder":
      return "Shareholders";
    case "officer_consent":
      return "Officer";
    default:
      return "Board";
  }
}

function decapitalize(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function roman(n: number): string {
  const r = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
  return r[n] ?? String(n);
}
