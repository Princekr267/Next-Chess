import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  // Use the active browser origin so auth stays same-origin under CSP (`connect-src 'self'`)
  // and does not fail to fetch when opened on a different port/host than the build-time env.
  baseURL:
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_BETTER_AUTH_URL ||
        process.env.NEXT_PUBLIC_APP_URL ||
        "http://localhost:3000",
});