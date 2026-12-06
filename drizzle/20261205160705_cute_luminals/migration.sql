ALTER TABLE "game_rooms" ADD COLUMN "hints_limit" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "game_rooms" ADD COLUMN "takeback_limit" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "game_rooms" ADD COLUMN "hint_reveal" text DEFAULT 'move' NOT NULL;--> statement-breakpoint
ALTER TABLE "game_rooms" ADD COLUMN "white_hints_used" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "game_rooms" ADD COLUMN "black_hints_used" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "game_rooms" ADD COLUMN "white_takebacks_used" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "game_rooms" ADD COLUMN "black_takebacks_used" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "game_rooms" ADD COLUMN "version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "game_rooms" ADD COLUMN "prev_fen" text;--> statement-breakpoint
ALTER TABLE "game_rooms" ADD COLUMN "prev_pgn" text;--> statement-breakpoint
ALTER TABLE "game_rooms" ADD COLUMN "takeback_request_by" text;--> statement-breakpoint
ALTER TABLE "game_rooms" ADD COLUMN "takeback_expires_at" timestamp;--> statement-breakpoint
ALTER TABLE "game_rooms" ADD COLUMN "takeback_cooldown_until" timestamp;--> statement-breakpoint
ALTER TABLE "game_rooms" ADD COLUMN "draw_offer_by" text;--> statement-breakpoint
ALTER TABLE "game_rooms" ADD COLUMN "draw_offer_accepted_by" text;