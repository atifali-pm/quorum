import { asc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Database } from "@/db/client";
import {
  directors,
  entities,
  officers,
  relationships,
} from "@/db/schema";
import type { EntityContext } from "./ai/types";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

export async function loadEntityContext(
  tx: Tx,
  entityId: string,
): Promise<EntityContext | null> {
  const [entity] = await tx
    .select()
    .from(entities)
    .where(eq(entities.id, entityId))
    .limit(1);
  if (!entity) return null;

  const parentEdge = alias(relationships, "parent_edge");
  const parentEntity = alias(entities, "parent_entity");
  const childEdge = alias(relationships, "child_edge");
  const childEntity = alias(entities, "child_entity");

  const parents = await tx
    .select({
      name: parentEntity.name,
      ownershipPct: parentEdge.ownershipPct,
    })
    .from(parentEdge)
    .innerJoin(parentEntity, eq(parentEntity.id, parentEdge.parentId))
    .where(eq(parentEdge.childId, entityId));

  const children = await tx
    .select({
      name: childEntity.name,
      ownershipPct: childEdge.ownershipPct,
    })
    .from(childEdge)
    .innerJoin(childEntity, eq(childEntity.id, childEdge.childId))
    .where(eq(childEdge.parentId, entityId));

  const officerRows = await tx
    .select({ name: officers.name, title: officers.title })
    .from(officers)
    .where(eq(officers.entityId, entityId))
    .orderBy(asc(officers.title));

  const directorRows = await tx
    .select({ name: directors.name, isChair: directors.isChair })
    .from(directors)
    .where(eq(directors.entityId, entityId))
    .orderBy(asc(directors.name));

  return {
    id: entity.id,
    name: entity.name,
    jurisdiction: entity.jurisdiction,
    entityType: entity.entityType,
    status: entity.status,
    formedAt: entity.formedAt,
    parents,
    children,
    officers: officerRows,
    directors: directorRows,
  };
}
