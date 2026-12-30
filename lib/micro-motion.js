import { elasticSpringStep } from "./segmented-pill.js";

const TOAST_SWIPE_LOCK_PX = 6;
const TOAST_DISMISS_OFFSET_PX = 26;
const TOAST_DISMISS_VELOCITY_PX_S = 320;
const TOAST_UP_PULL_MAX_PX = 10;
const SWIPE_CONTENT_MAX_PX = 72;
const SWIPE_DEAD_END_MAX_PX = 18;

const activeAnimations = new WeakMap();
const fabMorphState = new WeakMap();
const linearSpringCache = new Map();

function supportsLinearEasing(view = globalThis) {
  try {
    return Boolean(view?.CSS?.supports?.("animation-timing-function", "linear(0, 1)"));
  } catch {
    return false;
  }
}

/**
 * Compiles damped harmonic spring physics into a native CSS `linear(...)`
 * easing string so WAAPI runs authentic spring motion 100% on the GPU compositor.
 */
export function springLinearEasing({
  stiffness = 380,
  damping = 26,
  mass = 1,
  velocity = 0,
  samples = 36
} = {}) {
  const key = `${stiffness}:${damping}:${mass}:${Math.round(velocity * 10)}:${samples}`;
  const cached = linearSpringCache.get(key);
  if (cached) return cached;

  // Integrate damped spring from x=0 -> target=1 until settled.
  const dt = 1 / 120;
  const maxSteps = 240; // 2s cap
  let x = 0;
  let v = velocity;
  const points = [0];
  let settledAt = maxSteps;
  for (let i = 1; i <= maxSteps; i += 1) {
    const force = -stiffness * (x - 1) - damping * v;
    v += (force / mass) * dt;
    x += v * dt;
    points.push(x);
    if (i > 12 && Math.abs(x - 1) < 0.002 && Math.abs(v) < 0.01) {
      settledAt = i;
      break;
    }
  }
  const durationMs = Math.max(180, Math.min(700, Math.round(settledAt * dt * 1000)));
  const count = Math.max(10, samples);
  const stops = [];
  for (let i = 0; i <= count; i += 1) {
    const idx = Math.min(settledAt, Math.round((i / count) * settledAt));
    const val = i === 0 ? 0 : i === count ? 1 : Number(points[idx].toFixed(4));
    stops.push(val);
  }
  const result = { duration: durationMs, easing: `linear(${stops.join(", ")})` };
  linearSpringCache.set(key, result);
  return result;
}

function prefersReducedMotion(win = globalThis) {
  try {
    return Boolean(win.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
  } catch {
    return false;
  }
}

function isKeyboardInput(el) {
  return el?.ownerDocument?.documentElement?.dataset?.overlayInput === "keyboard";
}

function canAnimateElement(el, { animate = true, allowKeyboard = false } = {}) {
  if (!animate || !el?.isConnected) return false;
  const view = el.ownerDocument?.defaultView ?? globalThis;
  if (prefersReducedMotion(view)) return false;
  if (!allowKeyboard && isKeyboardInput(el)) return false;
  return typeof el.animate === "function";
}

function runWAAPI(el, keyframes, options) {
  const prev = activeAnimations.get(el);
  if (prev) {
    try {
      prev.cancel();
    } catch {
      // Ignore already finished animations.
    }
  }
  const anim = el.animate(keyframes, options);
  activeAnimations.set(el, anim);
  anim.finished?.then(() => {
    if (activeAnimations.get(el) === anim) activeAnimations.delete(el);
  }).catch(() => {
    if (activeAnimations.get(el) === anim) activeAnimations.delete(el);
  });
  return anim;
}

/**
 * Subtle upward fade-settle for Place Detail body content on tap-to-open,
 * choreographed alongside the cover photo flight and drawer slide.
 */
export function animateDetailSheetEntrance(element, { animate = true } = {}) {
  if (!canAnimateElement(element, { animate })) return null;
  return runWAAPI(
    element,
    [
      { transform: "translate3d(0, 10px, 0)", opacity: 0.72 },
      { transform: "translate3d(0, 0, 0)", opacity: 1 }
    ],
    { duration: 220, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }
  );
}

/**
 * Elastic heart-like pop: quick squash -> buoyant overshoot -> soft settle.
 */
export function animateHeartPop(element, { animate = true } = {}) {
  if (!canAnimateElement(element, { animate })) return null;
  const view = element.ownerDocument?.defaultView ?? globalThis;
  if (supportsLinearEasing(view)) {
    const spring = springLinearEasing({ stiffness: 420, damping: 18 });
    return runWAAPI(
      element,
      [
        { transform: "scale(0.84)" },
        { transform: "scale(1)" }
      ],
      { duration: spring.duration, easing: spring.easing }
    );
  }
  return runWAAPI(
    element,
    [
      { transform: "scale(1)" },
      { transform: "scale(0.82, 1.14)", offset: 0.18 },
      { transform: "scale(1.30, 1.24)", offset: 0.48 },
      { transform: "scale(0.94, 1.05)", offset: 0.74 },
      { transform: "scale(1.04, 0.98)", offset: 0.88 },
      { transform: "scale(1)" }
    ],
    { duration: 360, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
  );
}

/**
 * Elastic bookmark ribbon snap: gentle dip -> upward spring lock -> settle.
 */
export function animateBookmarkPop(element, { animate = true } = {}) {
  if (!canAnimateElement(element, { animate })) return null;
  const view = element.ownerDocument?.defaultView ?? globalThis;
  if (supportsLinearEasing(view)) {
    const spring = springLinearEasing({ stiffness: 440, damping: 20 });
    return runWAAPI(
      element,
      [
        { transform: "translate3d(0, 2px, 0) scale(0.86)" },
        { transform: "translate3d(0, 0, 0) scale(1)" }
      ],
      { duration: spring.duration, easing: spring.easing }
    );
  }
  return runWAAPI(
    element,
    [
      { transform: "translateY(0) scale(1)" },
      { transform: "translateY(2.5px) scale(0.92, 0.86)", offset: 0.18 },
      { transform: "translateY(-3px) scale(1.16, 1.24)", offset: 0.5 },
      { transform: "translateY(1px) scale(0.96, 1.03)", offset: 0.78 },
      { transform: "translateY(0) scale(1)" }
    ],
    { duration: 350, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
  );
}

/**
 * Directional rolling count micro-interaction (e.g. dock Saved 14 -> 15 rolls up,
 * 15 -> 14 rolls down). Uses transform + opacity only on the GPU compositor.
 */
export function animateCountBump(element, { animate = true, direction = 1 } = {}) {
  if (!canAnimateElement(element, { animate })) return null;
  const offsetY = direction < 0 ? -7 : 7;
  const view = element.ownerDocument?.defaultView ?? globalThis;
  if (supportsLinearEasing(view)) {
    const spring = springLinearEasing({ stiffness: 420, damping: 28 });
    return runWAAPI(
      element,
      [
        { transform: `translate3d(0, ${offsetY}px, 0) scale(0.92)`, opacity: 0.25 },
        { transform: "translate3d(0, 0, 0) scale(1)", opacity: 1 }
      ],
      { duration: spring.duration, easing: spring.easing }
    );
  }
  return runWAAPI(
    element,
    [
      { transform: `translate3d(0, ${offsetY}px, 0) scale(0.92)`, opacity: 0.25 },
      { transform: "translate3d(0, 0, 0) scale(1)", opacity: 1 }
    ],
    { duration: 200, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }
  );
}

/**
 * Restrained elastic confirmation pop for chips/verdicts/cards.
 */
export function animateChipPop(element, { animate = true } = {}) {
  if (!canAnimateElement(element, { animate })) return null;
  const view = element.ownerDocument?.defaultView ?? globalThis;
  if (supportsLinearEasing(view)) {
    const spring = springLinearEasing({ stiffness: 440, damping: 26 });
    return runWAAPI(
      element,
      [{ transform: "scale(0.94)" }, { transform: "scale(1)" }],
      { duration: spring.duration, easing: spring.easing }
    );
  }
  return runWAAPI(
    element,
    [
      { transform: "scale(0.93)" },
      { transform: "scale(1.06)", offset: 0.45 },
      { transform: "scale(0.985)", offset: 0.76 },
      { transform: "scale(1)" }
    ],
    { duration: 280, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
  );
}

/**
 * Subtle directional compositor entrance for switching peer feed views
 * (Dine in <-> Order in, Feed <-> Saved) without blocking rapid re-taps.
 */
export function animateFeedTransition(element, direction = 1, { animate = true } = {}) {
  if (!canAnimateElement(element, { animate })) return null;
  const sign = direction < 0 ? -1 : 1;
  return runWAAPI(
    element,
    [
      { transform: `translate3d(${sign * 12}px, 0, 0)`, opacity: 0.84 },
      { transform: "translate3d(0, 0, 0)", opacity: 1 }
    ],
    { duration: 170, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }
  );
}

/**
 * Subtle tactile pulse on star rating fill & numeric readout when crossing a half-star step.
 */
export function animateStarTick(fillEl, readoutEl, value, { animate = true } = {}) {
  const isMax = Number(value) >= 5;
  if (canAnimateElement(fillEl, { animate })) {
    runWAAPI(
      fillEl,
      isMax
        ? [
          { transform: "scale(1)" },
          { transform: "scale(1.09, 1.16)", offset: 0.38 },
          { transform: "scale(0.97, 0.98)", offset: 0.72 },
          { transform: "scale(1)" }
        ]
        : [
          { transform: "scale(1)" },
          { transform: "scale(1.04, 1.10)", offset: 0.38 },
          { transform: "scale(0.985, 0.99)", offset: 0.74 },
          { transform: "scale(1)" }
        ],
      { duration: isMax ? 300 : 210, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
    );
  }
  if (canAnimateElement(readoutEl, { animate })) {
    runWAAPI(
      readoutEl,
      [
        { transform: "scale(1)" },
        { transform: isMax ? "scale(1.12)" : "scale(1.06)", offset: 0.4 },
        { transform: "scale(1)" }
      ],
      { duration: 200, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
    );
  }
}

/**
 * Immediately cancel any running pill-morph animation and clear inline layout overrides.
 */
export function cancelMorphPill(pillEl) {
  if (!pillEl) return;
  const view = pillEl.ownerDocument?.defaultView ?? globalThis;
  const existing = fabMorphState.get(pillEl);
  if (existing?.rafId) {
    view.cancelAnimationFrame?.(existing.rafId);
  }
  if (existing?.anim) {
    try { existing.anim.cancel(); } catch { /* ignore */ }
  }
  fabMorphState.delete(pillEl);
  pillEl.style.removeProperty("width");
  pillEl.style.removeProperty("transform");
  pillEl.classList.remove("is-morphing");
}

/**
 * Dynamic-Island-style FLIP width + spring morph for contextual floating pills
 * like #detailFab (Add dish <-> Write review <-> Add photos).
 * Uses compositor-accelerated WAAPI `linear()` springs where supported, falling
 * back to an interruptible rAF spring loop on older engines.
 */
export function animateMorphPill(pillEl, iconEl, prevWidth, { animate = true, iconOnly = false } = {}) {
  if (!pillEl?.isConnected) return;
  const view = pillEl.ownerDocument?.defaultView ?? globalThis;
  const previous = fabMorphState.get(pillEl);
  let previousWidth = previous?.width || 0;
  if (previous?.anim && previous.target && previous.startWidth) {
    const elapsed = Math.max(0, (view.performance?.now?.() ?? Date.now()) - previous.startTime);
    const progress = Math.min(1, elapsed / Math.max(1, previous.duration));
    previousWidth = previous.startWidth + (previous.target - previous.startWidth) * progress;
  }
  cancelMorphPill(pillEl);

  if (!animate || prefersReducedMotion(view) || isKeyboardInput(pillEl)) {
    return;
  }

  if (canAnimateElement(iconEl, { animate })) {
    runWAAPI(
      iconEl,
      [
        { transform: "scale(0.62) rotate(-14deg)", opacity: 0.4 },
        { transform: "scale(1.14) rotate(3deg)", opacity: 1, offset: 0.56 },
        { transform: "scale(0.96) rotate(-1deg)", opacity: 1, offset: 0.82 },
        { transform: "scale(1) rotate(0deg)", opacity: 1 }
      ],
      { duration: 300, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
    );
  }

  if (iconOnly) return;

  const nextWidth = pillEl.offsetWidth || pillEl.getBoundingClientRect().width;
  if (!nextWidth) return;
  const startWidth = previousWidth || Number(prevWidth) || nextWidth;

  if (Math.abs(nextWidth - startWidth) < 2) {
    if (canAnimateElement(pillEl, { animate })) {
      animateChipPop(pillEl, { animate });
    }
    return;
  }

  if (supportsLinearEasing(view) && typeof pillEl.animate === "function") {
    const startScaleX = Math.max(0.45, Math.min(1.6, startWidth / nextWidth));
    const stretchRatio = (startWidth - nextWidth) / Math.max(44, nextWidth);
    const startScaleY = Math.max(0.94, Math.min(1.05, 1 - stretchRatio * 0.16));
    const spring = springLinearEasing({ stiffness: 420, damping: 28 });
    pillEl.classList.add("is-morphing");
    const anim = pillEl.animate(
      [
        { transform: `scale(${startScaleX.toFixed(4)}, ${startScaleY.toFixed(4)})` },
        { transform: "scale(1, 1)" }
      ],
      { duration: spring.duration, easing: spring.easing }
    );
    const state = {
      anim,
      startWidth,
      target: nextWidth,
      startTime: view.performance?.now?.() ?? Date.now(),
      duration: spring.duration
    };
    fabMorphState.set(pillEl, state);
    const finish = () => {
      if (fabMorphState.get(pillEl) === state) {
        fabMorphState.delete(pillEl);
        pillEl.classList.remove("is-morphing");
      }
    };
    anim.finished?.then(finish, finish);
    return;
  }

  if (typeof view.requestAnimationFrame !== "function") {
    if (canAnimateElement(pillEl, { animate })) {
      animateChipPop(pillEl, { animate });
    }
    return;
  }

  const state = {
    width: startWidth,
    vel: previous?.vel ?? 0,
    target: nextWidth,
    lastTime: view.performance?.now?.() ?? Date.now(),
    rafId: 0
  };
  fabMorphState.set(pillEl, state);
  pillEl.classList.add("is-morphing");

  const cleanup = () => {
    pillEl.style.removeProperty("width");
    pillEl.style.removeProperty("transform");
    pillEl.classList.remove("is-morphing");
    if (fabMorphState.get(pillEl) === state) fabMorphState.delete(pillEl);
  };

  const step = (now) => {
    state.rafId = 0;
    if (!pillEl.isConnected || pillEl.hidden) {
      cleanup();
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - state.lastTime) / 1000));
    state.lastTime = now;

    const next = elasticSpringStep(state.width, state.target, state.vel, dt, 29, 0.66);
    state.width = Math.max(44, next.position);
    state.vel = next.velocity;

    const stretchRatio = (state.width - state.target) / Math.max(44, state.target);
    const scaleY = Math.max(0.92, Math.min(1.06, 1 - stretchRatio * 0.32));

    if (Math.abs(state.width - state.target) <= 0.3 && Math.abs(state.vel) <= 4) {
      cleanup();
      return;
    }

    pillEl.style.transform = `scale(${(state.width / nextWidth).toFixed(4)}, ${scaleY.toFixed(4)})`;
    state.rafId = view.requestAnimationFrame(step);
  };

  pillEl.style.transform = `scaleX(${startWidth / nextWidth})`;
  state.rafId = view.requestAnimationFrame(step);
}

/**
 * Progressive horizontal content-swipe offset, opacity, and indicator scrub progress:
 * - adjacent menu available: smooth exponential curve up to 72px + subtle opacity fade
 * - dead-end boundary: plush bounded rubber-band up to 18px at full opacity
 */
export function mapSwipeContentOffset(rawX, { hasAdjacent = true } = {}) {
  const abs = Math.abs(Number(rawX) || 0);
  if (abs === 0) return { offset: 0, opacity: 1, progress: 0 };
  const sign = Math.sign(rawX);
  if (!hasAdjacent) {
    const offset = sign * SWIPE_DEAD_END_MAX_PX * (abs / (abs + 42));
    return { offset, opacity: 1, progress: sign * Math.min(0.18, abs / 260) };
  }
  const mag = SWIPE_CONTENT_MAX_PX * (1 - Math.exp(-abs / 150));
  const ratio = mag / SWIPE_CONTENT_MAX_PX;
  return {
    offset: sign * mag,
    opacity: Number((1 - ratio * 0.16).toFixed(3)),
    progress: sign * Math.min(0.62, abs / 170)
  };
}

/**
 * Pure vertical drag offset mapping for toast swipe-to-dismiss:
 * downward tracks 1:1, upward applies bounded rubber-band resistance.
 */
export function mapToastDragY(rawDy) {
  if (rawDy >= 0) return rawDy;
  const up = -rawDy;
  return -(TOAST_UP_PULL_MAX_PX * (up / (up + TOAST_UP_PULL_MAX_PX * 2.5)));
}

/**
 * Enables smooth swipe-down dismissal with upward rubber-band resistance on .toast,
 * keeping Undo button clicks and keyboard focus untouched.
 */
export function bindToastSwipe(toastEl, { onDismiss } = {}) {
  if (!toastEl) return () => {};
  const view = toastEl.ownerDocument?.defaultView ?? globalThis;
  let gesture = null;
  let dragging = false;

  function resetDragStyles() {
    toastEl.classList.remove("is-toast-dragging");
    toastEl.style.removeProperty("transform");
    toastEl.style.removeProperty("opacity");
  }

  function onPointerDown(event) {
    if (event.button !== 0 || event.isPrimary === false) return;
    if (!toastEl.classList.contains("is-open") || toastEl.hidden) return;
    if (event.target?.closest?.("button, a")) return;
    gesture = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastY: event.clientY,
      samples: [{ y: event.clientY, time: view.performance?.now?.() ?? Date.now() }]
    };
  }

  function onPointerMove(event) {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    if (event.pointerType === "mouse" && event.buttons === 0) {
      finishGesture(event, true);
      return;
    }
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    const now = view.performance?.now?.() ?? Date.now();
    gesture.samples.push({ y: event.clientY, time: now });
    if (gesture.samples.length > 8) gesture.samples.shift();

    if (!dragging) {
      if (Math.hypot(dx, dy) < TOAST_SWIPE_LOCK_PX) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        gesture = null;
        return;
      }
      dragging = true;
      toastEl.classList.add("is-toast-dragging");
      try {
        toastEl.setPointerCapture?.(event.pointerId);
      } catch {
        // Continue cleanly without capture.
      }
    }

    const mappedY = prefersReducedMotion(view) ? Math.max(0, dy) : mapToastDragY(dy);
    const fade = mappedY > 0 ? Math.max(0.25, 1 - mappedY / 88) : 1;
    toastEl.style.transform = `translate3d(-50%, ${mappedY.toFixed(1)}px, 0) scale(1)`;
    toastEl.style.opacity = fade.toFixed(3);
  }

  function finishGesture(event, cancelled = false) {
    if (!gesture || (event?.pointerId !== undefined && event.pointerId !== gesture.pointerId)) return;
    const current = gesture;
    const wasDragging = dragging;
    gesture = null;
    dragging = false;
    try {
      if (toastEl.hasPointerCapture?.(current.pointerId)) {
        toastEl.releasePointerCapture(current.pointerId);
      }
    } catch {
      // Ignore capture errors.
    }
    if (!wasDragging) return;

    const dy = (event?.clientY ?? current.startY) - current.startY;
    const samples = current.samples;
    const first = samples[0];
    const last = samples[samples.length - 1];
    const elapsedMs = samples.length >= 2 ? (last.time - first.time) : 0;
    const velocityY = elapsedMs >= 8 ? ((last.y - first.y) / (elapsedMs / 1000)) : 0;
    const shouldDismiss = !cancelled && (
      dy >= TOAST_DISMISS_OFFSET_PX || (dy >= 12 && velocityY >= TOAST_DISMISS_VELOCITY_PX_S)
    );

    if (shouldDismiss) {
      toastEl.classList.remove("is-toast-dragging");
      onDismiss?.();
      requestAnimationFrame(() => {
        if (!toastEl.classList.contains("is-open")) resetDragStyles();
      });
    } else {
      resetDragStyles();
    }
  }

  const onPointerUp = (e) => finishGesture(e, false);
  const onPointerCancel = (e) => finishGesture(e, true);
  const onLostCapture = (e) => { if (dragging) finishGesture(e, true); };

  toastEl.addEventListener("pointerdown", onPointerDown);
  toastEl.addEventListener("pointermove", onPointerMove);
  toastEl.addEventListener("pointerup", onPointerUp);
  toastEl.addEventListener("pointercancel", onPointerCancel);
  toastEl.addEventListener("lostpointercapture", onLostCapture);

  return () => {
    resetDragStyles();
    toastEl.removeEventListener("pointerdown", onPointerDown);
    toastEl.removeEventListener("pointermove", onPointerMove);
    toastEl.removeEventListener("pointerup", onPointerUp);
    toastEl.removeEventListener("pointercancel", onPointerCancel);
    toastEl.removeEventListener("lostpointercapture", onLostCapture);
  };
}
