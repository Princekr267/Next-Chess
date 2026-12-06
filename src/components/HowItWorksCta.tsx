"use client";

import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function HowItWorksCta() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();

  const buttonLabel = isPending
    ? "Checking..."
    : session
      ? "Enter Next-Chess & Play"
      : "Play as a Guest";

  return (
    <div className="text-center mt-12 clay-fade-in motion-reduce:animate-none">
      <button
        type="button"
        className="camp-btn camp-btn-yellow text-base px-8 py-3.5 font-black"
        onClick={() => router.push("/modes")}
        disabled={isPending}
      >
        <span>{buttonLabel}</span>
        <span className="text-lg">➔</span>
      </button>
    </div>
  );
}
