CREATE TABLE "challenges" (
	"id" serial PRIMARY KEY,
	"from_user_id" text NOT NULL,
	"to_user_id" text NOT NULL,
	"room_code" text NOT NULL,
	"room_created_by_challenge" boolean DEFAULT true NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"expires_at" timestamp NOT NULL,
	"responded_at" timestamp
);
--> statement-breakpoint
CREATE UNIQUE INDEX "challenges_pending_pair_unique_idx" ON "challenges" ("from_user_id","to_user_id") WHERE "status" = 'pending';--> statement-breakpoint
CREATE INDEX "challenges_to_user_idx" ON "challenges" ("to_user_id");--> statement-breakpoint
CREATE INDEX "challenges_from_user_idx" ON "challenges" ("from_user_id");--> statement-breakpoint
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_from_user_id_user_id_fkey" FOREIGN KEY ("from_user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_to_user_id_user_id_fkey" FOREIGN KEY ("to_user_id") REFERENCES "user"("id") ON DELETE CASCADE;