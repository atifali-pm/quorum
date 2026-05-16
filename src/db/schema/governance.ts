import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { tenants } from "./tenancy";

export const entityType = pgEnum("entity_type", [
  "corporation",
  "llc",
  "lp",
  "llp",
  "trust",
  "foundation",
  "branch",
]);

export const entityStatus = pgEnum("entity_status", [
  "active",
  "dissolved",
  "merged",
  "dormant",
]);

export const relationshipKind = pgEnum("relationship_kind", [
  "subsidiary",
  "branch",
  "affiliate",
]);

export const entities = pgTable(
  "entities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    entityType: entityType("entity_type").notNull().default("corporation"),
    jurisdiction: text("jurisdiction").notNull(),
    formedAt: date("formed_at", { mode: "string" }),
    status: entityStatus("status").notNull().default("active"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    tenantIdx: index("entities_tenant_idx").on(t.tenantId),
    nameIdx: index("entities_name_idx").on(t.tenantId, t.name),
  }),
);

export const relationships = pgTable(
  "relationships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id")
      .notNull()
      .references(() => entities.id, { onDelete: "cascade" }),
    childId: uuid("child_id")
      .notNull()
      .references(() => entities.id, { onDelete: "cascade" }),
    kind: relationshipKind("kind").notNull().default("subsidiary"),
    ownershipPct: numeric("ownership_pct", { precision: 6, scale: 3 })
      .notNull()
      .default("100"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    tenantIdx: index("relationships_tenant_idx").on(t.tenantId),
    parentIdx: index("relationships_parent_idx").on(t.parentId),
    childIdx: index("relationships_child_idx").on(t.childId),
    uniqEdge: unique("relationships_parent_child_uniq").on(t.parentId, t.childId),
    noSelf: check(
      "relationships_no_self_edge",
      sql`${t.parentId} <> ${t.childId}`,
    ),
    pctRange: check(
      "relationships_ownership_range",
      sql`${t.ownershipPct} >= 0 AND ${t.ownershipPct} <= 100`,
    ),
  }),
);

export const officers = pgTable(
  "officers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    entityId: uuid("entity_id")
      .notNull()
      .references(() => entities.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    title: text("title").notNull(),
    email: text("email"),
    appointedAt: date("appointed_at", { mode: "string" }),
    termEndsAt: date("term_ends_at", { mode: "string" }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    tenantIdx: index("officers_tenant_idx").on(t.tenantId),
    entityIdx: index("officers_entity_idx").on(t.entityId),
  }),
);

export const directors = pgTable(
  "directors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    entityId: uuid("entity_id")
      .notNull()
      .references(() => entities.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email"),
    isChair: boolean("is_chair").notNull().default(false),
    appointedAt: date("appointed_at", { mode: "string" }),
    termEndsAt: date("term_ends_at", { mode: "string" }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    tenantIdx: index("directors_tenant_idx").on(t.tenantId),
    entityIdx: index("directors_entity_idx").on(t.entityId),
  }),
);

export const shareLedger = pgTable(
  "share_ledger",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    entityId: uuid("entity_id")
      .notNull()
      .references(() => entities.id, { onDelete: "cascade" }),
    holderName: text("holder_name").notNull(),
    shareClass: text("share_class").notNull().default("Common"),
    shares: numeric("shares", { precision: 18, scale: 4 }).notNull(),
    issuedAt: date("issued_at", { mode: "string" }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    tenantIdx: index("share_ledger_tenant_idx").on(t.tenantId),
    entityIdx: index("share_ledger_entity_idx").on(t.entityId),
  }),
);

export const entitiesRelations = relations(entities, ({ many }) => ({
  parentsOf: many(relationships, { relationName: "parent" }),
  childrenOf: many(relationships, { relationName: "child" }),
  officers: many(officers),
  directors: many(directors),
  shareLedger: many(shareLedger),
}));

export const relationshipsRelations = relations(relationships, ({ one }) => ({
  parent: one(entities, {
    fields: [relationships.parentId],
    references: [entities.id],
    relationName: "parent",
  }),
  child: one(entities, {
    fields: [relationships.childId],
    references: [entities.id],
    relationName: "child",
  }),
}));

export const officersRelations = relations(officers, ({ one }) => ({
  entity: one(entities, {
    fields: [officers.entityId],
    references: [entities.id],
  }),
}));

export const directorsRelations = relations(directors, ({ one }) => ({
  entity: one(entities, {
    fields: [directors.entityId],
    references: [entities.id],
  }),
}));

export const shareLedgerRelations = relations(shareLedger, ({ one }) => ({
  entity: one(entities, {
    fields: [shareLedger.entityId],
    references: [entities.id],
  }),
}));
