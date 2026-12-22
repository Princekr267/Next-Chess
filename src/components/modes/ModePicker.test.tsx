import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LAST_USED_MODE_KEY, PLAY_MODES, type PlayModeDef } from "@/lib/modes";
import { ModePicker } from "./ModePicker";

const mockPush = vi.fn();
const mockSaveDefaultSettings = vi.fn();
let mockSession: { user: { id: string; name: string; email: string } } | null = null;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: mockSession, isPending: false }),
  },
}));

vi.mock("@/components/chess/useGameSettings", () => ({
  useGameSettings: () => ({
    saveDefaultSettings: mockSaveDefaultSettings,
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mockSession = null;
  window.localStorage.clear();
  window.history.replaceState(null, "", "/modes");
});

describe("ModePicker (/modes)", () => {
  it("supports roving-tabindex keyboard nav, hash sync, and last-used persistence", async () => {
    render(<ModePicker />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.length).toBe(3);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(tabs[0]).toHaveAttribute("tabIndex", "0");
    expect(tabs[1]).toHaveAttribute("tabIndex", "-1");

    tabs[0].focus();
    fireEvent.keyDown(tabs[0], { key: "ArrowDown" });
    await waitFor(() => {
      expect(tabs[1]).toHaveAttribute("aria-selected", "true");
      expect(tabs[1]).toHaveAttribute("tabIndex", "0");
      expect(window.location.hash).toBe("#local");
      expect(window.localStorage.getItem(LAST_USED_MODE_KEY)).toBe("local");
    });

    fireEvent.keyDown(tabs[1], { key: "End" });
    expect(tabs[2]).toHaveAttribute("aria-selected", "true");
    expect(window.location.hash).toBe("#online");

    fireEvent.keyDown(tabs[2], { key: "ArrowDown" });
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(window.location.hash).toBe("#bot");
  });

  it("initializes from URL hash over stored last-used mode", async () => {
    window.localStorage.setItem(LAST_USED_MODE_KEY, "local");
    window.history.replaceState(null, "", "/modes#online");

    render(<ModePicker />);
    await waitFor(() => {
      expect(screen.getByRole("tab", { name: /vs Friend/i })).toHaveAttribute(
        "aria-selected",
        "true",
      );
    });
  });

  it("shows an inline sign-in prompt for Online when signed out", () => {
    window.history.replaceState(null, "", "/modes#online");
    render(<ModePicker />);
    fireEvent.click(screen.getByRole("tab", { name: /vs Friend/i }));

    expect(screen.getByText("Sign in required for online duels")).toBeInTheDocument();
    const signInLink = screen.getByRole("link", { name: /Sign in to play online/i });
    expect(signInLink.getAttribute("href")).toContain("/sign-in?next=");
    expect(screen.queryByRole("button", { name: "Open Room Lobby" })).toBeNull();
  });

  it("lets signed-in players validate and deep-link Join by Code", () => {
    mockSession = { user: { id: "u1", name: "Alice", email: "a@test.com" } };
    render(<ModePicker />);
    fireEvent.click(screen.getByRole("tab", { name: /vs Friend/i }));
    fireEvent.click(screen.getByRole("button", { name: "Join by code" }));

    fireEvent.click(screen.getByRole("button", { name: /Join Room/i }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a 6-character room code");

    fireEvent.change(screen.getByLabelText("Room Code"), { target: { value: "k7m9p2" } });
    fireEvent.click(screen.getByRole("button", { name: /Join Room/i }));
    expect(mockPush).toHaveBeenCalledWith("/play?mode=friend&room=K7M9P2");
  });

  it("persists chosen bot rules and deep-links to /play", () => {
    render(<ModePicker />);
    fireEvent.click(screen.getByRole("button", { name: /Hard/i }));
    fireEvent.click(screen.getByRole("button", { name: "Black" }));
    fireEvent.click(screen.getByRole("button", { name: /Master/i }));
    fireEvent.click(screen.getByRole("button", { name: /Start Bot Match/i }));

    expect(mockSaveDefaultSettings).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith(
      "/play?mode=bot&difficulty=hard&color=black&preset=master",
    );
  });

  it("works seamlessly with 4 modes from a single config array", () => {
    const fourModes: readonly PlayModeDef[] = [
      ...PLAY_MODES,
      {
        id: "fourth",
        hash: "fourth",
        title: "Custom Slot",
        shortLine: "Extra entry",
        description: "Confirms master-detail scales to 4+ modes.",
        href: "/play?mode=local",
        preloadMode: "local",
        requiresAuth: false,
        art: "emblem",
        ctaLabel: "Open Fourth",
        options: { kind: "none" },
      },
    ];
    render(<ModePicker modes={fourModes} />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.length).toBe(4);
    fireEvent.click(tabs[3]);
    expect(tabs[3]).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { name: "Custom Slot" })).toBeInTheDocument();
  });
});
