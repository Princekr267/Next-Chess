import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  buildPasswordResetEmailHtml,
  buildVerificationEmailHtml,
  sendEmail,
} from "@/lib/email";
import { rateLimiter } from "@/lib/limits";
import { safeText } from "@/lib/schemas/common";
import { checkSharedRateLimit } from "@/lib/shared-rate-limit";

const signUpNameSchema = safeText({ min: 2, max: 50 });

function sanitizeOAuthName(rawName: unknown): string {
  const direct = signUpNameSchema.safeParse(rawName);
  if (direct.success) return direct.data;
  if (typeof rawName === "string") {
    const truncated = signUpNameSchema.safeParse(rawName.trim().slice(0, 50));
    if (truncated.success) return truncated.data;
  }
  return "Player";
}

const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

/** Paths where a guess or a flood matters. Their counts are shared by every server. */
const GUARDED_PATHS = [
  "/sign-in/email",
  "/sign-up/email",
  "/reset-password",
  "/send-verification-email",
  "/change-password",
  "/verify-password",
];

/** The address a verification token is for. better-auth checks the signature afterwards. */
export function readTokenEmail(token: unknown): string | null {
  if (typeof token !== "string") return null;
  try {
    const payload: unknown = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"));
    const email = (payload as { email?: unknown } | null)?.email;
    return typeof email === "string" ? email.toLowerCase() : null;
  } catch {
    return null;
  }
}
const authBaseURL = (
  process.env.BETTER_AUTH_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  "http://localhost:3000"
).replace(/\/$/, "");

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    maxPasswordLength: 128,
    // A reset is how someone takes an account back, so every old session ends.
    revokeSessionsOnPasswordReset: true,
    // The link went to this inbox, so whoever used it owns the address. This is
    // also how someone takes back an address that a stranger signed up with.
    async onPasswordReset({ user }) {
      await db.update(schema.user).set({ emailVerified: true }).where(eq(schema.user.id, user.id));
    },
    async sendResetPassword({ user, url }) {
      await sendEmail({
        to: user.email,
        subject: "Reset your Next-Chess password",
        html: buildPasswordResetEmailHtml({ name: user.name, url }),
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: false,
    async sendVerificationEmail({ user, url, token }) {
      let callbackURL = "/profile";
      try {
        const parsed = new URL(url);
        callbackURL = parsed.searchParams.get("callbackURL") || "/profile";
      } catch {
        // Keep default /profile
      }

      // Link to our confirmation page instead of /api/auth/verify-email directly
      // so opening/scanning the URL never auto-verifies until the user clicks the button.
      const confirmUrl = `${authBaseURL}/verify-email?token=${encodeURIComponent(token)}&callbackURL=${encodeURIComponent(callbackURL)}`;
      await sendEmail({
        to: user.email,
        subject: "Verify your Next-Chess email",
        html: buildVerificationEmailHtml({ name: user.name, url: confirmUrl }),
      });
    },
  },
  socialProviders:
    googleClientId && googleClientSecret
      ? {
          google: {
            clientId: googleClientId,
            clientSecret: googleClientSecret,
          },
        }
      : {},
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ["google"],
    },
  },
  // Names and avatars change through /api/user/profile, which validates them.
  // Password resets start at /api/forgot-password, which never tells whether an account exists.
  disabledPaths: ["/update-user", "/request-password-reset"],
  hooks: {
    // Confirming an address needs the account's own password too. Otherwise a
    // stranger could sign up with your address, and your click would vouch for them.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/verify-email") return;
      const session = await getSessionFromCtx(ctx);
      if (!session) {
        throw new APIError("UNAUTHORIZED", {
          code: "SIGN_IN_TO_VERIFY",
          message: "Sign in to this account first, then confirm your email.",
        });
      }
      const email = readTokenEmail(ctx.query?.token);
      if (email && email !== session.user.email.toLowerCase()) {
        throw new APIError("FORBIDDEN", {
          code: "WRONG_ACCOUNT",
          message: "This link belongs to another account. Sign out, then sign in to that one.",
        });
      }
    }),
  },
  databaseHooks: {
    user: {
      create: {
        // A name is shown to other players and goes into invite emails.
        before: async (user, ctx) => {
          const name = signUpNameSchema.safeParse(user.name);
          if (!name.success) {
            if (ctx?.path?.startsWith("/callback")) {
              return { data: { ...user, name: sanitizeOAuthName(user.name), image: null } };
            }
            throw new APIError("BAD_REQUEST", { message: "Choose a name between 2 and 50 characters." });
          }
          return { data: { ...user, name: name.data, image: null } };
        },
      },
    },
  },
  rateLimit: {
    window: 60,
    max: 120,
    customStorage: {
      async consume(key, { window, max }) {
        const rule = { id: "auth", limit: max, windowMs: window * 1000 };
        const guarded = GUARDED_PATHS.some((path) => key.endsWith(`|${path}`));
        const result = guarded ? await checkSharedRateLimit(key, rule) : rateLimiter.check(key, rule);
        return { allowed: result.allowed, retryAfter: result.allowed ? null : result.retryAfterSec };
      },
    },
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/sign-up/email": { window: 3600, max: 10 },
      "/reset-password": { window: 600, max: 10 },
      "/send-verification-email": { window: 3600, max: 6 },
    },
  },
  advanced: {
    // Vercel overwrites the first one itself, so a visitor cannot fake it there.
    ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for", "x-forwarded-for"] },
  },
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: authBaseURL,
});