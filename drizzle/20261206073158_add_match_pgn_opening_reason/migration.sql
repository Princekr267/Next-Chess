ALTER TABLE "matches" ADD COLUMN "pgn" text;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "analysis" jsonb;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "opening_eco" text;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "opening_name" text;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "result_reason" text;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "move_count" integer;