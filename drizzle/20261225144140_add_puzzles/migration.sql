CREATE TABLE "puzzle_progress" (
	"id" serial PRIMARY KEY,
	"user_id" text NOT NULL,
	"puzzle_id" text NOT NULL,
	"status" text DEFAULT 'failed' NOT NULL,
	"mode" text DEFAULT 'independent' NOT NULL,
	"attempts" integer DEFAULT 1 NOT NULL,
	"hints_used" integer DEFAULT 0 NOT NULL,
	"time_taken_ms" integer,
	"solved_at" timestamp,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "saved_puzzles" (
	"id" serial PRIMARY KEY,
	"user_id" text NOT NULL,
	"puzzle_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_puzzle_stats" (
	"id" serial PRIMARY KEY,
	"user_id" text NOT NULL UNIQUE,
	"puzzle_rating" integer DEFAULT 1000 NOT NULL,
	"solved_count" integer DEFAULT 0 NOT NULL,
	"streak" integer DEFAULT 0 NOT NULL,
	"independent_rating" integer DEFAULT 1000 NOT NULL,
	"independent_solved_count" integer DEFAULT 0 NOT NULL,
	"independent_streak" integer DEFAULT 0 NOT NULL,
	"coach_rating" integer DEFAULT 1000 NOT NULL,
	"coach_solved_count" integer DEFAULT 0 NOT NULL,
	"coach_streak" integer DEFAULT 0 NOT NULL,
	"theme_stats" jsonb DEFAULT '{}' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "puzzle_progress_user_puzzle_idx" ON "puzzle_progress" ("user_id","puzzle_id");--> statement-breakpoint
CREATE INDEX "puzzle_progress_user_idx" ON "puzzle_progress" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "saved_puzzles_user_puzzle_idx" ON "saved_puzzles" ("user_id","puzzle_id");--> statement-breakpoint
CREATE INDEX "saved_puzzles_user_idx" ON "saved_puzzles" ("user_id");--> statement-breakpoint
ALTER TABLE "puzzle_progress" ADD CONSTRAINT "puzzle_progress_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "saved_puzzles" ADD CONSTRAINT "saved_puzzles_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "user_puzzle_stats" ADD CONSTRAINT "user_puzzle_stats_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;