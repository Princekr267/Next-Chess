import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { getAllPuzzles } from "@/lib/puzzles/catalog";
import { PuzzleCompletionPanel } from "./PuzzleCompletionPanel";

const post = vi.hoisted(() => vi.fn(() => Promise.reject(new Error("offline"))));
vi.mock("@/lib/http", () => ({ http: { post } }));

const show = (status: "solved" | "revealed") =>
  render(
    <PuzzleCompletionPanel
      puzzle={getAllPuzzles()[0]}
      mode="coach"
      status={status}
      attempts={1}
      hintsUsed={0}
      timeTakenMs={65_000}
      recordedMoves={[]}
      onReplayPosition={() => {}}
    />,
  );

describe("PuzzleCompletionPanel", () => {
  it("does not praise a solution the player only looked at", () => {
    show("revealed");
    expect(screen.getByRole("heading", { name: "Solution shown in 1:05" })).toBeInTheDocument();
    expect(screen.queryByText(/clean solve/i)).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });

  it("reviews a solved puzzle", () => {
    show("solved");
    expect(screen.getByRole("heading", { name: "Solved in 1:05" })).toBeInTheDocument();
    expect(post).toHaveBeenCalledOnce();
  });
});
