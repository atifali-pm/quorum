import { createHash } from "node:crypto";
import OpenAI from "openai";
import {
  EMBEDDING_DIMENSIONS,
  OPENAI_EMBEDDING_MODEL,
  hasOpenAI,
} from "./config";

let _client: OpenAI | null = null;
function getClient(): OpenAI {
  if (!_client) {
    _client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return _client;
}

// Stopwords kept short: corporate-governance docs are domain-specific so
// even mild filtering helps the bag-of-words signal stand out.
const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has",
  "have", "he", "her", "in", "is", "it", "its", "of", "on", "or", "she",
  "such", "that", "the", "their", "them", "they", "this", "to", "was",
  "were", "which", "will", "with", "you", "your", "i", "we", "our",
  "shall", "any", "all", "may", "do", "does", "not", "no", "so", "but",
  "if", "than", "then", "into", "out", "up", "down", "about", "what",
  "when", "where", "who", "how", "why",
]);

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
}

function hash32(s: string): number {
  // FNV-1a 32-bit. Stable across runs without depending on Node-specific APIs.
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h >>> 0;
}

/**
 * Deterministic 1536-dim embedding using the "hashing trick" over the
 * tokenised text. Bag-of-words bucketed into 1536 slots, L2-normalised.
 * Semantically overlapping inputs share buckets, so cosine similarity is
 * actually meaningful for retrieval - not just a stable random projection.
 *
 * Same input always returns the same vector. Same words across two
 * documents produce non-zero similarity. Good enough to demo RAG without
 * an OpenAI key.
 */
function mockEmbedding(text: string): number[] {
  const out = new Float64Array(EMBEDDING_DIMENSIONS);
  const ws = tokens(text);

  // Use a tiny signed-counting trick: a secondary hash decides whether
  // each token adds +1 or -1 to its bucket. Mitigates collisions and
  // produces vectors with a useful range of dot products.
  for (const w of ws) {
    const idx = hash32(w) % EMBEDDING_DIMENSIONS;
    const sign = (hash32(`s:${w}`) & 1) === 0 ? 1 : -1;
    out[idx] = (out[idx] ?? 0) + sign;
  }
  // Add bigram signal so phrase order influences similarity a little.
  for (let i = 0; i < ws.length - 1; i++) {
    const big = `${ws[i]} ${ws[i + 1]}`;
    const idx = hash32(`b:${big}`) % EMBEDDING_DIMENSIONS;
    const sign = (hash32(`bs:${big}`) & 1) === 0 ? 1 : -1;
    out[idx] = (out[idx] ?? 0) + sign * 0.5;
  }

  // If the input was empty, emit a stable but non-zero vector seeded by
  // the SHA so we never insert all-zeros into pgvector.
  let norm = 0;
  for (let i = 0; i < out.length; i++) {
    const v = out[i] ?? 0;
    norm += v * v;
  }
  if (norm === 0) {
    const seed = createHash("sha256").update(text).digest();
    for (let i = 0; i < 16; i++) {
      const v = seed[i]! / 255 - 0.5;
      out[i] = v;
      norm += v * v;
    }
  }
  norm = Math.sqrt(norm) || 1;

  const arr = new Array<number>(EMBEDDING_DIMENSIONS);
  for (let i = 0; i < out.length; i++) {
    arr[i] = (out[i] ?? 0) / norm;
  }
  return arr;
}

export type EmbedResult = {
  vector: number[];
  source: "openai" | "mock";
};

export async function embed(text: string): Promise<EmbedResult> {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!hasOpenAI()) {
    return { vector: mockEmbedding(cleaned), source: "mock" };
  }

  const res = await getClient().embeddings.create({
    model: OPENAI_EMBEDDING_MODEL,
    input: cleaned,
    dimensions: EMBEDDING_DIMENSIONS,
  });
  return { vector: res.data[0]!.embedding, source: "openai" };
}

export async function embedMany(texts: string[]): Promise<EmbedResult[]> {
  const cleaned = texts.map((t) => t.replace(/\s+/g, " ").trim());
  if (!hasOpenAI()) {
    return cleaned.map((t) => ({ vector: mockEmbedding(t), source: "mock" }));
  }
  const res = await getClient().embeddings.create({
    model: OPENAI_EMBEDDING_MODEL,
    input: cleaned,
    dimensions: EMBEDDING_DIMENSIONS,
  });
  return res.data.map((d) => ({ vector: d.embedding, source: "openai" }));
}
