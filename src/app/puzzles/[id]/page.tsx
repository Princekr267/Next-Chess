import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPuzzleById } from "@/lib/puzzles/catalog";
import type { PuzzleDifficulty, PuzzleSolvingMode } from "@/lib/puzzles/types";
import { PuzzleBoardClient } from "@/components/puzzles/PuzzleBoardClient";

export const metadata: Metadata = { title: "Solve a puzzle | Next-Chess" };

interface PuzzleDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ difficulty?: string; mode?: string }>;
}

function parseDifficulty(raw: string | undefined): PuzzleDifficulty | undefined {
  if (raw === "beginner" || raw === "intermediate" || raw === "advanced") {
    return raw;
  }
  return undefined;
}

function parseMode(raw: string | undefined): PuzzleSolvingMode | undefined {
  if (raw === "independent" || raw === "coach") {
    return raw;
  }
  return undefined;
}

export default async function PuzzleDetailPage({
  params,
  searchParams,
}: PuzzleDetailPageProps) {
  const { id } = await params;
  const { difficulty, mode } = await searchParams;
  const puzzle = getPuzzleById(id);

  if (!puzzle) {
    notFound();
  }

  return (
    <PuzzleBoardClient
      key={puzzle.id}
      puzzle={puzzle}
      initialDifficulty={parseDifficulty(difficulty)}
      initialMode={parseMode(mode)}
    />
  );
}
