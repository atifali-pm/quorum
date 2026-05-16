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

/**
 * Deterministic 1536-dim embedding seeded from the SHA-256 of the text.
 * Same input always returns the same vector, so retrieval is exercised
 * end-to-end even without an API key. Vectors are L2-normalised so cosine
 * similarity behaves the way pgvector's `<=>` expects.
 */
function mockEmbedding(text: string): number[] {
  const out = new Float64Array(EMBEDDING_DIMENSIONS);
  let seed = createHash("sha256").update(text).digest();

  // Mix the seed into the vector via an xorshift PRNG that we re-seed every
  // 32 entries by hashing again. Cheap, stable, and spreads the signal.
  let block = 0;
  while (block * 32 < EMBEDDING_DIMENSIONS) {
    let a = seed.readUInt32LE(0) || 1;
    let b = seed.readUInt32LE(4) || 2;
    for (let i = 0; i < 32 && block * 32 + i < EMBEDDING_DIMENSIONS; i++) {
      // xorshift32
      a ^= a << 13;
      a ^= a >>> 17;
      a ^= a << 5;
      b ^= b << 11;
      b ^= b >>> 19;
      b ^= b << 8;
      const v = ((a ^ b) >>> 0) / 0xffffffff;
      out[block * 32 + i] = v * 2 - 1;
    }
    seed = createHash("sha256")
      .update(seed)
      .update(Buffer.from([block]))
      .digest();
    block += 1;
  }

  // L2 normalise so cosine = dot product on the index side too.
  let norm = 0;
  for (let i = 0; i < out.length; i++) {
    const v = out[i] ?? 0;
    norm += v * v;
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
