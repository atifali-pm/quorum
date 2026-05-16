import Anthropic from "@anthropic-ai/sdk";
import { ANTHROPIC_MODEL, hasAnthropic } from "./config";
import { draftMock } from "./mock-drafter";
import { startTrace } from "./tracing";
import type { DraftInput, DraftResult } from "./types";

let _client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!_client) {
    _client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return _client;
}

const MOCK_MODEL = "quorum-mock-drafter@1";

function buildUserPrompt(input: DraftInput): string {
  const e = input.entity;
  const parents = e.parents.length
    ? e.parents
        .map((p) => `  - ${p.name} (owns ${trimPct(p.ownershipPct)}%)`)
        .join("\n")
    : "  - (no parent owners)";
  const children = e.children.length
    ? e.children
        .map((c) => `  - ${c.name} (owned ${trimPct(c.ownershipPct)}%)`)
        .join("\n")
    : "  - (no subsidiaries)";
  const officers = e.officers.length
    ? e.officers.map((o) => `  - ${o.name}, ${o.title}`).join("\n")
    : "  - (no officers on record)";
  const directors = e.directors.length
    ? e.directors
        .map((d) => `  - ${d.name}${d.isChair ? " (Chair)" : ""}`)
        .join("\n")
    : "  - (no directors on record)";
  const retrieved = input.retrieved.length
    ? input.retrieved
        .map(
          (r, i) =>
            `### Clause ${i + 1} (similarity ${r.similarity.toFixed(3)}, source: ${r.resolutionTitle})\n${r.snippet}`,
        )
        .join("\n\n")
    : "_No prior resolutions retrieved._";

  return [
    "## Entity",
    `- Name: ${e.name}`,
    `- Type: ${e.entityType}`,
    `- Jurisdiction: ${e.jurisdiction}`,
    `- Status: ${e.status}`,
    e.formedAt ? `- Formed: ${e.formedAt}` : null,
    "",
    "### Ownership",
    "Parents:",
    parents,
    "Subsidiaries:",
    children,
    "",
    "### Authority of record",
    "Directors:",
    directors,
    "Officers:",
    officers,
    "",
    "## Template scaffold",
    "```markdown",
    input.template.body,
    "```",
    "",
    "## Retrieved clauses from prior resolutions",
    retrieved,
    "",
    "## User request",
    input.prompt,
    "",
    "## Output format",
    "Return Markdown only. Begin with a level-1 heading that names the resolution. Follow the template's section order. Use formal legal voice. Cite retrieved clauses inline as `[1]`, `[2]` when you reuse their language. Do not invent facts about the entity not present above.",
  ]
    .filter(Boolean)
    .join("\n");
}

function trimPct(value: string): string {
  const n = Number(value);
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

function parseTitle(body: string, fallback: string): string {
  const match = body.match(/^#\s+(.+)$/m);
  return match ? match[1]!.trim() : fallback;
}

export async function draftResolution(input: DraftInput): Promise<DraftResult> {
  const trace = await startTrace({
    name: "draft-resolution",
    metadata: {
      entity: input.entity.name,
      jurisdiction: input.entity.jurisdiction,
      kind: input.kind,
      template: input.template.name,
      retrievedCount: input.retrieved.length,
    },
  });

  if (!hasAnthropic()) {
    const gen = trace.generation({
      name: "mock-draft",
      model: MOCK_MODEL,
      input: { prompt: input.prompt },
    });
    const { title, body } = draftMock(input);
    gen.end({ output: body });
    await trace.end({
      output: { title, bytes: body.length },
      metadata: { source: "mock" },
    });
    return { title, body, model: MOCK_MODEL };
  }

  const client = getClient();
  const userPrompt = buildUserPrompt(input);

  const gen = trace.generation({
    name: "claude-draft",
    model: ANTHROPIC_MODEL,
    input: { systemPrompt: input.template.systemPrompt, userPrompt },
  });

  const msg = await client.messages.create({
    model: ANTHROPIC_MODEL,
    max_tokens: 4096,
    // Cache the system prompt so repeated drafts against the same template
    // pay only for the user delta after the first call.
    system: [
      {
        type: "text",
        text: input.template.systemPrompt,
        cache_control: { type: "ephemeral" },
      },
    ],
    messages: [{ role: "user", content: userPrompt }],
  });

  const body = msg.content
    .filter((c): c is Anthropic.TextBlock => c.type === "text")
    .map((c) => c.text)
    .join("\n\n");
  const title = parseTitle(
    body,
    `${input.template.name} – ${input.entity.name}`,
  );

  gen.end({ output: body });
  await trace.end({
    output: { title, bytes: body.length },
    metadata: {
      source: "anthropic",
      model: ANTHROPIC_MODEL,
      inputTokens: msg.usage.input_tokens,
      cachedInputTokens: msg.usage.cache_read_input_tokens,
      outputTokens: msg.usage.output_tokens,
    },
  });

  return { title, body, model: ANTHROPIC_MODEL };
}
