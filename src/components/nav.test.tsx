import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Nav } from "./nav";

const mockPush = vi.fn();
const mockRefresh = vi.fn();
const mockSignOut = vi.fn();
const mockOpenThemePicker = vi.fn();
const mockToastError = vi.fn();

let mockSession: { user: { id: string; name: string; email: string; image: null } } | null = null;

vi.mock("next/navigation", () => ({
  usePathname: () => "/modes",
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
  mockSession = null;
});

describe("Compact Nav", () => {
  it("renders a single Sign in icon button when signed out", () => {
    render(<Nav />);
    const group = screen.getByRole("group", { name: "Controls and account" });
    expect(group.querySelector('a[aria-label="Sign in"]')).not.toBeNull();
    expect(group.querySelector('a[aria-label="Profile"]')).toBeNull();
    expect(group.querySelector('button[aria-label="Sign out"]')).toBeNull();
    expect(group.querySelector('button[aria-label="Choose theme"]')).not.toBeNull();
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

    expect(controls).toContain("Choose theme");
    expect(controls).toContain("Profile");
    expect(controls).toContain("Sign out");
    expect(controls.indexOf("Choose theme")).toBeLessThan(controls.indexOf("Profile"));
    expect(controls.indexOf("Profile")).toBeLessThan(controls.indexOf("Sign out"));

    const themeBtn = group.querySelector('button[aria-label="Choose theme"]')!;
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
});
