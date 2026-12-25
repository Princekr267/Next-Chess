import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FrostSnowdrift } from "./FrostSnowdrift";

describe("FrostSnowdrift", () => {
  it("is decorative and exposes one surface for flakes to land on", () => {
    const { container } = render(<FrostSnowdrift still={false} />);
    expect(screen.getByTestId("frost-snowdrift")).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelectorAll("[data-snow-surface]")).toHaveLength(1);
    expect(container.querySelectorAll(".frost-glint").length).toBeLessThanOrEqual(8);
    expect(container.querySelector("image, img")).toBeNull();
  });

  it("keeps the full drift but stops the glints when still", () => {
    const { container } = render(<FrostSnowdrift still />);
    expect(screen.getByTestId("frost-snowdrift")).toHaveAttribute("data-paused", "true");
    expect(container.querySelectorAll("[data-snow-surface] path")).toHaveLength(5);
  });

  it("leaves nothing behind after 20 theme switches", () => {
    for (let i = 0; i < 20; i += 1) render(<FrostSnowdrift still={false} />).unmount();
    expect(document.querySelector(".frost-drift")).toBeNull();
  });
});
