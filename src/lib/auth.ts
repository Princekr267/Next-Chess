import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  buildPasswordResetEmailHtml,
  buildVerificationEmailHtml,
  sendEmail,
} from "@/lib/email";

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
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: authBaseURL,
});