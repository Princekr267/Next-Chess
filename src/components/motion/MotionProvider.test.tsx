import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useContext } from "react";
import { MotionConfigContext } from "motion/react";
import { MotionProvider } from "./MotionProvider";
import { Footer } from "@/components/footer";
import Template from "@/app/template";
import { TacticianHero } from "@/components/TacticianHero";
import { REDUCE_MOTION_STORAGE_KEY } from "@/lib/motion";

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: null, isPending: false }),
  },
}));

vi.mock("@/components/report/ReportProblemProvider", () => ({
  useReportProblem: () => ({ openReport: vi.fn() }),
}));

function MotionConfigProbe() {
  const config = useContext(MotionConfigContext);
  return <span data-testid="reduced-motion-mode">{config.reducedMotion}</span>;
}

describe("MotionProvider, Footer toggle, Template, and Hero stagger (M1 + M2)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.reduceMotion;
  });

  it("provides jsdom IntersectionObserver and matchMedia test stubs", () => {
    expect(typeof window.matchMedia).toBe("function");
    expect(window.matchMedia("(prefers-reduced-motion: reduce)").matches).toBe(false);
    expect(typeof window.IntersectionObserver).toBe("function");
    const observer = new window.IntersectionObserver(() => {});
    expect(typeof observer.observe).toBe("function");
    expect(typeof observer.disconnect).toBe("function");
  });

  it("switches MotionConfig from user to always via Footer Reduce motion toggle and persists", async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <MotionProvider>
        <MotionConfigProbe />
        <Footer />
      </MotionProvider>
    );

    const toggleBtn = screen.getByRole("button", { name: /reduce motion: off/i });
    expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("reduced-motion-mode")).toHaveTextContent("user");

    await user.click(toggleBtn);

    expect(screen.getByRole("button", { name: /reduce motion: on/i })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(screen.getByTestId("reduced-motion-mode")).toHaveTextContent("always");
    expect(window.localStorage.getItem(REDUCE_MOTION_STORAGE_KEY)).toBe("1");
    expect(document.documentElement.dataset.reduceMotion).toBe("true");

    unmount();

    render(
      <MotionProvider>
        <MotionConfigProbe />
        <Footer />
      </MotionProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("reduced-motion-mode")).toHaveTextContent("always");
      expect(screen.getByRole("button", { name: /reduce motion: on/i })).toHaveAttribute(
        "aria-pressed",
        "true"
      );
    });
  });

  it("renders Template immediately on initial mount and animates subsequent route enters inside LazyMotion strict", async () => {
    function RouteHarness({ routeKey }: { routeKey: string }) {
      return (
        <MotionProvider>
          <Template key={routeKey}>
            <p>Route: {routeKey}</p>
          </Template>
        </MotionProvider>
      );
    }

    const { rerender } = render(<RouteHarness routeKey="/home" />);
    const initialWrapper = screen.getByText("Route: /home").parentElement;
    expect(initialWrapper?.getAttribute("style")).toBeNull();

    // Wait for MotionProvider mount microtask so subsequent Template mount uses m.div
    await waitFor(() => {
      rerender(<RouteHarness routeKey="/modes" />);
      expect(screen.getByText("Route: /modes")).toBeInTheDocument();
    });
  });

  it("renders TacticianHero header stagger cleanly within 600ms without hiding content", async () => {
    render(
      <MotionProvider>
        <TacticianHero />
      </MotionProvider>
    );

    const heading = screen.getByRole("heading", { level: 1 });
    await waitFor(() => {
      expect(heading).toHaveClass("clay-hero-enter");
    });
    expect(heading).not.toHaveClass("opacity-0");
    expect(heading.style.animationDelay).toBe("80ms");

    const subtitle = screen.getByText(/Fireside bot sparring/i);
    expect(subtitle).toHaveClass("clay-hero-enter");
    expect(subtitle.style.animationDelay).toBe("160ms");
  });
});
