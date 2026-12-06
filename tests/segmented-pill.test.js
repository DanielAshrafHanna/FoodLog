// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import {
  SEG_EDGE_PULL_MAX_PX,
  SEG_MAX_STRETCH_RATIO,
  animateTabIndicator,
  bindSegmentedPill,
  computeDragBounds,
  mapStickyCenter,
  resolveDragTargetIndex
} from "../lib/segmented-pill.js";
import { springStep } from "../lib/sheet-swipe.js";

const UNEQUAL_SEGMENTS = [
  { left: 2, right: 52, width: 50, center: 27, disabled: false },
  { left: 54, right: 174, width: 120, center: 114, disabled: false },
  { left: 176, right: 256, width: 80, center: 216, disabled: false }
];

describe("segmented pill sticky-resistance math", () => {
  it("resists initial movement near segment centers while remaining strictly monotonic", () => {
    const start = mapStickyCenter(27, UNEQUAL_SEGMENTS);
    expect(start.center).toBeCloseTo(27, 5);
    expect(start.edgePull).toBe(0);

    // 10px drag away from first center moves less than 10px (seated stickiness)
    const smallPull = mapStickyCenter(37, UNEQUAL_SEGMENTS);
    expect(smallPull.center - 27).toBeGreaterThan(0);
    expect(smallPull.center - 27).toBeLessThan(10);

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

  it("caps outer edge rubber-band pull asymptotically within 4-6px", () => {
    const leftHardPull = mapStickyCenter(-400, UNEQUAL_SEGMENTS);
    expect(leftHardPull.edgePull).toBeLessThan(0);
    expect(Math.abs(leftHardPull.edgePull)).toBeLessThanOrEqual(SEG_EDGE_PULL_MAX_PX);
    expect(Math.abs(leftHardPull.edgePull)).toBeGreaterThan(4);

    const rightHardPull = mapStickyCenter(800, UNEQUAL_SEGMENTS);
    expect(rightHardPull.edgePull).toBeGreaterThan(0);
    expect(rightHardPull.edgePull).toBeLessThanOrEqual(SEG_EDGE_PULL_MAX_PX);
    expect(rightHardPull.edgePull).toBeGreaterThan(4);
  });

  it("interpolates unequal widths smoothly and caps drag stretch at <= 3%", () => {
    const atFirst = computeDragBounds(27, UNEQUAL_SEGMENTS);
    expect(atFirst.width).toBeCloseTo(50, 2);

    const atSecond = computeDragBounds(114, UNEQUAL_SEGMENTS);
    expect(atSecond.width).toBeCloseTo(120, 2);

    const midpointRaw = (27 + 114) / 2;
    const atMid = computeDragBounds(midpointRaw, UNEQUAL_SEGMENTS);
    const baseMidWidth = (50 + 120) / 2;
    expect(atMid.width).toBeGreaterThan(baseMidWidth);
    expect(atMid.width).toBeLessThanOrEqual(baseMidWidth * (1 + SEG_MAX_STRETCH_RATIO + 0.0001));

    const atEdge = computeDragBounds(500, UNEQUAL_SEGMENTS);
    expect(atEdge.width).toBeLessThanOrEqual(80 * (1 + SEG_MAX_STRETCH_RATIO + 0.0001));
  });

  it("applies boundary hysteresis to prevent flicker and supports flick promotion on release", () => {
    const mid = (27 + 114) / 2; // 70.5
    // Inside +/-4px hysteresis deadband stays on current index 0
    expect(resolveDragTargetIndex(mid + 2, UNEQUAL_SEGMENTS, 0)).toBe(0);
    // Past midpoint + hysteresis commits to index 1
    expect(resolveDragTargetIndex(mid + 6, UNEQUAL_SEGMENTS, 0)).toBe(1);
    // Returning just inside deadband from index 1 stays on index 1
    expect(resolveDragTargetIndex(mid - 2, UNEQUAL_SEGMENTS, 1)).toBe(1);
    expect(resolveDragTargetIndex(mid - 6, UNEQUAL_SEGMENTS, 1)).toBe(0);

    // Deliberate fast flick promotes 1 segment on release
    expect(
      resolveDragTargetIndex(45, UNEQUAL_SEGMENTS, 0, {
        allowFlick: true,
        velocityPxPerSec: 600,
        travelPx: 18
      })
    ).toBe(1);
  });

  it("supports custom omega on shared critically damped springStep", () => {
    const defaultStep = springStep(0, 100, 0, 0.1);
    const fasterStep = springStep(0, 100, 0, 0.1, (2 * Math.PI) / 0.18);
    expect(fasterStep.position).toBeGreaterThan(defaultStep.position);
    expect(fasterStep.position).toBeLessThanOrEqual(100);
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
    // Still zero commits while dragging across option 1
    expect(commits).toBe(0);
    expect(opt1.classList.contains("is-seg-preview")).toBe(true);

    track.dispatchEvent(pointerEvent("pointerup", { clientX: 150 }));
    expect(commits).toBe(1);

    // Simulated trailing synthetic click right after pointerup must be swallowed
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

  it("updates .detail-tab-indicator transform in place without replacing the node", () => {
    const indicator = document.createElement("span");
    indicator.className = "detail-tab-indicator";
    document.body.appendChild(indicator);
    animateTabIndicator(indicator, 0, { immediate: true });
    expect(indicator.style.transform).toBe("translateX(0%)");
    animateTabIndicator(indicator, 2, { immediate: true });
    expect(indicator.style.transform).toBe("translateX(200%)");
    expect(indicator.dataset.springIndicator).toBe("true");
  });
});
