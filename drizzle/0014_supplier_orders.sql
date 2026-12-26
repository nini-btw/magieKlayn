CREATE TYPE "public"."supplier_order_status" AS ENUM('draft', 'sent');--> statement-breakpoint
CREATE TABLE "supplier_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"status" "supplier_order_status" DEFAULT 'draft' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"items" jsonb NOT NULL,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "supplier_orders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "admin_users" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "delivery_zones" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "order_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "orders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "products" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- Hand-edited: drizzle-kit wanted to drop and rebuild order_status here, because
-- 'returned' was added by scripts/migrate-order-status-returned.ts outside its
-- history. The live database already has the value; this only covers fresh ones.
ALTER TYPE "public"."order_status" ADD VALUE IF NOT EXISTS 'returned';--> statement-breakpoint
CREATE INDEX "idx_supplier_orders_created_at" ON "supplier_orders" USING btree ("created_at");