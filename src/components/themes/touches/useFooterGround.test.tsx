import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useFooterGround } from "./useFooterGround";

const press = vi.fn();
const dispose = vi.fn();
const create = () => ({ setRunning: vi.fn(), touch: vi.fn(), press, dispose });

function Page() {
  const { ref, canvasRef } = useFooterGround(create, false);
  return (
    <>
      <main>above</main>
      <footer>
        <div ref={ref}><canvas ref={canvasRef} /></div>
        <p>words</p>
        <button type="button"><span>Theme</span></button>
      </footer>
    </>
  );
}

describe("useFooterGround", () => {
  it("passes on clicks beside the text and above the edge, but never those on a button", () => {
    const { unmount } = render(<Page />);
    fireEvent.click(screen.getByText("words"), { clientX: 30, clientY: 12 });
    expect(press).toHaveBeenLastCalledWith(30, 12);
    fireEvent.click(screen.getByText("above"));
    expect(press).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByText("Theme"));
    expect(press).toHaveBeenCalledTimes(2);

    unmount();
    fireEvent.click(document.body);
    expect(press).toHaveBeenCalledTimes(2);
    expect(dispose).toHaveBeenCalledTimes(1);
  });
});
