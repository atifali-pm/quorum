"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { documentChunks, documents } from "@/db/schema";
import { withTenant } from "@/db/tenant";
import { embedMany } from "@/lib/ai/embeddings";
import { requireTenant } from "@/lib/require-tenant";
import { getStorage } from "@/lib/storage/local";
import { chunkDocument } from "@/lib/vault/chunker";
import { extractContent } from "@/lib/vault/extract";

const MAX_BYTES = 20 * 1024 * 1024;
const ACCEPTED = new Set([
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/html",
  "application/octet-stream",
]);

const documentKinds = [
  "charter",
  "bylaws",
  "board_minutes",
  "stockholder_agreement",
  "shareholder_agreement",
  "operating_agreement",
  "resolution",
  "policy",
  "other",
] as const;

const uploadForm = z.object({
  title: z.string().trim().min(1).max(280),
  kind: z.enum(documentKinds),
  entityId: z
    .string()
    .uuid()
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v : null)),
});

export async function uploadDocument(formData: FormData) {
  const { tenant, userId } = await requireTenant();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    throw new Error("Please choose a file to upload.");
  }
  if (file.size > MAX_BYTES) {
    throw new Error(
      `File too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Max 20 MB.`,
    );
  }
  const mime = file.type || "application/octet-stream";
  if (!ACCEPTED.has(mime) && !file.name.match(/\.(pdf|md|txt|html)$/i)) {
    throw new Error(
      "Unsupported file type. Accepts PDF, Markdown, plain text, or HTML.",
    );
  }

  const parsed = uploadForm.parse({
    title: String(formData.get("title") ?? "").trim(),
    kind: String(formData.get("kind") ?? "other"),
    entityId: String(formData.get("entityId") ?? ""),
  });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const stored = await getStorage().put({
    tenantId: tenant.id,
    filename: file.name,
    mimeType: mime,
    bytes,
  });

  const extracted = await extractContent(bytes, mime, file.name);
  if (!extracted.text.trim()) {
    await getStorage().remove(stored.key);
    throw new Error(
      "Could not extract any text from this file. Scanned PDFs without OCR are not supported in Phase 3.",
    );
  }

  const pieces = chunkDocument(extracted.text, extracted.pageOffsets);
  const embs =
    pieces.length > 0 ? await embedMany(pieces.map((p) => p.content)) : [];

  const docId = await withTenant(tenant.id, async (tx) => {
    const [doc] = await tx
      .insert(documents)
      .values({
        tenantId: tenant.id,
        entityId: parsed.entityId,
        title: parsed.title,
        filename: stored.filename,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        storagePath: stored.key,
        kind: parsed.kind,
        status: "ready",
        pageCount: extracted.pageCount,
        extractedText: extracted.text,
        uploadedById: userId,
      })
      .returning({ id: documents.id });
    if (!doc) throw new Error("Failed to persist document");

    if (pieces.length > 0) {
      await tx.insert(documentChunks).values(
        pieces.map((p, i) => ({
          tenantId: tenant.id,
          documentId: doc.id,
          chunkIndex: p.chunkIndex,
          content: p.content,
          heading: p.heading,
          charStart: p.charStart,
          charEnd: p.charEnd,
          pageNumber: p.pageNumber,
          embedding: embs[i]!.vector,
        })),
      );
    }
    return doc.id;
  });

  revalidatePath("/vault");
  revalidatePath(`/vault/${docId}`);
  redirect(`/vault/${docId}`);
}

export async function deleteDocument(documentId: string) {
  const { tenant } = await requireTenant();
  const storagePath = await withTenant(tenant.id, async (tx) => {
    const [row] = await tx
      .select({ storagePath: documents.storagePath })
      .from(documents)
      .where(eq(documents.id, documentId))
      .limit(1);
    if (!row) return null;
    await tx.delete(documents).where(eq(documents.id, documentId));
    return row.storagePath;
  });

  if (storagePath) await getStorage().remove(storagePath).catch(() => undefined);

  revalidatePath("/vault");
  redirect("/vault");
}

const askForm = z.object({
  question: z.string().trim().min(4).max(2000),
  documentId: z
    .string()
    .uuid()
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v : null)),
});

/**
 * Encodes the question into a search param and redirects. The destination
 * page runs retrieval + LLM during render so its result streams into the
 * RSC payload. Persisting Q&A history is a later-phase item; ephemeral
 * questions are fine here.
 */
export async function askVault(formData: FormData) {
  await requireTenant();
  const parsed = askForm.parse({
    question: String(formData.get("question") ?? ""),
    documentId: String(formData.get("documentId") ?? ""),
  });

  const params = new URLSearchParams({ q: parsed.question });
  const base = parsed.documentId ? `/vault/${parsed.documentId}` : "/vault";
  redirect(`${base}?${params.toString()}`);
}
