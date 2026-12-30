// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import {
  animateBookmarkPop,
  animateChipPop,
  animateCountBump,
  animateFeedTransition,
  animateHeartPop,
  animateMorphPill,
  animateStarTick,
  bindToastSwipe,
  cancelMorphPill,
  mapSwipeContentOffset,
  mapToastDragY,
  springLinearEasing
} from "../lib/micro-motion.js";

function makeAnimatable(tag = "div") {
  const el = document.createElement(tag);
  const calls = [];
  el.animate = vi.fn((keyframes, options) => {
    const anim = { cancel: vi.fn(), finished: Promise.resolve() };
    calls.push({ keyframes, options, anim });
    return anim;
  });
  document.body.appendChild(el);
  return { el, calls };
}

describe("micro-motion WAAPI helpers", () => {
  it("runs elastic heart, bookmark, count, chip, and star tick animations and cancels overlapping runs", () => {
    document.body.innerHTML = "";
    delete document.documentElement.dataset.overlayInput;

    const heart = makeAnimatable("svg");
    animateHeartPop(heart.el);
    animateHeartPop(heart.el);
    expect(heart.calls).toHaveLength(2);
    expect(heart.calls[0].anim.cancel).toHaveBeenCalledTimes(1);

    const bookmark = makeAnimatable("svg");
    animateBookmarkPop(bookmark.el);
    expect(bookmark.calls).toHaveLength(1);
    expect(bookmark.calls[0].keyframes.length).toBeGreaterThanOrEqual(4);

    const badge = makeAnimatable("span");
    animateCountBump(badge.el, { direction: 1 });
    animateCountBump(badge.el, { direction: -1 });
    expect(badge.calls).toHaveLength(2);
    expect(badge.calls[0].keyframes[0].transform).toContain("7px");
    expect(badge.calls[1].keyframes[0].transform).toContain("-7px");

    const chip = makeAnimatable("button");
    animateChipPop(chip.el);
    expect(chip.calls).toHaveLength(1);

    const fill = makeAnimatable("span");
    const readout = makeAnimatable("span");
    animateStarTick(fill.el, readout.el, 5);
    expect(fill.calls).toHaveLength(1);
    expect(readout.calls).toHaveLength(1);
    expect(fill.calls[0].options.duration).toBeGreaterThan(250);
  });

  it("skips animations under keyboard input or when animate=false", () => {
    document.body.innerHTML = "";
    const { el, calls } = makeAnimatable("svg");
    animateHeartPop(el, { animate: false });
    expect(calls).toHaveLength(0);

    document.documentElement.dataset.overlayInput = "keyboard";
    animateBookmarkPop(el);
    animateChipPop(el);
    expect(calls).toHaveLength(0);
    delete document.documentElement.dataset.overlayInput;
  });

  it("retargets the action without changing layout width or jumping on rapid taps", () => {
    const pill = makeAnimatable("button").el;
    let width = 150;
    Object.defineProperty(pill, "offsetWidth", { get: () => width });
    try {
      animateMorphPill(pill, null, 120);
      expect(pill.style.transform).toBe("scaleX(0.8)");
      width = 100;
      animateMorphPill(pill, null, 150);
      expect(pill.style.transform).toBe("scaleX(1.2)");
      expect(pill.style.width).toBe("");
    } finally {
      cancelMorphPill(pill);
    }
    expect(pill.style.transform).toBe("");
    expect(pill.classList.contains("is-morphing")).toBe(false);
  });

  it("morphs pill cleanly and falls back to pop when width is unchanged", () => {
    document.body.innerHTML = "";
    const pill = makeAnimatable("button");
    const icon = makeAnimatable("span");
    pill.el.appendChild(icon.el);
    Object.defineProperty(pill.el, "offsetWidth", { value: 120, configurable: true });

    animateMorphPill(pill.el, icon.el, 120);
    expect(icon.calls).toHaveLength(1);
    expect(pill.calls).toHaveLength(1);
  });

  it("compiles cached CSS linear() spring curves and runs directional feed transitions", () => {
    const springA = springLinearEasing({ stiffness: 420, damping: 28 });
    const springB = springLinearEasing({ stiffness: 420, damping: 28 });
    expect(springA).toBe(springB);
    expect(springA.easing).toMatch(/^linear\(0, .*1\)$/);
    expect(springA.duration).toBeGreaterThanOrEqual(180);
    expect(springA.duration).toBeLessThanOrEqual(700);

    document.body.innerHTML = "";
    delete document.documentElement.dataset.overlayInput;
    const feed = makeAnimatable("div");
    animateFeedTransition(feed.el, 1);
    animateFeedTransition(feed.el, -1);
    expect(feed.calls).toHaveLength(2);
    expect(feed.calls[0].anim.cancel).toHaveBeenCalledTimes(1);
    expect(feed.calls[0].keyframes[0].transform).toContain("12px");
    expect(feed.calls[1].keyframes[0].transform).toContain("-12px");
  });
});

describe("toast swipe-to-dismiss", () => {
  it("tracks downward drags 1:1 and applies bounded rubber-band resistance upward", () => {
    expect(mapToastDragY(0)).toBe(0);
    expect(mapToastDragY(30)).toBe(30);
    const upPull = mapToastDragY(-200);
    expect(upPull).toBeLessThan(0);
    expect(Math.abs(upPull)).toBeLessThanOrEqual(10);
  });

  it("dismisses when swiped past threshold, ignores Undo buttons, and restores on short pull or cancel", () => {
    document.body.innerHTML = `
      <div id="toast" class="toast is-open">
        Saved!
        <button id="undoBtn" class="toast-undo" type="button">Undo</button>
      </div>
    `;
    const toast = document.getElementById("toast");
    const undoBtn = document.getElementById("undoBtn");
    const onDismiss = vi.fn();
    const unbind = bindToastSwipe(toast, { onDismiss });

    const mk = (type, clientY, target = toast) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperties(event, {
        clientX: { value: 120 },
        clientY: { value: clientY },
        pointerId: { value: 3 },
        button: { value: 0 },
        isPrimary: { value: true }
      });
      target.dispatchEvent(event);
    };

    // Touch starting on Undo button must never trigger toast swipe
    mk("pointerdown", 600, undoBtn);
    mk("pointermove", 650, undoBtn);
    mk("pointerup", 650, undoBtn);
    expect(onDismiss).not.toHaveBeenCalled();

    // Short pull restores without dismissing
    mk("pointerdown", 600);
    mk("pointermove", 614);
    mk("pointerup", 614);
    expect(onDismiss).not.toHaveBeenCalled();

    // Cancelled drag restores without dismissing
    mk("pointerdown", 600);
    mk("pointermove", 645);
    mk("pointercancel", 645);
    expect(onDismiss).not.toHaveBeenCalled();

    // Downward swipe past 26px dismisses cleanly
    mk("pointerdown", 600);
    mk("pointermove", 640);
    mk("pointerup", 640);
    expect(onDismiss).toHaveBeenCalledTimes(1);

    unbind();
  });

  it("maps progressive horizontal menu swipe offsets with dead-end rubber-banding", () => {
    const mid = mapSwipeContentOffset(-120, { hasAdjacent: true });
    expect(mid.offset).toBeLessThan(-30);
    expect(mid.offset).toBeGreaterThan(-72);
    expect(mid.opacity).toBeLessThan(1);
    expect(mid.opacity).toBeGreaterThanOrEqual(0.84);
    expect(mid.progress).toBeLessThan(0);

    const deadEnd = mapSwipeContentOffset(-240, { hasAdjacent: false });
    expect(Math.abs(deadEnd.offset)).toBeLessThanOrEqual(18);
    expect(deadEnd.opacity).toBe(1);
    expect(Math.abs(deadEnd.progress)).toBeLessThanOrEqual(0.18);
  });
});
