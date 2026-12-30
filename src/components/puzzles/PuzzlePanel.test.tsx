import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { getPuzzlesByDifficulty } from "@/lib/puzzles/catalog";
import { PuzzlePanel } from "./PuzzlePanel";

const beginnerPuzzles = getPuzzlesByDifficulty("beginner");
const savedIdsMock = beginnerPuzzles.slice(0, 12).map((p) => p.id);

vi.mock("./usePuzzleState", () => ({
  usePuzzleState: () => ({
    state: {
      progressById: {},
      savedIds: savedIdsMock,
      themeStats: {},
      soloRating: 1000,
      coachRating: 1000,
      soloStreak: 0,
      coachStreak: 0,
    },
    loading: false,
    preferredDifficulty: "beginner",
    setPreferredDifficulty: vi.fn(),
    preferredMode: "coach",
    setPreferredMode: vi.fn(),
    toggleSave: vi.fn(),
  }),
}));

vi.mock("./PuzzleThumb", () => ({
  PuzzleThumb: () => <div data-testid="puzzle-thumb" />,
}));

describe("PuzzlePanel pagination", () => {
  it("shows 10 puzzles per page in both practice and saved sections", () => {
    render(<PuzzlePanel />);

    const listItems = () => screen.getAllByRole("listitem");
    expect(listItems()).toHaveLength(10);
    expect(screen.getByText(/Page 1 of/)).toBeInTheDocument();

    const prevBtn = screen.getByRole("button", { name: "Previous" });
    const nextBtn = screen.getByRole("button", { name: "Next" });
    expect(prevBtn).toBeDisabled();
    expect(nextBtn).toBeEnabled();

    fireEvent.click(nextBtn);
    expect(screen.getByText(/Page 2 of/)).toBeInTheDocument();
    expect(prevBtn).toBeEnabled();

    // Switch to Saved section (12 saved puzzles -> 2 pages: 10 on page 1, 2 on page 2)
    fireEvent.click(screen.getByRole("radio", { name: /Saved \(12\)/i }));
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(listItems()).toHaveLength(10);

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(listItems()).toHaveLength(2);
  });
});
