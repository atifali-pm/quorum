// Q&A engine: retrieve relevant chunks, ask Claude (or the mock) to answer
// citing them. Same mock-by-default contract as Phase 2: works offline.

import Anthropic from "@anthropic-ai/sdk";
import { sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import {
  ANTHROPIC_MODEL,
  hasAnthropic,
} from "../ai/config";
import { embed } from "../ai/embeddings";
import { startTrace } from "../ai/tracing";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

const QA_SYSTEM_PROMPT = `You are a corporate-governance assistant answering questions about a company's governance documents (charters, bylaws, board minutes, stockholder agreements).

Rules:
- Answer in plain English suitable for in-house counsel.
- Ground every claim in the provided clauses. Cite them inline as [1], [2], etc., matching the clause order shown.
- If the clauses do not answer the question, say so explicitly. Do not speculate.
- Keep the answer under 220 words unless the question genuinely needs more.
- Output Markdown only.`;

export type RetrievedDocChunk = {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  documentKind: string;
  chunkIndex: number;
  heading: string | null;
  pageNumber: number | null;
  content: string;
  similarity: number;
};

export type QaResult = {
  answer: string;
  citations: RetrievedDocChunk[];
  model: string;
};

const TOP_K = 5;
const SIMILARITY_FLOOR = 0.05;
const MOCK_MODEL = "quorum-mock-qa@1";

export async function retrieveDocChunks(
  tx: Tx,
  question: string,
  options?: { documentId?: string; limit?: number; floor?: number },
): Promise<RetrievedDocChunk[]> {
  const limit = options?.limit ?? TOP_K;
  const floor = options?.floor ?? SIMILARITY_FLOOR;
  const { vector } = await embed(question);
  const vectorLiteral = `[${vector.join(",")}]`;

  const rows = await tx.execute<{
    id: string;
    document_id: string;
    document_title: string;
    document_kind: string;
    chunk_index: number;
    heading: string | null;
    page_number: number | null;
    content: string;
    distance: number;
  }>(sql`
    SELECT
      dc.id              AS id,
      dc.document_id     AS document_id,
      d.title            AS document_title,
      d.kind             AS document_kind,
      dc.chunk_index     AS chunk_index,
      dc.heading         AS heading,
      dc.page_number     AS page_number,
      dc.content         AS content,
      (dc.embedding <=> ${vectorLiteral}::vector) AS distance
    FROM document_chunks dc
    JOIN documents d ON d.id = dc.document_id
    ${options?.documentId ? sql`WHERE dc.document_id = ${options.documentId}` : sql``}
    ORDER BY dc.embedding <=> ${vectorLiteral}::vector
    LIMIT ${limit}
  `);

  return rows
    .map((row) => ({
      chunkId: row.id,
      documentId: row.document_id,
      documentTitle: row.document_title,
      documentKind: row.document_kind,
      chunkIndex: row.chunk_index,
      heading: row.heading,
      pageNumber: row.page_number,
      content: row.content,
      similarity: 1 - Number(row.distance),
    }))
    .filter((r) => r.similarity >= floor);
}

function clausesBlock(citations: RetrievedDocChunk[]): string {
  if (citations.length === 0) return "_No clauses retrieved._";
  return citations
    .map((c, i) => {
      const meta = [
        c.documentTitle,
        c.heading,
        c.pageNumber ? `page ${c.pageNumber}` : null,
      ]
        .filter(Boolean)
        .join(" · ");
      return `### Clause [${i + 1}]  (${meta})\n${c.content}`;
    })
    .join("\n\n");
}

function mockAnswer(
  question: string,
  citations: RetrievedDocChunk[],
): string {
  if (citations.length === 0) {
    return `The vault does not contain a clause that directly answers this question. Upload a relevant document and ask again.`;
  }
  const focus = citations[0]!;
  const supportingIdx = citations.length > 1 ? "[1] and [2]" : "[1]";
  const heading = focus.heading ? ` (${focus.heading})` : "";
  return `Based on the clauses retrieved from the vault, the most relevant provision is in **${focus.documentTitle}**${heading}, which states:

> ${focus.content.replace(/\s+/g, " ").slice(0, 300)}${focus.content.length > 300 ? "..." : ""}

That, combined with the surrounding clauses ${supportingIdx}, suggests the following plain-English answer:

The governance documents address "${question.slice(0, 100)}${question.length > 100 ? "..." : ""}" primarily through ${citations.length} retrieved clause${citations.length === 1 ? "" : "s"}. Review the cited clauses in full before relying on this answer; the local mock drafter is a fallback when no Anthropic API key is configured, so the prose above is heuristic only.

This response is generated locally because no \`ANTHROPIC_API_KEY\` is set. Set the key in \`.env.local\` for the real Sonnet 4.6 answer.`;
}

let _client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!_client) {
    _client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return _client;
}

export async function answerQuestion(
  tx: Tx,
  input: {
    question: string;
    documentId?: string;
    entityName?: string | null;
  },
): Promise<QaResult> {
  const citations = await retrieveDocChunks(tx, input.question, {
    documentId: input.documentId,
    limit: 5,
  });

  const trace = await startTrace({
    name: "vault-qa",
    metadata: {
      documentScope: input.documentId ?? "all",
      retrievedCount: citations.length,
      entity: input.entityName ?? null,
    },
  });

  if (!hasAnthropic()) {
    const gen = trace.generation({
      name: "mock-qa",
      model: MOCK_MODEL,
      input: { question: input.question },
    });
    const answer = mockAnswer(input.question, citations);
    gen.end({ output: answer });
    await trace.end({
      output: { bytes: answer.length },
      metadata: { source: "mock" },
    });
    return { answer, citations, model: MOCK_MODEL };
  }

  const userPrompt = [
    input.entityName ? `Entity in question: **${input.entityName}**` : null,
    "",
    "## Retrieved clauses",
    clausesBlock(citations),
    "",
    "## Question",
    input.question,
    "",
    "Answer in Markdown. Cite clauses inline as [n].",
  ]
    .filter(Boolean)
    .join("\n");

  const gen = trace.generation({
    name: "claude-qa",
    model: ANTHROPIC_MODEL,
    input: { systemPrompt: QA_SYSTEM_PROMPT, userPrompt },
  });

  const msg = await getClient().messages.create({
    model: ANTHROPIC_MODEL,
    max_tokens: 1024,
    system: [
      {
        type: "text",
        text: QA_SYSTEM_PROMPT,
        cache_control: { type: "ephemeral" },
      },
    ],
    messages: [{ role: "user", content: userPrompt }],
  });

  const answer = msg.content
    .filter((c): c is Anthropic.TextBlock => c.type === "text")
    .map((c) => c.text)
    .join("\n\n");

  gen.end({ output: answer });
  await trace.end({
    output: { bytes: answer.length },
    metadata: {
      source: "anthropic",
      model: ANTHROPIC_MODEL,
      inputTokens: msg.usage.input_tokens,
      cachedInputTokens: msg.usage.cache_read_input_tokens,
      outputTokens: msg.usage.output_tokens,
    },
  });

  return { answer, citations, model: ANTHROPIC_MODEL };
}
