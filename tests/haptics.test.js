// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import {
  HAPTIC_PATTERNS,
  HAPTICS_STORAGE_KEY,
  isAppleTouchDevice,
  isHapticsEnabled,
  setHapticsEnabled,
  triggerHaptic
} from "../lib/haptics.js";

function createMemoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, val) => { data.set(key, String(val)); },
    removeItem: (key) => { data.delete(key); }
  };
}

function makeMockWin({ reducedMotion = false, coarsePointer = true, now = 1000, storage = createMemoryStorage() } = {}) {
  let clock = now;
  return {
    localStorage: storage,
    performance: { now: () => clock },
    advanceTime: (ms) => { clock += ms; },
    matchMedia: vi.fn((query) => ({
      matches:
        query === "(prefers-reduced-motion: reduce)"
          ? reducedMotion
          : query === "(pointer: coarse)"
            ? coarsePointer
            : false
    }))
  };
}

describe("lib/haptics", () => {
  it("defaults to enabled and persists preference safely", () => {
    const storage = createMemoryStorage();
    expect(isHapticsEnabled({ storage })).toBe(true);
    expect(setHapticsEnabled(false, { storage })).toBe(false);
    expect(storage.getItem(HAPTICS_STORAGE_KEY)).toBe("off");
    expect(isHapticsEnabled({ storage })).toBe(false);
    expect(setHapticsEnabled(true, { storage })).toBe(true);
    expect(storage.getItem(HAPTICS_STORAGE_KEY)).toBe("on");
    expect(isHapticsEnabled({ storage })).toBe(true);

    const brokenStorage = {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("blocked"); }
    };
    expect(isHapticsEnabled({ storage: brokenStorage })).toBe(true);
    expect(() => setHapticsEnabled(false, { storage: brokenStorage })).not.toThrow();
  });

  it("fires restrained navigator.vibrate patterns on Android touch devices and respects cooldown", () => {
    const win = makeMockWin();
    const vibrate = vi.fn(() => true);
    const nav = { vibrate, maxTouchPoints: 5, userAgent: "Mozilla/5.0 (Linux; Android 14)" };
    delete document.documentElement.dataset.overlayInput;

    expect(triggerHaptic("selection", { win, doc: document, nav })).toBe(true);
    expect(vibrate).toHaveBeenLastCalledWith(HAPTIC_PATTERNS.selection);

    // Within 24ms cooldown -> suppressed
    win.advanceTime(10);
    expect(triggerHaptic("light", { win, doc: document, nav })).toBe(false);
    expect(vibrate).toHaveBeenCalledTimes(1);

    // After cooldown -> fires next pattern
    win.advanceTime(30);
    expect(triggerHaptic("light", { win, doc: document, nav })).toBe(true);
    expect(vibrate).toHaveBeenLastCalledWith(HAPTIC_PATTERNS.light);

    win.advanceTime(30);
    expect(triggerHaptic("success", { win, doc: document, nav })).toBe(true);
    expect(vibrate).toHaveBeenLastCalledWith([...HAPTIC_PATTERNS.success]);

    win.advanceTime(30);
    expect(triggerHaptic("warning", { win, doc: document, nav })).toBe(true);
    expect(vibrate).toHaveBeenLastCalledWith([...HAPTIC_PATTERNS.warning]);
  });

  it("uses transient native switch tick on iOS touch WebKit without leaking DOM or stealing focus", () => {
    document.body.innerHTML = `<button id="saveBtn" type="button">Save</button>`;
    delete document.documentElement.dataset.overlayInput;
    const saveBtn = document.getElementById("saveBtn");
    saveBtn.focus();

    const win = makeMockWin();
    const nav = {
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15",
      platform: "iPhone",
      maxTouchPoints: 5
    };

    let sawSwitchInput = false;
    const origClick = HTMLLabelElement.prototype.click;
    const clickSpy = vi.spyOn(HTMLLabelElement.prototype, "click").mockImplementation(function () {
      const switchEl = document.getElementById(this.htmlFor);
      if (switchEl?.tagName === "INPUT" && switchEl.hasAttribute("switch")) {
        sawSwitchInput = true;
      }
      return origClick.call(this);
    });

    try {
      expect(isAppleTouchDevice(win, nav)).toBe(true);
      expect(triggerHaptic("light", { win, doc: document, nav })).toBe(true);
      expect(sawSwitchInput).toBe(true);
      // Zero transient bridge nodes remain after trigger.
      expect(document.querySelector('[data-haptic-bridge="ios-switch"]')).toBeNull();
      // Active focus remains intact.
      expect(document.activeElement).toBe(saveBtn);
    } finally {
      clickSpy.mockRestore();
    }
  });

  it("mounts the transient iOS switch inside an open modal dialog so inert background never blocks it", () => {
    document.body.innerHTML = `<dialog id="testDialog" open><button id="insideBtn" type="button">Toggle</button></dialog>`;
    const dialog = document.getElementById("testDialog");
    const insideBtn = document.getElementById("insideBtn");
    const win = makeMockWin();
    const nav = {
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
      platform: "MacIntel",
      maxTouchPoints: 5
    };

    let mountedInsideDialog = false;
    const clickSpy = vi.spyOn(HTMLLabelElement.prototype, "click").mockImplementation(function () {
      mountedInsideDialog = dialog.contains(this);
    });

    try {
      expect(triggerHaptic("selection", { win, doc: document, nav, event: { type: "click", detail: 1, target: insideBtn } })).toBe(true);
      expect(mountedInsideDialog).toBe(true);
      expect(dialog.querySelector('[data-haptic-bridge="ios-switch"]')).toBeNull();
    } finally {
      clickSpy.mockRestore();
    }
  });

  it("stays silent when disabled, reduced motion is on, keyboard/mouse input is used, or device is non-touch desktop", () => {
    delete document.documentElement.dataset.overlayInput;
    const vibrate = vi.fn(() => true);
    const androidNav = { vibrate, maxTouchPoints: 5, userAgent: "Android" };

    // Disabled in settings
    const disabledWin = makeMockWin();
    setHapticsEnabled(false, { win: disabledWin });
    expect(triggerHaptic("light", { win: disabledWin, doc: document, nav: androidNav })).toBe(false);

    // Reduced motion
    const reducedWin = makeMockWin({ reducedMotion: true });
    expect(triggerHaptic("light", { win: reducedWin, doc: document, nav: androidNav })).toBe(false);

    // Keyboard overlay mode
    const normalWin = makeMockWin();
    document.documentElement.dataset.overlayInput = "keyboard";
    expect(triggerHaptic("light", { win: normalWin, doc: document, nav: androidNav })).toBe(false);
    delete document.documentElement.dataset.overlayInput;

    // Mouse pointer or keyboard click (detail === 0)
    expect(triggerHaptic("light", { win: normalWin, doc: document, nav: androidNav, event: { type: "pointerdown", pointerType: "mouse" } })).toBe(false);
    expect(triggerHaptic("light", { win: normalWin, doc: document, nav: androidNav, event: { type: "click", detail: 0 } })).toBe(false);

    // Desktop non-touch macOS Safari and desktop Chrome
    const desktopWin = makeMockWin({ coarsePointer: false });
    const macSafariNav = { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)", platform: "MacIntel", maxTouchPoints: 0 };
    const desktopChromeNav = { vibrate, maxTouchPoints: 0, userAgent: "Mozilla/5.0 (Macintosh)" };
    expect(isAppleTouchDevice(desktopWin, macSafariNav)).toBe(false);
    expect(triggerHaptic("light", { win: desktopWin, doc: document, nav: macSafariNav })).toBe(false);
    expect(triggerHaptic("light", { win: desktopWin, doc: document, nav: desktopChromeNav })).toBe(false);
    expect(vibrate).not.toHaveBeenCalled();
  });
});
