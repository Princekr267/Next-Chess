import { notFound } from "next/navigation";
import { AudioAuditionClient } from "@/components/audio/AudioAuditionClient";

export const dynamic = "force-dynamic";

export default function DevAudioAuditionPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  return <AudioAuditionClient />;
}
