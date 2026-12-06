import type { ReactNode } from "react";
import { preload } from "react-dom";
import { PIECE_PRELOAD_SRCS } from "@/components/chess/pieces";

export default function MatchReplayLayout({ children }: { children: ReactNode }) {
  for (const href of PIECE_PRELOAD_SRCS) {
    preload(href, { as: "image", type: "image/webp" });
  }
  return children;
}
