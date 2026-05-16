import { sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { embed } from "./embeddings";
import type { RetrievedClause } from "./types";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

const TOP_K = 4;
const SIMILARITY_FLOOR = 0.05;

/**
 * Retrieve the most similar clauses from past resolutions for this tenant.
 * Cosine similarity in pgvector is `1 - (a <=> b)`, so we order ascending by
 * the operator output and convert at the application layer.
 */
export async function retrieveClauses(
  tx: Tx,
  prompt: string,
  options?: { limit?: number; floor?: number; excludeResolutionId?: string },
): Promise<RetrievedClause[]> {
  const limit = options?.limit ?? TOP_K;
  const floor = options?.floor ?? SIMILARITY_FLOOR;
  const exclude = options?.excludeResolutionId;

  const { vector } = await embed(prompt);
  const vectorLiteral = `[${vector.join(",")}]`;

  // Drizzle's pg-core doesn't have a typed builder for the `<=>` operator;
  // a raw query keeps it tight and stable across drizzle versions.
  const rows = await tx.execute<{
    resolution_id: string;
    resolution_title: string;
    content: string;
    distance: number;
  }>(sql`
    SELECT
      rc.resolution_id AS resolution_id,
      r.title           AS resolution_title,
      rc.content        AS content,
      (rc.embedding <=> ${vectorLiteral}::vector) AS distance
    FROM resolution_chunks rc
    JOIN resolutions r ON r.id = rc.resolution_id
    ${exclude ? sql`WHERE rc.resolution_id <> ${exclude}` : sql``}
    ORDER BY rc.embedding <=> ${vectorLiteral}::vector
    LIMIT ${limit}
  `);

  return rows
    .map((row) => ({
      resolutionId: row.resolution_id,
      resolutionTitle: row.resolution_title,
      snippet: row.content,
      similarity: 1 - Number(row.distance),
    }))
    .filter((r) => r.similarity >= floor);
}
