"use client";

import { usePathname } from "next/navigation";
import { HearthRoom } from "./HearthRoom";

/** Lamplight behind Hearth's inner pages. The landing brings its own. */
export default function HearthBackdrop() {
  if (usePathname() === "/") return null;
  return (
    <div aria-hidden="true" data-testid="hearth-backdrop" className="hearth-backdrop">
      <HearthRoom />
    </div>
  );
}
