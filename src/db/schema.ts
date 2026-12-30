import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  rating: integer("rating").default(1200).notNull(),
  friendCode: text("friend_code").unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").$onUpdate(() => new Date()).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_userId_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    issuer: text("issuer"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").$onUpdate(() => new Date()).notNull(),
  },
  (table) => [index("account_userId_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const gameRooms = pgTable(
  "game_rooms",
  {
    id: serial("id").primaryKey(),
    code: text("code").notNull().unique(),
    hostUserId: text("host_user_id").references(() => user.id, { onDelete: "set null" }),
    hostName: text("host_name").notNull(),
    guestUserId: text("guest_user_id").references(() => user.id, { onDelete: "set null" }),
    guestName: text("guest_name"),
    hostColor: text("host_color").notNull().default("white"), // "white" | "black" | "random"
    timeControl: integer("time_control").notNull().default(0), // seconds total, 0 = unlimited
    increment: integer("increment").notNull().default(0), // seconds per move
    currentFen: text("current_fen")
      .notNull()
      .default("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"),
    pgn: text("pgn").default(""),
    whiteTimeMs: integer("white_time_ms"), // remaining time for white in ms
    blackTimeMs: integer("black_time_ms"), // remaining time for black in ms
    status: text("status").notNull().default("waiting"), // "waiting" | "in_progress" | "completed" | "abandoned"
    result: text("result"), // "white" | "black" | "draw" | null
    resultReason: text("result_reason"), // "checkmate" | "resignation" | "timeout" | "draw_agreement" | "stalemate" | "abandoned"
    lastMoveAt: timestamp("last_move_at"),
    // Phase B online match rules (immutable once created; defaults preserve existing rows)
    hintsLimit: integer("hints_limit").notNull().default(0),
    takebackLimit: integer("takeback_limit").notNull().default(0),
    hintReveal: text("hint_reveal").notNull().default("move"), // "piece" | "move"
    // Per-player assist counters
    whiteHintsUsed: integer("white_hints_used").notNull().default(0),
    blackHintsUsed: integer("black_hints_used").notNull().default(0),
    whiteTakebacksUsed: integer("white_takebacks_used").notNull().default(0),
    blackTakebacksUsed: integer("black_takebacks_used").notNull().default(0),
    // Optimistic concurrency version + one-move snapshot (FEN/PGN only, clocks preserved)
    version: integer("version").notNull().default(0),
    prevFen: text("prev_fen"),
    prevPgn: text("prev_pgn"),
    // Pending takeback state & cooldown
    takebackRequestBy: text("takeback_request_by"), // "white" | "black" | null
    takebackExpiresAt: timestamp("takeback_expires_at"),
    takebackCooldownUntil: timestamp("takeback_cooldown_until"),
    // Stored draw offer / acceptance state
    drawOfferBy: text("draw_offer_by"), // "white" | "black" | null
    drawOfferAcceptedBy: text("draw_offer_accepted_by"), // "white" | "black" | null
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("game_rooms_code_idx").on(table.code)],
);

export const matches = pgTable("matches", {
  id: serial("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  opponentType: text("opponent_type").notNull(), // "local" | "bot" | "friend"
  botDifficulty: text("bot_difficulty"), // nullable
  playerColor: text("player_color").notNull(), // "white" | "black"
  player2Name: text("player2_name"), // nullable, for local and friend games
  opponentUserId: text("opponent_user_id").references(() => user.id, { onDelete: "set null" }), // nullable — only for friend games
  roomCode: text("room_code"), // nullable — only for friend games
  result: text("result").notNull(), // "win" | "loss" | "draw"
  ratingBefore: integer("rating_before"), // nullable — only set for rated games
  ratingAfter: integer("rating_after"), // nullable — only set for rated games
  pgn: text("pgn"),
  analysis: jsonb("analysis"),
  openingEco: text("opening_eco"),
  openingName: text("opening_name"),
  resultReason: text("result_reason"),
  moveCount: integer("move_count"),
  coachReports: jsonb("coach_reports"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [index("matches_user_created_idx").on(table.userId, table.createdAt)]);

/** Request counts shared by every server. See lib/shared-rate-limit.ts. */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: bigint("reset_at", { mode: "number" }).notNull(), // epoch ms
});

export const aiUsage = pgTable(
  "ai_usage",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    usageDate: text("usage_date").notNull(),
    count: integer("count").notNull().default(0),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [uniqueIndex("ai_usage_user_date_idx").on(table.userId, table.usageDate)],
);

export const friendships = pgTable(
  "friendships",
  {
    id: serial("id").primaryKey(),
    userLowId: text("user_low_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    userHighId: text("user_high_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    requestedBy: text("requested_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("pending"), // "pending" | "accepted"
    createdAt: timestamp("created_at").defaultNow().notNull(),
    respondedAt: timestamp("responded_at"),
  },
  (table) => [
    uniqueIndex("friendships_pair_unique_idx").on(table.userLowId, table.userHighId),
    index("friendships_user_low_idx").on(table.userLowId),
    index("friendships_user_high_idx").on(table.userHighId),
    check("friendships_canonical_pair_check", sql`${table.userLowId} < ${table.userHighId}`),
  ],
);

export const challenges = pgTable(
  "challenges",
  {
    id: serial("id").primaryKey(),
    fromUserId: text("from_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    toUserId: text("to_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    roomCode: text("room_code").notNull(),
    roomCreatedByChallenge: boolean("room_created_by_challenge").notNull().default(true),
    status: text("status").notNull().default("pending"), // "pending" | "accepted" | "declined" | "cancelled" | "expired"
    createdAt: timestamp("created_at").defaultNow().notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    respondedAt: timestamp("responded_at"),
  },
  (table) => [
    uniqueIndex("challenges_pending_pair_unique_idx")
      .on(table.fromUserId, table.toUserId)
      .where(sql`${table.status} = 'pending'`),
    index("challenges_to_user_idx").on(table.toUserId),
    index("challenges_from_user_idx").on(table.fromUserId),
  ],
);

export const savedPuzzles = pgTable(
  "saved_puzzles",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    puzzleId: text("puzzle_id").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("saved_puzzles_user_puzzle_idx").on(table.userId, table.puzzleId),
    index("saved_puzzles_user_idx").on(table.userId),
  ],
);

export const puzzleProgress = pgTable(
  "puzzle_progress",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    puzzleId: text("puzzle_id").notNull(),
    status: text("status").notNull().default("failed"), // "solved" | "failed"
    mode: text("mode").notNull().default("independent"), // "independent" | "coach"
    attempts: integer("attempts").notNull().default(1),
    hintsUsed: integer("hints_used").notNull().default(0),
    timeTakenMs: integer("time_taken_ms"),
    solvedAt: timestamp("solved_at"),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("puzzle_progress_user_puzzle_idx").on(table.userId, table.puzzleId),
    index("puzzle_progress_user_idx").on(table.userId),
  ],
);

export const userPuzzleStats = pgTable("user_puzzle_stats", {
  id: serial("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: "cascade" }),
  puzzleRating: integer("puzzle_rating").notNull().default(1000),
  solvedCount: integer("solved_count").notNull().default(0),
  streak: integer("streak").notNull().default(0),
  independentRating: integer("independent_rating").notNull().default(1000),
  independentSolvedCount: integer("independent_solved_count").notNull().default(0),
  independentStreak: integer("independent_streak").notNull().default(0),
  coachRating: integer("coach_rating").notNull().default(1000),
  coachSolvedCount: integer("coach_solved_count").notNull().default(0),
  coachStreak: integer("coach_streak").notNull().default(0),
  themeStats: jsonb("theme_stats").default({}).notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});