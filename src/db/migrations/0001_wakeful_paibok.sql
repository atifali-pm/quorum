CREATE TYPE "public"."entity_status" AS ENUM('active', 'dissolved', 'merged', 'dormant');--> statement-breakpoint
CREATE TYPE "public"."entity_type" AS ENUM('corporation', 'llc', 'lp', 'llp', 'trust', 'foundation', 'branch');--> statement-breakpoint
CREATE TYPE "public"."relationship_kind" AS ENUM('subsidiary', 'branch', 'affiliate');--> statement-breakpoint
CREATE TABLE "directors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"entity_id" uuid NOT NULL,
	"name" text NOT NULL,
	"email" text,
	"is_chair" boolean DEFAULT false NOT NULL,
	"appointed_at" date,
	"term_ends_at" date,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "entities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"name" text NOT NULL,
	"entity_type" "entity_type" DEFAULT 'corporation' NOT NULL,
	"jurisdiction" text NOT NULL,
	"formed_at" date,
	"status" "entity_status" DEFAULT 'active' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "officers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"entity_id" uuid NOT NULL,
	"name" text NOT NULL,
	"title" text NOT NULL,
	"email" text,
	"appointed_at" date,
	"term_ends_at" date,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "relationships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"parent_id" uuid NOT NULL,
	"child_id" uuid NOT NULL,
	"kind" "relationship_kind" DEFAULT 'subsidiary' NOT NULL,
	"ownership_pct" numeric(6, 3) DEFAULT '100' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "relationships_parent_child_uniq" UNIQUE("parent_id","child_id"),
	CONSTRAINT "relationships_no_self_edge" CHECK ("relationships"."parent_id" <> "relationships"."child_id"),
	CONSTRAINT "relationships_ownership_range" CHECK ("relationships"."ownership_pct" >= 0 AND "relationships"."ownership_pct" <= 100)
);
--> statement-breakpoint
CREATE TABLE "share_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"entity_id" uuid NOT NULL,
	"holder_name" text NOT NULL,
	"share_class" text DEFAULT 'Common' NOT NULL,
	"shares" numeric(18, 4) NOT NULL,
	"issued_at" date,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "directors" ADD CONSTRAINT "directors_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "directors" ADD CONSTRAINT "directors_entity_id_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entities" ADD CONSTRAINT "entities_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "officers" ADD CONSTRAINT "officers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "officers" ADD CONSTRAINT "officers_entity_id_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relationships" ADD CONSTRAINT "relationships_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relationships" ADD CONSTRAINT "relationships_parent_id_entities_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relationships" ADD CONSTRAINT "relationships_child_id_entities_id_fk" FOREIGN KEY ("child_id") REFERENCES "public"."entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "share_ledger" ADD CONSTRAINT "share_ledger_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "share_ledger" ADD CONSTRAINT "share_ledger_entity_id_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "directors_tenant_idx" ON "directors" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "directors_entity_idx" ON "directors" USING btree ("entity_id");--> statement-breakpoint
CREATE INDEX "entities_tenant_idx" ON "entities" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "entities_name_idx" ON "entities" USING btree ("tenant_id","name");--> statement-breakpoint
CREATE INDEX "officers_tenant_idx" ON "officers" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "officers_entity_idx" ON "officers" USING btree ("entity_id");--> statement-breakpoint
CREATE INDEX "relationships_tenant_idx" ON "relationships" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "relationships_parent_idx" ON "relationships" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "relationships_child_idx" ON "relationships" USING btree ("child_id");--> statement-breakpoint
CREATE INDEX "share_ledger_tenant_idx" ON "share_ledger" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "share_ledger_entity_idx" ON "share_ledger" USING btree ("entity_id");