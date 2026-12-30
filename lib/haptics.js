export const HAPTICS_STORAGE_KEY = "plate-log-haptics-v1";

/**
 * Restrained Apple-HIG-inspired vibration timings (ms) for navigator.vibrate():
 * - selection: crisp detent tick (tabs, chips, star steps, layout toggle)
 * - light: soft tactile confirm (bookmark/save, dish like, verdict tag)
 * - success: subtle double-pulse (enabling haptics, completed save)
 * - warning: brief cautious cadence (failed remote bookmark/like)
 */
export const HAPTIC_PATTERNS = Object.freeze({
  selection: 6,
  light: 10,
  success: Object.freeze([10, 42, 14]),
  warning: Object.freeze([12, 36, 12])
});

const lastHapticAtByWindow = new WeakMap();
let switchSequence = 0;

function safeStorage(win, explicitStorage) {
  if (explicitStorage !== undefined) return explicitStorage;
  try {
    return win?.localStorage ?? null;
  } catch {
    return null;
  }
}

export function isHapticsEnabled({ win = globalThis, storage } = {}) {
  const store = safeStorage(win, storage);
  if (!store) return true;
  try {
    return store.getItem(HAPTICS_STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setHapticsEnabled(enabled, { win = globalThis, storage } = {}) {
  const normalized = Boolean(enabled);
  const store = safeStorage(win, storage);
  if (store) {
    try {
      store.setItem(HAPTICS_STORAGE_KEY, normalized ? "on" : "off");
    } catch {
      // Ignore private-mode or quota storage errors.
    }
  }
  return normalized;
}

function prefersReducedMotion(win) {
  try {
    return Boolean(win?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
  } catch {
    return false;
  }
}

function isKeyboardOverlayMode(doc) {
  return doc?.documentElement?.dataset?.overlayInput === "keyboard";
}

function isNonTouchEvent(event) {
  if (!event) return false;
  if (event.type === "keydown" || event.type === "keyup") return true;
  if (event.pointerType === "mouse") return true;
  if (event.type === "click" && event.detail === 0) return true;
  return false;
}

function isTouchCapable(win, nav, event) {
  if (event?.pointerType === "touch" || event?.pointerType === "pen") return true;
  if (Number(nav?.maxTouchPoints ?? 0) > 0) return true;
  try {
    if (win?.matchMedia?.("(pointer: coarse)")?.matches) return true;
  } catch {
    // Ignore unsupported media queries.
  }
  return Boolean(win && "ontouchstart" in win);
}

export function isAppleTouchDevice(win = globalThis, nav = win?.navigator) {
  const ua = String(nav?.userAgent ?? "");
  const platform = String(nav?.platform ?? "");
  const maxTouch = Number(nav?.maxTouchPoints ?? 0);
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  if (platform === "MacIntel" && maxTouch > 1) return true;
  return false;
}

function resolveSwitchHostContainer(doc, event) {
  const targetDialog = event?.target?.closest?.("dialog[open]");
  if (targetDialog) return targetDialog;
  try {
    const openDialogs = doc.querySelectorAll?.("dialog[open]");
    if (openDialogs?.length) return openDialogs[openDialogs.length - 1];
  } catch {
    // Fall back to document.body.
  }
  return doc.body;
}

/**
 * Triggers a single Taptic Engine tick on iOS 17.4+ Safari / PWA via a transient
 * native <input type="checkbox" switch> toggled synchronously inside a user tap.
 * Mounted at viewport (0, 0) with opacity 0 and removed immediately so it never
 * scrolls the page, traps focus, or leaks into the accessibility tree.
 */
function triggerAppleSwitchTick(doc, event) {
  const container = resolveSwitchHostContainer(doc, event);
  if (!container?.appendChild) return false;

  const prevFocus = doc.activeElement;
  const switchId = `plate-log-haptic-switch-${(switchSequence += 1)}`;
  const host = doc.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.dataset.hapticBridge = "ios-switch";
  host.style.cssText =
    "position:fixed;top:0;left:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;contain:strict;";

  const input = doc.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  input.id = switchId;
  input.tabIndex = -1;
  input.setAttribute("aria-hidden", "true");
  input.style.cssText = "margin:0;padding:0;width:1px;height:1px;opacity:0;pointer-events:none;";

  const label = doc.createElement("label");
  label.htmlFor = switchId;
  label.tabIndex = -1;
  label.setAttribute("aria-hidden", "true");

  host.appendChild(input);
  host.appendChild(label);

  let triggered = false;
  try {
    container.appendChild(host);
    label.click();
    triggered = true;
  } catch {
    triggered = false;
  } finally {
    try {
      host.remove();
    } catch {
      // Ignore removal errors if container detached mid-event.
    }
    try {
      if (doc.activeElement === input) input.blur?.();
      if (
        prevFocus &&
        prevFocus !== doc.body &&
        prevFocus !== doc.documentElement &&
        prevFocus.isConnected &&
        doc.activeElement !== prevFocus
      ) {
        prevFocus.focus?.({ preventScroll: true });
      }
    } catch {
      // Never allow focus restoration errors to affect interactions.
    }
  }
  return triggered;
}

/**
 * Triggers subtle, cross-platform tactile feedback when enabled and appropriate:
 * - Android / Chrome: navigator.vibrate() with ultra-short Apple-like timings
 * - iOS 17.4+ Safari / PWA: guarded native switch tick (synchronous tap only)
 * - Desktop, keyboard, reduced-motion, or disabled preference: silent no-op
 */
export function triggerHaptic(
  style = "selection",
  {
    event = null,
    win = globalThis,
    doc = win?.document,
    nav = win?.navigator,
    storage,
    minIntervalMs = 24,
    force = false
  } = {}
) {
  if (!win || !nav) return false;
  if (!force && !isHapticsEnabled({ win, storage })) return false;
  if (prefersReducedMotion(win)) return false;
  if (isKeyboardOverlayMode(doc)) return false;
  if (isNonTouchEvent(event)) return false;
  if (!isTouchCapable(win, nav, event)) return false;

  const now = win.performance?.now?.() ?? Date.now();
  const lastAt = lastHapticAtByWindow.get(win) ?? -Infinity;
  if (minIntervalMs > 0 && now - lastAt < minIntervalMs) return false;

  if (typeof nav.vibrate === "function") {
    const pattern = HAPTIC_PATTERNS[style] ?? HAPTIC_PATTERNS.selection;
    try {
      const result = nav.vibrate(Array.isArray(pattern) ? [...pattern] : pattern);
      if (result !== false) {
        lastHapticAtByWindow.set(win, now);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  if (doc && isAppleTouchDevice(win, nav)) {
    const ok = triggerAppleSwitchTick(doc, event);
    if (ok) lastHapticAtByWindow.set(win, now);
    return ok;
  }

  return false;
}
