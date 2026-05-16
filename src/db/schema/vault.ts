import { relations } from "drizzle-orm";
import {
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
import { vector } from "./resolutions";
import { tenants } from "./tenancy";

export const documentKind = pgEnum("document_kind", [
  "charter",
  "bylaws",
  "board_minutes",
  "stockholder_agreement",
  "shareholder_agreement",
  "operating_agreement",
  "resolution",
  "policy",
  "other",
]);

export const documentStatus = pgEnum("document_status", [
  "processing",
  "ready",
  "failed",
]);

export const documents = pgTable(
  "documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    entityId: uuid("entity_id").references(() => entities.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    storagePath: text("storage_path").notNull(),
    kind: documentKind("kind").notNull().default("other"),
    status: documentStatus("status").notNull().default("ready"),
    pageCount: integer("page_count"),
    extractedText: text("extracted_text").notNull(),
    uploadedById: text("uploaded_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    tenantIdx: index("documents_tenant_idx").on(t.tenantId),
    entityIdx: index("documents_entity_idx").on(t.entityId),
    createdAtIdx: index("documents_created_at_idx").on(t.createdAt),
  }),
);

export const documentChunks = pgTable(
  "document_chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    content: text("content").notNull(),
    heading: text("heading"),
    charStart: integer("char_start").notNull(),
    charEnd: integer("char_end").notNull(),
    pageNumber: integer("page_number"),
    embedding: vector("embedding", { dimensions: 1536 }).notNull(),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    tenantIdx: index("document_chunks_tenant_idx").on(t.tenantId),
    documentIdx: index("document_chunks_document_idx").on(t.documentId),
  }),
);

export const documentsRelations = relations(documents, ({ many, one }) => ({
  chunks: many(documentChunks),
  entity: one(entities, {
    fields: [documents.entityId],
    references: [entities.id],
  }),
}));

export const documentChunksRelations = relations(documentChunks, ({ one }) => ({
  document: one(documents, {
    fields: [documentChunks.documentId],
    references: [documents.id],
  }),
}));
