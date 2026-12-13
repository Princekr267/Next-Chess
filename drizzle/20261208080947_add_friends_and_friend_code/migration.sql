CREATE TABLE "friendships" (
	"id" serial PRIMARY KEY,
	"user_low_id" text NOT NULL,
	"user_high_id" text NOT NULL,
	"requested_by" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"responded_at" timestamp,
	CONSTRAINT "friendships_canonical_pair_check" CHECK ("user_low_id" < "user_high_id")
);
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "friend_code" text;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_friend_code_key" UNIQUE("friend_code");--> statement-breakpoint
CREATE UNIQUE INDEX "friendships_pair_unique_idx" ON "friendships" ("user_low_id","user_high_id");--> statement-breakpoint
CREATE INDEX "friendships_user_low_idx" ON "friendships" ("user_low_id");--> statement-breakpoint
CREATE INDEX "friendships_user_high_idx" ON "friendships" ("user_high_id");--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_user_low_id_user_id_fkey" FOREIGN KEY ("user_low_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_user_high_id_user_id_fkey" FOREIGN KEY ("user_high_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_requested_by_user_id_fkey" FOREIGN KEY ("requested_by") REFERENCES "user"("id") ON DELETE CASCADE;/