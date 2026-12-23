import type { Metadata } from "next";
import { PuzzleHubClient } from "@/components/puzzles/PuzzleHubClient";

export const metadata: Metadata = {
  title: "Puzzle Hub | Next-Chess",
  description:
    "Practice curated Lichess chess puzzles across Beginner, Intermediate, and Advanced levels.",
};

export default function PuzzlesPage() {
  return <PuzzleHubClient />;
}
