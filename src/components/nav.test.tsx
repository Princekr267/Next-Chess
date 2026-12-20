import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { serializeAvatar } from "@/lib/avatar";
import { Nav } from "./nav";

const mockPush = vi.fn();
const mockRefresh = vi.fn();
const mockSignOut = vi.fn();
const mockOpenThemePicker = vi.fn();
const mockToastError = vi.fn();

let mockPathname = "/modes";
let mockSession: { user: { id: string; name: string; email: string; image: string | null } } | null = null;

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: mockSession, isPending: false }),
    signOut: (opts?: unknown) => mockSignOut(opts),
  },
}));

vi.mock("@/components/themes/ThemeProvider", () => ({
  useThemeOptional: () => ({
    isMounted: true,
    themeId: "classic",
    selectionValue: "classic",
    autoThemeId: "classic",
    autoLabel: "Hearth",
    reduceEffects: false,
    openThemePicker: mockOpenThemePicker,
    selectThemeChoice: vi.fn(),
    setReduceEffects: vi.fn(),
  }),
}));

vi.mock("@/components/ui/toast", () => ({
  useToast: () => ({
    success: vi.fn(),
    error: mockToastError,
    info: vi.fn(),
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mockPathname = "/modes";
  mockSession = null;
});

describe("Compact Nav", () => {
  it("renders a single Sign in icon button when signed out", () => {
    render(<Nav />);
    const group = screen.getByRole("group", { name: "Controls and account" });
    expect(group.querySelector('a[aria-label="Sign in"]')).not.toBeNull();
    expect(group.querySelector('a[aria-label="Profile"]')).toBeNull();
    expect(group.querySelector('button[aria-label="Sign out"]')).toBeNull();
    expect(screen.getAllByRole("button", { name: "Choose theme" }).length).toBeGreaterThanOrEqual(1);
  });

  it("renders Profile and Sign out icon buttons in order when signed in and opens theme picker", () => {
    mockSession = {
      user: { id: "u1", name: "Alice", email: "a@test.com", image: null },
    };
    render(<Nav />);
    const group = screen.getByRole("group", { name: "Controls and account" });
    const controls = Array.from(group.querySelectorAll("button, a")).map((el) =>
      el.getAttribute("aria-label"),
    );

    expect(controls).toContain("Profile");
    expect(controls).toContain("Sign out");
    expect(controls.indexOf("Profile")).toBeLessThan(controls.indexOf("Sign out"));

    const themeBtn = screen.getAllByRole("button", { name: "Choose theme" })[0]!;
    fireEvent.click(themeBtn);
    expect(mockOpenThemePicker).toHaveBeenCalledTimes(1);
  });

  it("shows a toast when sign out fails", async () => {
    mockSession = {
      user: { id: "u1", name: "Alice", email: "a@test.com", image: null },
    };
    mockSignOut.mockRejectedValueOnce(new Error("network"));

    render(<Nav />);
    const signOutBtn = screen
      .getByRole("group", { name: "Controls and account" })
      .querySelector('button[aria-label="Sign out"]')!;

    fireEvent.click(signOutBtn);
    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith("Sign out failed", {
        description: "Please try again.",
      });
    });
  });

  it("renders the user's chess piece avatar in the Profile button and maps emoji/piece values to SVG glyphs", () => {
    mockSession = {
      user: {
        id: "u1",
        name: "Alice",
        email: "a@test.com",
        image: serializeAvatar({ piece: "♞", label: "Knight", bg: "#f5e4b0", textColor: "#5c3800" }),
      },
    };
    const { rerender } = render(<Nav />);
    const profileLink = screen
      .getByRole("group", { name: "Controls and account" })
      .querySelector('a[aria-label="Profile"]')!;
    expect(profileLink.querySelector('[data-avatar-piece="knight"]')).not.toBeNull();
    expect(profileLink.querySelector("svg")).not.toBeNull();

    mockSession = {
      user: {
        id: "u1",
        name: "Alice",
        email: "a@test.com",
        image: serializeAvatar({ piece: "👑", label: "Queen", bg: "#cce8f8", textColor: "#0c385c" }),
      },
    };
    rerender(<Nav />);
    expect(profileLink.querySelector('[data-avatar-piece="queen"]')).not.toBeNull();

    mockSession = {
      user: {
        id: "u1",
        name: "Alice",
        email: "a@test.com",
        image: serializeAvatar({ piece: "🏰", label: "Rook", bg: "#b0e5d0", textColor: "#053d2a" }),
      },
    };
    rerender(<Nav />);
    expect(profileLink.querySelector('[data-avatar-piece="rook"]')).not.toBeNull();
  });

  it("falls back to the user's initial medallion when no custom piece is saved", () => {
    mockSession = {
      user: { id: "u1", name: "Alice", email: "a@test.com", image: null },
    };
    render(<Nav />);
    const profileLink = screen
      .getByRole("group", { name: "Controls and account" })
      .querySelector('a[aria-label="Profile"]')!;
    const medallion = profileLink.querySelector('[data-avatar-piece="initial"]');
    expect(medallion).not.toBeNull();
    expect(medallion?.textContent).toBe("A");
  });

  it("highlights no primary nav link on the home page (/)", () => {
    mockPathname = "/";
    mockSession = {
      user: { id: "u1", name: "Alice", email: "a@test.com", image: null },
    };
    render(<Nav />);
    const nav = screen.getByRole("navigation", { name: "Primary navigation" });
    const links = Array.from(nav.querySelectorAll("a"));
    expect(links.length).toBeGreaterThanOrEqual(1);
    for (const link of links) {
      expect(link.getAttribute("aria-current")).toBeNull();
      expect(link.getAttribute("data-slide-active")).toBe("false");
    }
  });

  it("highlights Play when on /play", () => {
    mockPathname = "/play";
    render(<Nav />);
    const playLink = screen.getByRole("navigation", { name: "Primary navigation" }).querySelector('a[href="/modes"]')!;
    expect(playLink.getAttribute("aria-current")).toBe("page");
    expect(playLink.getAttribute("data-slide-active")).toBe("true");
  });
});
