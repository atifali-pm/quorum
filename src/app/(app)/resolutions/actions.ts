"use server";

import { eq, isNull, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  resolutionChunks,
  resolutionTemplates,
  resolutions,
} from "@/db/schema";
import { withTenant } from "@/db/tenant";
import { chunk } from "@/lib/ai/chunker";
import { draftResolution } from "@/lib/ai/claude";
import { embedMany } from "@/lib/ai/embeddings";
import { retrieveClauses } from "@/lib/ai/retrieval";
import { loadEntityContext } from "@/lib/entity-context";
import { requireTenant } from "@/lib/require-tenant";

const draftForm = z.object({
  templateId: z.string().uuid(),
  entityId: z.string().uuid(),
  prompt: z.string().trim().min(8).max(4000),
});

function readForm(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of formData.entries()) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

export async function createResolutionDraft(formData: FormData) {
  const { tenant, userId } = await requireTenant();
  const parsed = draftForm.parse(readForm(formData));

  const newId = await withTenant(tenant.id, async (tx) => {
    const [tpl] = await tx
      .select()
      .from(resolutionTemplates)
      .where(eq(resolutionTemplates.id, parsed.templateId))
      .limit(1);
    if (!tpl) throw new Error("Template not found");

    const entity = await loadEntityContext(tx, parsed.entityId);
    if (!entity) throw new Error("Entity not found");

    const retrieved = await retrieveClauses(tx, parsed.prompt, { limit: 4 });

    const { title, body, model } = await draftResolution({
      template: {
        id: tpl.id,
        kind: tpl.kind,
        name: tpl.name,
        body: tpl.body,
        systemPrompt: tpl.systemPrompt,
      },
      entity,
      prompt: parsed.prompt,
      kind: tpl.kind,
      retrieved,
    });

    const [inserted] = await tx
      .insert(resolutions)
      .values({
        tenantId: tenant.id,
        entityId: entity.id,
        templateId: tpl.id,
        kind: tpl.kind,
        title,
        prompt: parsed.prompt,
        body,
        status: "draft",
        modelUsed: model,
        createdById: userId,
      })
      .returning({ id: resolutions.id });
    if (!inserted) throw new Error("Failed to persist resolution");

    // Chunk + embed the freshly drafted body so it is searchable for future
    // drafts. The chunker is naive but ok for Phase 2.
    const pieces = chunk(body);
    if (pieces.length > 0) {
      const embs = await embedMany(pieces);
      await tx.insert(resolutionChunks).values(
        pieces.map((c, i) => ({
          tenantId: tenant.id,
          resolutionId: inserted.id,
          chunkIndex: i,
          content: c,
          embedding: embs[i]!.vector,
        })),
      );
    }

    return inserted.id;
  });

  revalidatePath("/resolutions");
  revalidatePath(`/resolutions/${newId}`);
  redirect(`/resolutions/${newId}`);
}

const updateForm = z.object({
  title: z.string().trim().min(1).max(280),
  body: z.string().trim().min(20),
  status: z.enum(["draft", "under_review", "finalized", "filed"]),
});

export async function updateResolution(
  resolutionId: string,
  formData: FormData,
) {
  const { tenant } = await requireTenant();
  const parsed = updateForm.parse(readForm(formData));

  await withTenant(tenant.id, async (tx) => {
    await tx
      .update(resolutions)
      .set({
        title: parsed.title,
        body: parsed.body,
        status: parsed.status,
      })
      .where(eq(resolutions.id, resolutionId));

    // Rebuild chunks since the body may have changed.
    await tx
      .delete(resolutionChunks)
      .where(eq(resolutionChunks.resolutionId, resolutionId));

    const pieces = chunk(parsed.body);
    if (pieces.length > 0) {
      const embs = await embedMany(pieces);
      await tx.insert(resolutionChunks).values(
        pieces.map((c, i) => ({
          tenantId: tenant.id,
          resolutionId,
          chunkIndex: i,
          content: c,
          embedding: embs[i]!.vector,
        })),
      );
    }
  });

  revalidatePath(`/resolutions/${resolutionId}`);
  revalidatePath("/resolutions");
}

export async function deleteResolution(resolutionId: string) {
  const { tenant } = await requireTenant();
  await withTenant(tenant.id, async (tx) =>
    tx.delete(resolutions).where(eq(resolutions.id, resolutionId)),
  );
  revalidatePath("/resolutions");
  redirect("/resolutions");
}

// Used by the new-resolution page to pick a starter template.
export async function listTemplatesForTenant(tenantId: string) {
  return withTenant(tenantId, async (tx) =>
    tx
      .select()
      .from(resolutionTemplates)
      .where(
        or(
          isNull(resolutionTemplates.tenantId),
          eq(resolutionTemplates.tenantId, tenantId),
        ),
      ),
  );
}
