import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  buildPasswordResetEmailHtml,
  buildVerificationEmailHtml,
  sendEmail,
} from "@/lib/email";
import { safeText } from "@/lib/schemas/common";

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
    async sendResetPassword({ user, url }) {
      if (!user.emailVerified) {
        throw new Error("Cannot send password reset email to an unverified address.");
      }
      await sendEmail({
        to: user.email,
        subject: "Reset your Next-Chess password",
        html: buildPasswordResetEmailHtml({ name: user.name, url }),
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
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
  disabledPaths: ["/update-user"],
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
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/sign-up/email": { window: 3600, max: 10 },
      "/request-password-reset": { window: 3600, max: 6 },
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