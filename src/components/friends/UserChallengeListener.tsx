"use client";

import dynamic from "next/dynamic";
import { authClient } from "@/lib/auth-client";

const DynamicListenerInner = dynamic(
  () =>
    import("./UserChallengeListenerInner").then(
      (m) => m.UserChallengeListenerInner,
    ),
  { ssr: false },
);

/**
 * Mounts the Pusher private-user challenge listener ONLY when signed in so
 * anonymous visitors download zero `pusher-js` bytes.
 */
export function UserChallengeListener() {
  const { data: session } = authClient.useSession();
  if (!session?.user?.id) return null;
  return <DynamicListenerInner userId={session.user.id} />;
}
