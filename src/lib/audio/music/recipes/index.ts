import type { AudioPackId } from "@/lib/themes/types";
import type { MusicRecipe } from "../types";

/**
 * Dynamic recipe loader keyed by `AudioPackId`.
 * Uses explicit literal `import()` paths so Next.js / Turbopack code-split every recipe
 * out of the initial bundle.
 */
const RECIPE_LOADERS: Record<AudioPackId, () => Promise<MusicRecipe>> = {
  classic: () => import("./classic").then((m) => m.classicRecipe),
  frost: () => import("./frost").then((m) => m.frostRecipe),
  summer: () => import("./summer").then((m) => m.summerRecipe),
  monsoon: () => import("./monsoon").then((m) => m.monsoonRecipe),
};

export async function loadRecipe(packId: AudioPackId): Promise<MusicRecipe> {
  const loader = RECIPE_LOADERS[packId] ?? RECIPE_LOADERS.classic;
  return loader();
}
