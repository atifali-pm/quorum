CREATE TYPE "public"."resolution_kind" AS ENUM('board', 'shareholder', 'written_consent', 'officer_consent', 'unanimous_written_consent');--> statement-breakpoint
CREATE TYPE "public"."resolution_status" AS ENUM('draft', 'under_review', 'finalized', 'filed');--> statement-breakpoint
CREATE TABLE "resolution_chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"resolution_id" uuid NOT NULL,
	"chunk_index" integer NOT NULL,
	"content" text NOT NULL,
	"embedding" vector(1536) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "resolution_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid,
	"kind" "resolution_kind" NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"body" text NOT NULL,
	"system_prompt" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "resolutions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"entity_id" uuid NOT NULL,
	"template_id" uuid,
	"kind" "resolution_kind" NOT NULL,
	"title" text NOT NULL,
	"prompt" text,
	"body" text NOT NULL,
	"status" "resolution_status" DEFAULT 'draft' NOT NULL,
	"model_used" text,
	"created_by_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "resolution_chunks" ADD CONSTRAINT "resolution_chunks_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resolution_chunks" ADD CONSTRAINT "resolution_chunks_resolution_id_resolutions_id_fk" FOREIGN KEY ("resolution_id") REFERENCES "public"."resolutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resolution_templates" ADD CONSTRAINT "resolution_templates_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resolutions" ADD CONSTRAINT "resolutions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resolutions" ADD CONSTRAINT "resolutions_entity_id_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resolutions" ADD CONSTRAINT "resolutions_template_id_resolution_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."resolution_templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resolutions" ADD CONSTRAINT "resolutions_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "resolution_chunks_tenant_idx" ON "resolution_chunks" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "resolution_chunks_resolution_idx" ON "resolution_chunks" USING btree ("resolution_id");--> statement-breakpoint
CREATE INDEX "resolution_templates_tenant_idx" ON "resolution_templates" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "resolution_templates_kind_idx" ON "resolution_templates" USING btree ("kind");--> statement-breakpoint
CREATE INDEX "resolutions_tenant_idx" ON "resolutions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "resolutions_entity_idx" ON "resolutions" USING btree ("entity_id");--> statement-breakpoint
CREATE INDEX "resolutions_created_at_idx" ON "resolutions" USING btree ("created_at");