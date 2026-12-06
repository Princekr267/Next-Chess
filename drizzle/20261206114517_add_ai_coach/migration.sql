CREATE TABLE "ai_usage" (
	"id" serial PRIMARY KEY,
	"user_id" text NOT NULL,
	"usage_date" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "coach_reports" jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "ai_usage_user_date_idx" ON "ai_usage" ("user_id","usage_date");--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;