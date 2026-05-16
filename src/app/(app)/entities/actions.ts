"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  directors,
  entities,
  officers,
  relationships,
  shareLedger,
} from "@/db/schema";
import { withTenant } from "@/db/tenant";
import { requireTenant } from "@/lib/require-tenant";

const entityTypes = [
  "corporation",
  "llc",
  "lp",
  "llp",
  "trust",
  "foundation",
  "branch",
] as const;
const entityStatuses = ["active", "dissolved", "merged", "dormant"] as const;
const relationshipKinds = ["subsidiary", "branch", "affiliate"] as const;

const optionalString = z
  .string()
  .trim()
  .max(2000)
  .optional()
  .transform((v) => (v && v.length > 0 ? v : null));

const optionalDate = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : null));

const entityForm = z.object({
  name: z.string().trim().min(1).max(200),
  entityType: z.enum(entityTypes),
  jurisdiction: z.string().trim().min(1).max(120),
  formedAt: optionalDate,
  status: z.enum(entityStatuses).default("active"),
  notes: optionalString,
});

function readForm(formData: FormData): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const [k, v] of formData.entries()) {
    out[k] = typeof v === "string" ? v : undefined;
  }
  return out;
}

export async function createEntity(formData: FormData) {
  const { tenant } = await requireTenant();
  const parsed = entityForm.parse(readForm(formData));
  const [row] = await withTenant(tenant.id, async (tx) =>
    tx
      .insert(entities)
      .values({
        tenantId: tenant.id,
        name: parsed.name,
        entityType: parsed.entityType,
        jurisdiction: parsed.jurisdiction,
        formedAt: parsed.formedAt,
        status: parsed.status,
        notes: parsed.notes,
      })
      .returning({ id: entities.id }),
  );
  revalidatePath("/entities");
  if (row) redirect(`/entities/${row.id}`);
}

export async function updateEntity(entityId: string, formData: FormData) {
  const { tenant } = await requireTenant();
  const parsed = entityForm.parse(readForm(formData));
  await withTenant(tenant.id, async (tx) =>
    tx
      .update(entities)
      .set({
        name: parsed.name,
        entityType: parsed.entityType,
        jurisdiction: parsed.jurisdiction,
        formedAt: parsed.formedAt,
        status: parsed.status,
        notes: parsed.notes,
      })
      .where(eq(entities.id, entityId)),
  );
  revalidatePath(`/entities/${entityId}`);
  revalidatePath("/entities");
  revalidatePath("/entities/graph");
}

export async function deleteEntity(entityId: string) {
  const { tenant } = await requireTenant();
  await withTenant(tenant.id, async (tx) =>
    tx.delete(entities).where(eq(entities.id, entityId)),
  );
  revalidatePath("/entities");
  revalidatePath("/entities/graph");
  redirect("/entities");
}

const relationshipForm = z.object({
  parentId: z.string().uuid(),
  childId: z.string().uuid(),
  kind: z.enum(relationshipKinds),
  ownershipPct: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,3})?$/u, "Must be a number 0-100 with up to 3 decimals")
    .refine((v) => {
      const n = Number(v);
      return n >= 0 && n <= 100;
    }, "Must be between 0 and 100"),
});

export async function createRelationship(formData: FormData) {
  const { tenant } = await requireTenant();
  const parsed = relationshipForm.parse(readForm(formData));
  if (parsed.parentId === parsed.childId) {
    throw new Error("An entity cannot own itself.");
  }
  await withTenant(tenant.id, async (tx) =>
    tx.insert(relationships).values({
      tenantId: tenant.id,
      parentId: parsed.parentId,
      childId: parsed.childId,
      kind: parsed.kind,
      ownershipPct: parsed.ownershipPct,
    }),
  );
  revalidatePath(`/entities/${parsed.parentId}`);
  revalidatePath(`/entities/${parsed.childId}`);
  revalidatePath("/entities/graph");
}

export async function deleteRelationship(relationshipId: string) {
  const { tenant } = await requireTenant();
  await withTenant(tenant.id, async (tx) =>
    tx
      .delete(relationships)
      .where(
        and(
          eq(relationships.id, relationshipId),
          eq(relationships.tenantId, tenant.id),
        ),
      ),
  );
  revalidatePath("/entities/graph");
}

const officerForm = z.object({
  entityId: z.string().uuid(),
  name: z.string().trim().min(1).max(200),
  title: z.string().trim().min(1).max(120),
  email: optionalString,
  appointedAt: optionalDate,
  termEndsAt: optionalDate,
  notes: optionalString,
});

export async function createOfficer(formData: FormData) {
  const { tenant } = await requireTenant();
  const parsed = officerForm.parse(readForm(formData));
  await withTenant(tenant.id, async (tx) =>
    tx.insert(officers).values({
      tenantId: tenant.id,
      entityId: parsed.entityId,
      name: parsed.name,
      title: parsed.title,
      email: parsed.email,
      appointedAt: parsed.appointedAt,
      termEndsAt: parsed.termEndsAt,
      notes: parsed.notes,
    }),
  );
  revalidatePath(`/entities/${parsed.entityId}`);
}

export async function deleteOfficer(officerId: string, entityId: string) {
  const { tenant } = await requireTenant();
  await withTenant(tenant.id, async (tx) =>
    tx.delete(officers).where(eq(officers.id, officerId)),
  );
  revalidatePath(`/entities/${entityId}`);
}

const directorForm = z.object({
  entityId: z.string().uuid(),
  name: z.string().trim().min(1).max(200),
  email: optionalString,
  isChair: z
    .union([z.literal("on"), z.literal("true"), z.string()])
    .optional()
    .transform((v) => v === "on" || v === "true"),
  appointedAt: optionalDate,
  termEndsAt: optionalDate,
  notes: optionalString,
});

export async function createDirector(formData: FormData) {
  const { tenant } = await requireTenant();
  const parsed = directorForm.parse(readForm(formData));
  await withTenant(tenant.id, async (tx) =>
    tx.insert(directors).values({
      tenantId: tenant.id,
      entityId: parsed.entityId,
      name: parsed.name,
      email: parsed.email,
      isChair: parsed.isChair,
      appointedAt: parsed.appointedAt,
      termEndsAt: parsed.termEndsAt,
      notes: parsed.notes,
    }),
  );
  revalidatePath(`/entities/${parsed.entityId}`);
}

export async function deleteDirector(directorId: string, entityId: string) {
  const { tenant } = await requireTenant();
  await withTenant(tenant.id, async (tx) =>
    tx.delete(directors).where(eq(directors.id, directorId)),
  );
  revalidatePath(`/entities/${entityId}`);
}

const shareForm = z.object({
  entityId: z.string().uuid(),
  holderName: z.string().trim().min(1).max(200),
  shareClass: z.string().trim().min(1).max(80),
  shares: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,4})?$/u, "Must be a number with up to 4 decimals"),
  issuedAt: optionalDate,
  notes: optionalString,
});

export async function createShareEntry(formData: FormData) {
  const { tenant } = await requireTenant();
  const parsed = shareForm.parse(readForm(formData));
  await withTenant(tenant.id, async (tx) =>
    tx.insert(shareLedger).values({
      tenantId: tenant.id,
      entityId: parsed.entityId,
      holderName: parsed.holderName,
      shareClass: parsed.shareClass,
      shares: parsed.shares,
      issuedAt: parsed.issuedAt,
      notes: parsed.notes,
    }),
  );
  revalidatePath(`/entities/${parsed.entityId}`);
}

export async function deleteShareEntry(shareId: string, entityId: string) {
  const { tenant } = await requireTenant();
  await withTenant(tenant.id, async (tx) =>
    tx.delete(shareLedger).where(eq(shareLedger.id, shareId)),
  );
  revalidatePath(`/entities/${entityId}`);
}
