// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  SEG_EDGE_PULL_MAX_PX,
  SEG_MAX_DRAG_STRETCH_RATIO,
  SEG_TRACK_NUDGE_MAX_PX,
  animateTabIndicator,
  bindSegmentedPill,
  computeDragBounds,
  computeSquashScaleY,
  elasticSpringStep,
  mapStickyCenter,
  resolveDragTargetIndex,
  scrubTabIndicator
} from "../lib/segmented-pill.js";

const UNEQUAL_SEGMENTS = [
  { left: 2, right: 52, width: 50, center: 27, disabled: false },
  { left: 54, right: 174, width: 120, center: 114, disabled: false },
  { left: 176, right: 256, width: 80, center: 216, disabled: false }
];

describe("segmented pill jelly spring & sticky-resistance math", () => {
  it("produces genuine underdamped overshoot and settles cleanly", () => {
    let pos = 0;
    let vel = 0;
    let maxPos = 0;
    for (let i = 0; i < 60; i += 1) {
      const next = elasticSpringStep(pos, 100, vel, 1 / 60, 31.5, 0.58);
      pos = next.position;
      vel = next.velocity;
      if (pos > maxPos) maxPos = pos;
    }
    // Underdamped zeta=0.58 visibly overshoots 100 before settling cleanly back to 100
    expect(maxPos).toBeGreaterThan(104);
    expect(maxPos).toBeLessThan(115);
    expect(Math.abs(pos - 100)).toBeLessThan(0.2);
  });

  it("computes volume-conserving vertical squash-and-stretch", () => {
    // Stretched wide -> thins vertically (< 1)
    expect(computeSquashScaleY(120, 100)).toBeLessThan(0.95);
    expect(computeSquashScaleY(120, 100)).toBeGreaterThanOrEqual(0.88);
    // Compressed on landing rebound -> plumps softly (> 1)
    expect(computeSquashScaleY(88, 100)).toBeGreaterThan(1.02);
    expect(computeSquashScaleY(88, 100)).toBeLessThanOrEqual(1.07);
    // Neutral at rest
    expect(computeSquashScaleY(100, 100)).toBe(1);
  });

  it("resists initial movement near segment centers while remaining strictly monotonic", () => {
    const start = mapStickyCenter(27, UNEQUAL_SEGMENTS);
    expect(start.center).toBeCloseTo(27, 5);
    expect(start.edgePull).toBe(0);

    // 10px drag away from first center moves noticeably less than 10px (palpable sticky grip)
    const smallPull = mapStickyCenter(37, UNEQUAL_SEGMENTS);
    expect(smallPull.center - 27).toBeGreaterThan(0);
    expect(smallPull.center - 27).toBeLessThan(6.5);

    // Midpoint stays exact and crossing is monotonic
    const mid = mapStickyCenter((27 + 114) / 2, UNEQUAL_SEGMENTS);
    expect(mid.center).toBeCloseTo((27 + 114) / 2, 5);

    let prev = -Infinity;
    for (let x = 27; x <= 216; x += 3) {
      const mapped = mapStickyCenter(x, UNEQUAL_SEGMENTS);
      expect(mapped.center).toBeGreaterThanOrEqual(prev);
      prev = mapped.center;
    }
  });

  it("caps outer edge rubber-band pull and subtle track lean asymptotically", () => {
    const leftHardPull = mapStickyCenter(-400, UNEQUAL_SEGMENTS);
    expect(leftHardPull.edgePull).toBeLessThan(0);
    expect(Math.abs(leftHardPull.edgePull)).toBeLessThanOrEqual(SEG_EDGE_PULL_MAX_PX);
    expect(Math.abs(leftHardPull.edgePull)).toBeGreaterThan(7);

    const rightBounds = computeDragBounds(800, UNEQUAL_SEGMENTS);
    expect(rightBounds.edgePull).toBeGreaterThan(7);
    expect(rightBounds.edgePull).toBeLessThanOrEqual(SEG_EDGE_PULL_MAX_PX);
    expect(rightBounds.trackNudge).toBeGreaterThan(1.5);
    expect(rightBounds.trackNudge).toBeLessThanOrEqual(SEG_TRACK_NUDGE_MAX_PX);
    expect(rightBounds.scaleY).toBeLessThan(0.97);
  });

  it("stretches like jelly mid-pull with vertical thinning while staying bounded", () => {
    const atFirst = computeDragBounds(27, UNEQUAL_SEGMENTS);
    expect(atFirst.width).toBeCloseTo(50, 2);
    expect(atFirst.scaleY).toBeCloseTo(1, 2);

    const midpointRaw = (27 + 114) / 2;
    const atMid = computeDragBounds(midpointRaw, UNEQUAL_SEGMENTS);
    const baseMidWidth = (50 + 120) / 2;
    expect(atMid.width).toBeGreaterThan(baseMidWidth * 1.1);
    expect(atMid.width).toBeLessThanOrEqual(baseMidWidth * (1 + SEG_MAX_DRAG_STRETCH_RATIO + 0.001));
    expect(atMid.scaleY).toBeLessThan(0.95);
    expect(atMid.scaleY).toBeGreaterThanOrEqual(0.88);
  });

  it("applies boundary hysteresis to prevent flicker and supports flick promotion on release", () => {
    const mid = (27 + 114) / 2;
    expect(resolveDragTargetIndex(mid + 2, UNEQUAL_SEGMENTS, 0)).toBe(0);
    expect(resolveDragTargetIndex(mid + 6, UNEQUAL_SEGMENTS, 0)).toBe(1);
    expect(resolveDragTargetIndex(mid - 2, UNEQUAL_SEGMENTS, 1)).toBe(1);
    expect(resolveDragTargetIndex(mid - 6, UNEQUAL_SEGMENTS, 1)).toBe(0);

    expect(
      resolveDragTargetIndex(45, UNEQUAL_SEGMENTS, 0, {
        allowFlick: true,
        velocityPxPerSec: 600,
        travelPx: 18
      })
    ).toBe(1);
  });
});

describe("bindSegmentedPill DOM & gesture contracts", () => {
  function setupTrack({ disabledSecond = false, variant = "strong" } = {}) {
    document.body.innerHTML = `
      <div id="track" role="group">
        <button id="opt0" class="tab active" data-opt="0" aria-pressed="true"><span>Feed</span></button>
        <button id="opt1" class="tab" data-opt="1" aria-pressed="false" ${disabledSecond ? "disabled" : ""}><span>Saved</span><span id="savedCount" class="mobile-dock-count">4</span></button>
      </div>
    `;
    const track = document.getElementById("track");
    const opt0 = document.getElementById("opt0");
    const opt1 = document.getElementById("opt1");
    track.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 48, right: 200, bottom: 48 });
    opt0.getBoundingClientRect = () => ({ left: 4, top: 4, width: 88, height: 40, right: 92, bottom: 44 });
    opt1.getBoundingClientRect = () => ({ left: 96, top: 4, width: 100, height: 40, right: 196, bottom: 44 });
    return { track, opt0, opt1 };
  }

  function pointerEvent(type, { clientX, clientY = 24, pointerId = 1, button = 0 } = {}) {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperties(event, {
      clientX: { value: clientX },
      clientY: { value: clientY },
      pointerId: { value: pointerId },
      button: { value: button },
      isPrimary: { value: true }
    });
    return event;
  }

  it("mounts decorative overlay without duplicate IDs or interactive descendants", () => {
    const { track } = setupTrack({ variant: "strong" });
    const ctrl = bindSegmentedPill(track, { itemSelector: ".tab", variant: "strong" });

    expect(track.querySelectorAll(".seg-pill-thumb")).toHaveLength(1);
    const overlay = track.querySelector(".seg-pill-overlay");
    expect(overlay).not.toBeNull();
    expect(overlay.getAttribute("aria-hidden")).toBe("true");
    expect(overlay.querySelectorAll("[id]")).toHaveLength(0);
    expect(overlay.querySelectorAll("button, input, [data-opt]")).toHaveLength(0);
    expect(document.querySelectorAll("#savedCount")).toHaveLength(1);
    ctrl.destroy();
  });

  it("never commits mid-drag, commits exactly once on release, and suppresses trailing click", () => {
    const { track, opt0, opt1 } = setupTrack({ variant: "strong" });
    let commits = 0;
    opt1.addEventListener("click", () => {
      commits += 1;
      opt0.classList.remove("active");
      opt0.setAttribute("aria-pressed", "false");
      opt1.classList.add("active");
      opt1.setAttribute("aria-pressed", "true");
    });

    const ctrl = bindSegmentedPill(track, { itemSelector: ".tab", variant: "strong" });

    track.dispatchEvent(pointerEvent("pointerdown", { clientX: 48 }));
    track.dispatchEvent(pointerEvent("pointermove", { clientX: 64 }));
    track.dispatchEvent(pointerEvent("pointermove", { clientX: 150 }));
    expect(commits).toBe(0);
    expect(opt1.classList.contains("is-seg-preview")).toBe(true);

    track.dispatchEvent(pointerEvent("pointerup", { clientX: 150 }));
    expect(commits).toBe(1);

    opt1.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    expect(commits).toBe(1);
    ctrl.destroy();
  });

  it("restores committed selection with zero commits on pointercancel and ignores disabled items", () => {
    const { track, opt1 } = setupTrack({ variant: "strong" });
    let commits = 0;
    opt1.addEventListener("click", () => { commits += 1; });
    const ctrl = bindSegmentedPill(track, { itemSelector: ".tab", variant: "strong" });

    track.dispatchEvent(pointerEvent("pointerdown", { clientX: 48 }));
    track.dispatchEvent(pointerEvent("pointermove", { clientX: 150 }));
    track.dispatchEvent(pointerEvent("pointercancel", { clientX: 150 }));
    expect(commits).toBe(0);
    ctrl.destroy();

    const disabledSetup = setupTrack({ disabledSecond: true, variant: "strong" });
    let disabledCommits = 0;
    disabledSetup.opt1.addEventListener("click", () => { disabledCommits += 1; });
    const ctrl2 = bindSegmentedPill(disabledSetup.track, { itemSelector: ".tab", variant: "strong" });
    disabledSetup.track.dispatchEvent(pointerEvent("pointerdown", { clientX: 48 }));
    disabledSetup.track.dispatchEvent(pointerEvent("pointermove", { clientX: 150 }));
    disabledSetup.track.dispatchEvent(pointerEvent("pointerup", { clientX: 150 }));
    expect(disabledCommits).toBe(0);
    ctrl2.destroy();
  });

  it("clears pressing state cleanly on pointerleave and window blur without stuck gesture", () => {
    const { track } = setupTrack({ variant: "strong" });
    const ctrl = bindSegmentedPill(track, { itemSelector: ".tab", variant: "strong" });

    track.dispatchEvent(pointerEvent("pointerdown", { clientX: 48 }));
    expect(track.classList.contains("is-seg-pressing")).toBe(true);
    track.dispatchEvent(new Event("pointerleave"));
    expect(track.classList.contains("is-seg-pressing")).toBe(false);

    track.dispatchEvent(pointerEvent("pointerdown", { clientX: 48 }));
    expect(track.classList.contains("is-seg-pressing")).toBe(true);
    window.dispatchEvent(new Event("blur"));
    expect(track.classList.contains("is-seg-pressing")).toBe(false);
    ctrl.destroy();
  });

  it("updates .detail-tab-indicator transform in place and supports live swipe scrubbing", () => {
    const indicator = document.createElement("span");
    indicator.className = "detail-tab-indicator";
    document.body.appendChild(indicator);
    animateTabIndicator(indicator, 0, { immediate: true });
    expect(indicator.style.transform).toBe("translateX(0%)");
    scrubTabIndicator(indicator, 0.45);
    expect(indicator.style.transform).toContain("translateX(45.00%)");
    expect(indicator.style.transform).toContain("scaleX(");
    animateTabIndicator(indicator, 2, { immediate: true });
    expect(indicator.style.transform).toBe("translateX(200%)");
    expect(indicator.dataset.springIndicator).toBe("true");
  });

  it("scrubs segmented pill smoothly during external content swipe and releases cleanly", () => {
    const { track } = setupTrack({ variant: "tonal" });
    const ctrl = bindSegmentedPill(track, { itemSelector: ".tab", variant: "tonal" });
    const thumb = track.querySelector(".seg-pill-thumb");
    const restTransform = thumb.style.transform;
    const restWidth = thumb.style.width;

    ctrl.scrub(0.45);
    expect(track.classList.contains("is-seg-animating")).toBe(true);
    expect(thumb.style.transform).not.toBe(restTransform);
    expect(thumb.style.width).toBe(restWidth);
    expect(thumb.style.transform).toContain("scaleX(");

    ctrl.scrub(null, { settle: true });
    ctrl.sync({ immediate: true });
    expect(track.classList.contains("is-seg-animating")).toBe(false);
    ctrl.destroy();
  });
});
