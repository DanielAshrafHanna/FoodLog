// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { bindSheetSwipe, sheetSwipeShouldDismiss, springStep } from "../lib/sheet-swipe.js";

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe("sheet swipe physics and thresholds", () => {
  it("commits dismissal past the distance threshold or on a fast downward flick", () => {
    expect(sheetSwipeShouldDismiss(110, 0, 400)).toBe(true);
    expect(sheetSwipeShouldDismiss(40, 720, 400)).toBe(true);
    expect(sheetSwipeShouldDismiss(24, 900, 400)).toBe(false);
    expect(sheetSwipeShouldDismiss(50, 100, 400)).toBe(false);
  });

  it("rejects dismissal when the user reverses direction upward", () => {
    expect(sheetSwipeShouldDismiss(160, -320, 400)).toBe(false);
    expect(sheetSwipeShouldDismiss(95, -260, 320)).toBe(false);
  });

  it("converges smoothly toward the target without oscillation", () => {
    const start = springStep(120, 0, 0, 0);
    const mid = springStep(120, 0, 0, 0.11);
    const end = springStep(120, 0, 0, 0.6);
    expect(start.position).toBeCloseTo(120, 5);
    expect(mid.position).toBeGreaterThan(0);
    expect(mid.position).toBeLessThan(120);
    expect(Math.abs(end.position)).toBeLessThan(0.5);
  });

  it("expires post-drag click suppression automatically when no trailing click arrives", () => {
    vi.useFakeTimers();
    const dialog = document.createElement("dialog");
    dialog.open = true;
    dialog.innerHTML = `<div class="sheet-card"><div class="sheet-handle"></div><button type="button" id="insideBtn">Inside</button></div>`;
    document.body.append(dialog);
    const surface = dialog.querySelector(".sheet-card");
    surface.animate = () => ({ currentTime: 0, cancel() {}, finished: new Promise(() => {}) });
    const handle = dialog.querySelector(".sheet-handle");
    const button = dialog.querySelector("#insideBtn");
    const clicks = vi.fn();
    button.addEventListener("click", clicks);

    const teardown = bindSheetSwipe(dialog, { onDismiss: () => { dialog.open = false; } });
    // Small downward drag below dismissal threshold that snaps back without firing a trailing click.
    const fire = (type, y) => {
      const evt = new Event(type, { bubbles: true, cancelable: true });
      Object.assign(evt, { pointerId: 1, button: 0, isPrimary: true, clientX: 100, clientY: y });
      handle.dispatchEvent(evt);
    };
    fire("pointerdown", 100);
    fire("pointermove", 125);
    fire("pointerup", 125);

    // Immediate trailing click from the drag itself is suppressed.
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
    expect(clicks).toHaveBeenCalledTimes(0);

    // Another drag with NO trailing click: after 140ms, a fresh click without pointerdown still works.
    fire("pointerdown", 100);
    fire("pointermove", 125);
    fire("pointerup", 125);
    vi.advanceTimersByTime(140);
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
    expect(clicks).toHaveBeenCalledTimes(1);
    teardown();
  });
});
