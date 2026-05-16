import { relations } from "drizzle-orm";
import {
  customType,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { entities } from "./governance";
import { tenants } from "./tenancy";

// pgvector column. text input is `[0.123, 0.456, ...]` style.
export const vector = customType<{
  data: number[];
  driverData: string;
  config: { dimensions: number };
}>({
  dataType(config) {
    return `vector(${config?.dimensions ?? 1536})`;
  },
  toDriver(value) {
    return `[${value.join(",")}]`;
  },
  fromDriver(value) {
    return JSON.parse(value as unknown as string) as number[];
  },
});

export const resolutionKind = pgEnum("resolution_kind", [
  "board",
  "shareholder",
  "written_consent",
  "officer_consent",
  "unanimous_written_consent",
]);

export const resolutionStatus = pgEnum("resolution_status", [
  "draft",
  "under_review",
  "finalized",
  "filed",
]);

export const resolutionTemplates = pgTable(
  "resolution_templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").references(() => tenants.id, {
      onDelete: "cascade",
    }),
    kind: resolutionKind("kind").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    body: text("body").notNull(),
    systemPrompt: text("system_prompt").notNull(),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    tenantIdx: index("resolution_templates_tenant_idx").on(t.tenantId),
    kindIdx: index("resolution_templates_kind_idx").on(t.kind),
  }),
);

export const resolutions = pgTable(
  "resolutions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    entityId: uuid("entity_id")
      .notNull()
      .references(() => entities.id, { onDelete: "cascade" }),
    templateId: uuid("template_id").references(() => resolutionTemplates.id, {
      onDelete: "set null",
    }),
    kind: resolutionKind("kind").notNull(),
    title: text("title").notNull(),
    prompt: text("prompt"),
    body: text("body").notNull(),
    status: resolutionStatus("status").notNull().default("draft"),
    modelUsed: text("model_used"),
    createdById: text("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    tenantIdx: index("resolutions_tenant_idx").on(t.tenantId),
    entityIdx: index("resolutions_entity_idx").on(t.entityId),
    createdAtIdx: index("resolutions_created_at_idx").on(t.createdAt),
  }),
);

export const resolutionChunks = pgTable(
  "resolution_chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    resolutionId: uuid("resolution_id")
      .notNull()
      .references(() => resolutions.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    content: text("content").notNull(),
    embedding: vector("embedding", { dimensions: 1536 }).notNull(),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    tenantIdx: index("resolution_chunks_tenant_idx").on(t.tenantId),
    resolutionIdx: index("resolution_chunks_resolution_idx").on(t.resolutionId),
  }),
);

export const resolutionTemplatesRelations = relations(
  resolutionTemplates,
  ({ many }) => ({
    resolutions: many(resolutions),
  }),
);

export const resolutionsRelations = relations(resolutions, ({ one, many }) => ({
  entity: one(entities, {
    fields: [resolutions.entityId],
    references: [entities.id],
  }),
  template: one(resolutionTemplates, {
    fields: [resolutions.templateId],
    references: [resolutionTemplates.id],
  }),
  createdBy: one(users, {
    fields: [resolutions.createdById],
    references: [users.id],
  }),
  chunks: many(resolutionChunks),
}));

export const resolutionChunksRelations = relations(
  resolutionChunks,
  ({ one }) => ({
    resolution: one(resolutions, {
      fields: [resolutionChunks.resolutionId],
      references: [resolutions.id],
    }),
  }),
);
