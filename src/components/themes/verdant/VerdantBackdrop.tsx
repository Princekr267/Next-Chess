"use client";

import { usePathname } from "next/navigation";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { useLowPower } from "@/components/themes/weather/useLowPower";
import { VerdantBolt } from "./VerdantBolt";
import { VerdantFoliage } from "./VerdantFoliage";
import { VerdantLantern } from "./VerdantLantern";
import { VerdantThunder } from "./VerdantThunder";
import "./verdant.css";

/**
 * Fixed dusk garden behind every Verdant page, under the rain canvas.
 * It holds still on `/play`, where only the lantern answers the pointer. On `/` the landing brings the same garden itself.
 * Low-power devices get a simplified static scene.
 */
export default function VerdantBackdrop({ reduceEffects }: { reduceEffects: boolean }) {
  const pathname = usePathname();
  const { reduceMotion } = useReduceMotionPreference();
  const lowPower = useLowPower();
  const lite = lowPower || reduceEffects;
  const still = lite || reduceMotion || Boolean(pathname?.startsWith("/play"));
  const onLanding = pathname === "/";

  return (
    <>
      {!onLanding && (
        <div
          aria-hidden="true"
          data-testid="verdant-backdrop"
          data-paused={still ? "true" : "false"}
          data-lite={lite ? "true" : "false"}
          className="verdant-scene verdant-backdrop"
        >
          <VerdantBolt />
          <VerdantFoliage interactive={!still} lite={lite} />
          <div className="verdant-scrim" />
          <VerdantLantern idPrefix="vd-page-lantern" interactive={!lite && !reduceMotion} />
        </div>
      )}
      <VerdantThunder reduceEffects={reduceEffects} lowPower={lowPower} />
    </>
  );
}
