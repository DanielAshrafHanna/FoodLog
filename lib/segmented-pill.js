import { springStep } from "./sheet-swipe.js";

// Critically damped spring (~190–220ms visual settle, zero overshoot).
export const SEG_SPRING_OMEGA = (2 * Math.PI) / 0.19;
export const SEG_AXIS_LOCK_PX = 8;
export const SEG_HYSTERESIS_PX = 4;
export const SEG_STICKY_RESISTANCE = 0.42;
export const SEG_EDGE_PULL_MAX_PX = 5.5;
export const SEG_MAX_STRETCH_RATIO = 0.03;
const VELOCITY_WINDOW_MS = 100;
const FLICK_VELOCITY_PX_S = 320;
const FLICK_MIN_TRAVEL_PX = 12;
const SETTLE_POS_EPSILON = 0.35;
const SETTLE_VEL_EPSILON = 8.0;

function prefersReducedMotion(win = globalThis) {
  try {
    return Boolean(win.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
  } catch {
    return false;
  }
}

/**
 * Continuous sticky-resistance mapping inside a segmented track plus bounded
 * asymptotic rubber-band pull outside the first/last enabled segments.
 *
 * Inside each adjacent segment pair [a, b], t in [0, 1] is warped via:
 *   f(t) = t - (r / (2 * PI)) * sin(2 * PI * t)
 * Derivative f'(t) = 1 - r * cos(2 * PI * t):
 *   - at segment centers (t = 0, 1): moves slower than the finger (1 - r),
 *     creating seated magnetic resistance;
 *   - at mid-transit (t = 0.5): accelerates smoothly (1 + r) as it breaks free.
 */
export function mapStickyCenter(
  rawCenter,
  segments,
  { resistance = SEG_STICKY_RESISTANCE, edgePullMax = SEG_EDGE_PULL_MAX_PX } = {}
) {
  if (!Array.isArray(segments) || !segments.length) {
    return { center: rawCenter, edgePull: 0, pairIndex: 0, t: 0, stickyT: 0 };
  }
  const clampedR = Math.max(0, Math.min(0.75, Number(resistance) || 0));
  const maxPull = Math.max(0, Number(edgePullMax) || 0);
  const first = segments[0];
  const last = segments[segments.length - 1];

  if (segments.length === 1 || rawCenter <= first.center) {
    const overflow = Math.max(0, first.center - rawCenter);
    const damped = overflow > 0 && maxPull > 0
      ? maxPull * (overflow / (overflow + maxPull * 3.2))
      : 0;
    return {
      center: first.center - damped,
      edgePull: damped > 0 ? -damped : 0,
      pairIndex: 0,
      t: 0,
      stickyT: 0
    };
  }

  if (rawCenter >= last.center) {
    const overflow = rawCenter - last.center;
    const damped = overflow > 0 && maxPull > 0
      ? maxPull * (overflow / (overflow + maxPull * 3.2))
      : 0;
    return {
      center: last.center + damped,
      edgePull: damped,
      pairIndex: segments.length - 2,
      t: 1,
      stickyT: 1
    };
  }

  let pairIndex = 0;
  for (let i = 0; i < segments.length - 1; i += 1) {
    if (rawCenter >= segments[i].center && rawCenter <= segments[i + 1].center) {
      pairIndex = i;
      break;
    }
  }
  const a = segments[pairIndex];
  const b = segments[pairIndex + 1];
  const span = Math.max(1, b.center - a.center);
  const t = Math.max(0, Math.min(1, (rawCenter - a.center) / span));
  const stickyT = t - (clampedR / (2 * Math.PI)) * Math.sin(2 * Math.PI * t);
  const center = a.center + stickyT * span;
  return { center, edgePull: 0, pairIndex, t, stickyT };
}

/**
 * Computes pill [left, right] edges during an active drag with smooth
 * variable-width interpolation and subtle directional stretch (capped <= 3%).
 */
export function computeDragBounds(
  rawCenter,
  segments,
  {
    resistance = SEG_STICKY_RESISTANCE,
    edgePullMax = SEG_EDGE_PULL_MAX_PX,
    maxStretchRatio = SEG_MAX_STRETCH_RATIO
  } = {}
) {
  if (!Array.isArray(segments) || !segments.length) {
    return { left: 0, right: 0, width: 0, edgePull: 0 };
  }
  const mapped = mapStickyCenter(rawCenter, segments, { resistance, edgePullMax });
  const stretchCap = Math.max(0, Math.min(0.03, Number(maxStretchRatio) || 0));

  if (segments.length === 1) {
    const only = segments[0];
    const extra = Math.min(only.width * stretchCap, Math.abs(mapped.edgePull) * 0.45);
    const left = mapped.edgePull < 0 ? only.left + mapped.edgePull - extra * 0.5 : only.left + mapped.edgePull;
    const right = mapped.edgePull > 0 ? only.right + mapped.edgePull + extra * 0.5 : only.right + mapped.edgePull;
    return { left, right, width: Math.max(0, right - left), edgePull: mapped.edgePull };
  }

  const a = segments[mapped.pairIndex];
  const b = segments[mapped.pairIndex + 1];
  const baseWidth = a.width + (b.width - a.width) * mapped.stickyT;
  let left = mapped.center - baseWidth / 2;
  let right = mapped.center + baseWidth / 2;

  if (mapped.edgePull !== 0) {
    const edgeStretch = Math.min(baseWidth * stretchCap, Math.abs(mapped.edgePull) * 0.45);
    if (mapped.edgePull < 0) {
      left -= edgeStretch;
    } else {
      right += edgeStretch;
    }
  } else {
    // Subtle leading-edge pull stretch peaking mid-transition, strictly <= 3%.
    const pullFactor = Math.sin(Math.PI * mapped.t);
    const stretchPx = baseWidth * (stretchCap * 0.85) * pullFactor;
    if (mapped.t <= 0.5) {
      right += stretchPx;
    } else {
      left -= stretchPx;
    }
  }

  return {
    left,
    right,
    width: Math.max(0, right - left),
    edgePull: mapped.edgePull
  };
}

/**
 * Resolves the preview or committed segment index from the dragged pill center,
 * applying boundary hysteresis so a resting finger near a midpoint never flickers,
 * and optional flick-velocity promotion on release.
 */
export function resolveDragTargetIndex(
  rawCenter,
  segments,
  currentIndex,
  {
    hysteresisPx = SEG_HYSTERESIS_PX,
    velocityPxPerSec = 0,
    travelPx = 0,
    allowFlick = false
  } = {}
) {
  if (!Array.isArray(segments) || !segments.length) return -1;
  const safeCurrent = Math.max(0, Math.min(segments.length - 1, currentIndex));
  const margin = Math.max(0, Number(hysteresisPx) || 0);

  let next = safeCurrent;
  while (next < segments.length - 1) {
    const mid = (segments[next].center + segments[next + 1].center) / 2;
    if (rawCenter > mid + margin) next += 1;
    else break;
  }
  while (next > 0) {
    const mid = (segments[next - 1].center + segments[next].center) / 2;
    if (rawCenter < mid - margin) next -= 1;
    else break;
  }

  if (allowFlick && next === safeCurrent && Math.abs(travelPx) >= FLICK_MIN_TRAVEL_PX) {
    if (velocityPxPerSec >= FLICK_VELOCITY_PX_S && safeCurrent < segments.length - 1) {
      return safeCurrent + 1;
    }
    if (velocityPxPerSec <= -FLICK_VELOCITY_PX_S && safeCurrent > 0) {
      return safeCurrent - 1;
    }
  }
  return next;
}

function recentVelocity(samples, now) {
  if (samples.length < 2) return 0;
  const cutoff = now - VELOCITY_WINDOW_MS;
  let first = samples[0];
  for (let i = samples.length - 1; i >= 0; i -= 1) {
    first = samples[i];
    if (first.time <= cutoff) break;
  }
  const last = samples[samples.length - 1];
  const dt = (last.time - first.time) / 1000;
  if (dt <= 0.004) return 0;
  return Math.max(-2400, Math.min(2400, (last.x - first.x) / dt));
}

function defaultIsItemActive(item) {
  const radio = item.querySelector?.('input[type="radio"]');
  if (radio) return Boolean(radio.checked);
  if (item.getAttribute("aria-pressed") === "true") return true;
  if (item.getAttribute("aria-checked") === "true") return true;
  if (item.getAttribute("aria-current") === "page") return true;
  return item.classList.contains("active");
}

function defaultIsItemDisabled(item) {
  if (item.hidden) return true;
  if (item.disabled || item.getAttribute("aria-disabled") === "true") return true;
  const radio = item.querySelector?.('input[type="radio"]');
  if (radio?.disabled) return true;
  return false;
}

function sanitizeMirrorSubtree(node, view) {
  if (node.nodeType === 3) {
    return node.ownerDocument.createTextNode(node.nodeValue ?? "");
  }
  if (node.nodeType !== 1) return null;
  const tag = node.tagName.toLowerCase();
  if (tag === "input" || node.hidden) return null;
  if (view.getComputedStyle?.(node)?.display === "none") return null;

  if (tag === "svg") {
    const svgClone = node.cloneNode(true);
    svgClone.removeAttribute("id");
    svgClone.setAttribute("aria-hidden", "true");
    return svgClone;
  }

  const mirror = node.ownerDocument.createElement("span");
  if (node.className && typeof node.className === "string") {
    const safeClasses = node.className
      .split(/\s+/)
      .filter((cls) => cls === "mobile-dock-count" || cls === "visit-chip-count" || cls === "primary-nav-icon");
    if (safeClasses.length) mirror.className = safeClasses.join(" ");
  }
  for (const child of node.childNodes) {
    const clonedChild = sanitizeMirrorSubtree(child, view);
    if (clonedChild) mirror.appendChild(clonedChild);
  }
  return mirror;
}

/**
 * Enhances a segmented selector track with a GPU-composited sliding pill driven
 * by FoodLog's analytic critically damped springStep() and sticky-resistance
 * pointer dragging.
 */
export function bindSegmentedPill(
  track,
  {
    itemSelector = "button, label",
    variant = "strong",
    isActive = defaultIsItemActive,
    isDisabled = defaultIsItemDisabled,
    isDragEnabled = () => true,
    omega = SEG_SPRING_OMEGA,
    resistance = SEG_STICKY_RESISTANCE,
    edgePullMax = SEG_EDGE_PULL_MAX_PX,
    hysteresisPx = SEG_HYSTERESIS_PX
  } = {}
) {
  if (!track) {
    return { sync() {}, destroy() {} };
  }
  const doc = track.ownerDocument;
  const view = doc.defaultView ?? globalThis;
  const useOverlay = variant === "strong";

  track.dataset.segmentedEnhanced = "true";
  track.dataset.segmentedVariant = variant;
  track.setAttribute("data-segmented-pill", "true");

  const thumb = doc.createElement("span");
  thumb.className = "seg-pill-thumb";
  thumb.setAttribute("aria-hidden", "true");
  track.insertBefore(thumb, track.firstChild);

  let overlay = null;
  if (useOverlay) {
    overlay = doc.createElement("span");
    overlay.className = "seg-pill-overlay";
    overlay.setAttribute("aria-hidden", "true");
    try {
      overlay.inert = true;
    } catch {
      overlay.setAttribute("inert", "");
    }
    track.appendChild(overlay);
  }

  let initialized = false;
  let activeElement = null;
  let leftPos = 0;
  let rightPos = 0;
  let leftVel = 0;
  let rightVel = 0;
  let targetLeft = 0;
  let targetRight = 0;
  let pillTop = 0;
  let pillHeight = 0;
  let trackInnerWidth = 0;
  let trackInnerHeight = 0;
  let pillRadius = 999;
  let rafId = 0;
  let lastFrameTime = 0;
  let animating = false;
  let dragging = false;
  let gesture = null;
  let previewItem = null;
  let suppressNextClick = false;
  let suppressTimer = 0;
  let committing = false;
  let lastInputWasKeyboard = false;
  let destroyed = false;

  function getItems() {
    return Array.from(track.children).filter(
      (child) => child !== thumb && child !== overlay && child.matches(itemSelector)
    );
  }

  function measure() {
    const trackRect = track.getBoundingClientRect();
    if (trackRect.width <= 0 || trackRect.height <= 0) {
      return { visible: false, segments: [], activeIndex: -1 };
    }
    const trackStyle = view.getComputedStyle?.(track);
    const borderLeft = parseFloat(trackStyle?.borderLeftWidth) || 0;
    const borderTop = parseFloat(trackStyle?.borderTopWidth) || 0;
    const borderRight = parseFloat(trackStyle?.borderRightWidth) || 0;
    const borderBottom = parseFloat(trackStyle?.borderBottomWidth) || 0;
    trackInnerWidth = Math.max(0, trackRect.width - borderLeft - borderRight);
    trackInnerHeight = Math.max(0, trackRect.height - borderTop - borderBottom);

    const items = getItems();
    const segments = [];
    let activeIndex = -1;
    let firstRadius = null;

    for (const item of items) {
      if (item.hidden) continue;
      const rect = item.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const left = rect.left - trackRect.left - borderLeft;
      const top = rect.top - trackRect.top - borderTop;
      const right = left + rect.width;
      const segment = {
        el: item,
        left,
        top,
        right,
        width: rect.width,
        height: rect.height,
        center: left + rect.width / 2,
        disabled: isDisabled(item)
      };
      if (isActive(item)) activeIndex = segments.length;
      if (firstRadius === null) {
        const itemStyle = view.getComputedStyle?.(item);
        const parsedRadius = parseFloat(itemStyle?.borderTopLeftRadius);
        if (Number.isFinite(parsedRadius)) firstRadius = parsedRadius;
      }
      segments.push(segment);
    }

    if (firstRadius !== null) pillRadius = firstRadius;
    return { visible: segments.length > 0 && activeIndex >= 0, segments, activeIndex };
  }

  function rebuildOverlay(segments) {
    if (!overlay) return;
    const fragment = doc.createDocumentFragment();
    for (const seg of segments) {
      const mirror = doc.createElement("span");
      mirror.className = "seg-pill-mirror";
      mirror.style.left = `${seg.left}px`;
      mirror.style.top = `${seg.top}px`;
      mirror.style.width = `${seg.width}px`;
      mirror.style.height = `${seg.height}px`;
      const style = view.getComputedStyle?.(seg.el);
      if (style) {
        mirror.style.fontFamily = style.fontFamily;
        mirror.style.fontSize = style.fontSize;
        mirror.style.letterSpacing = style.letterSpacing;
        mirror.style.gap = style.gap;
        mirror.style.paddingLeft = style.paddingLeft;
        mirror.style.paddingRight = style.paddingRight;
      }
      for (const child of seg.el.childNodes) {
        const cloned = sanitizeMirrorSubtree(child, view);
        if (cloned) mirror.appendChild(cloned);
      }
      fragment.appendChild(mirror);
    }
    overlay.replaceChildren(fragment);
  }

  function paint(left, right) {
    const width = Math.max(0, right - left);
    thumb.style.top = `${pillTop}px`;
    thumb.style.height = `${pillHeight}px`;
    thumb.style.width = `${width}px`;
    thumb.style.transform = `translate3d(${left}px, 0, 0)`;

    if (overlay && (animating || dragging)) {
      const leftInset = Math.max(0, left);
      const rightInset = Math.max(0, trackInnerWidth - right);
      const topInset = Math.max(0, pillTop);
      const bottomInset = Math.max(0, trackInnerHeight - (pillTop + pillHeight));
      const r = Math.min(pillRadius, pillHeight / 2, width / 2);
      overlay.style.clipPath = `inset(${topInset}px ${rightInset}px ${bottomInset}px ${leftInset}px round ${r}px)`;
    }
  }

  function setAnimatingState(active) {
    animating = active;
    track.classList.toggle("is-seg-animating", active || dragging);
    if (!active && !dragging && overlay) {
      overlay.style.removeProperty("clip-path");
    }
  }

  function setPreviewItem(item) {
    if (previewItem === item) return;
    if (previewItem) previewItem.classList.remove("is-seg-preview");
    previewItem = item;
    if (previewItem) previewItem.classList.add("is-seg-preview");
  }

  function stopAnimation() {
    if (rafId) {
      view.cancelAnimationFrame?.(rafId);
      rafId = 0;
    }
  }

  function tick(now) {
    rafId = 0;
    if (destroyed || dragging) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    const nextLeft = springStep(leftPos, targetLeft, leftVel, dt, omega);
    const nextRight = springStep(rightPos, targetRight, rightVel, dt, omega);
    leftPos = nextLeft.position;
    leftVel = nextLeft.velocity;
    rightPos = nextRight.position;
    rightVel = nextRight.velocity;

    const settled =
      Math.abs(leftPos - targetLeft) <= SETTLE_POS_EPSILON
      && Math.abs(rightPos - targetRight) <= SETTLE_POS_EPSILON
      && Math.abs(leftVel) <= SETTLE_VEL_EPSILON
      && Math.abs(rightVel) <= SETTLE_VEL_EPSILON;

    if (settled) {
      leftPos = targetLeft;
      rightPos = targetRight;
      leftVel = 0;
      rightVel = 0;
      paint(leftPos, rightPos);
      setAnimatingState(false);
      return;
    }

    paint(leftPos, rightPos);
    rafId = view.requestAnimationFrame(tick);
  }

  function startSpringTo(nextLeft, nextRight, { initialVelocity = null } = {}) {
    targetLeft = nextLeft;
    targetRight = nextRight;
    if (initialVelocity !== null) {
      leftVel = initialVelocity;
      rightVel = initialVelocity;
    }
    if (prefersReducedMotion(view) || typeof view.requestAnimationFrame !== "function") {
      stopAnimation();
      leftPos = targetLeft;
      rightPos = targetRight;
      leftVel = 0;
      rightVel = 0;
      setAnimatingState(false);
      paint(leftPos, rightPos);
      return;
    }
    setAnimatingState(true);
    paint(leftPos, rightPos);
    if (!rafId) {
      lastFrameTime = view.performance?.now?.() ?? Date.now();
      rafId = view.requestAnimationFrame(tick);
    }
  }

  function sync({ immediate = false } = {}) {
    if (destroyed || dragging) return;
    const measured = measure();
    if (!measured.visible) {
      stopAnimation();
      setAnimatingState(false);
      thumb.hidden = true;
      initialized = false;
      return;
    }
    thumb.hidden = false;
    const activeSeg = measured.segments[measured.activeIndex];
    const changed = initialized && activeElement && activeElement !== activeSeg.el;
    activeElement = activeSeg.el;
    pillTop = activeSeg.top;
    pillHeight = activeSeg.height;

    if (useOverlay) rebuildOverlay(measured.segments);

    const keyboardMode = lastInputWasKeyboard || doc.documentElement?.dataset?.overlayInput === "keyboard";
    if (!immediate && animating && !changed && !keyboardMode && !prefersReducedMotion(view)) {
      targetLeft = activeSeg.left;
      targetRight = activeSeg.right;
      return;
    }

    const shouldSnap = immediate || !initialized || !changed || keyboardMode || prefersReducedMotion(view);

    if (shouldSnap) {
      stopAnimation();
      leftPos = activeSeg.left;
      rightPos = activeSeg.right;
      targetLeft = activeSeg.left;
      targetRight = activeSeg.right;
      leftVel = 0;
      rightVel = 0;
      initialized = true;
      setAnimatingState(false);
      paint(leftPos, rightPos);
    } else {
      initialized = true;
      startSpringTo(activeSeg.left, activeSeg.right);
    }
  }

  function commitSelection(targetEl) {
    if (!targetEl || isDisabled(targetEl)) return;
    suppressNextClick = true;
    view.clearTimeout?.(suppressTimer);
    suppressTimer = view.setTimeout?.(() => {
      suppressNextClick = false;
    }, 80) ?? 0;

    const radio = targetEl.querySelector?.('input[type="radio"]');
    committing = true;
    try {
      if (radio) {
        if (!radio.disabled) radio.click();
      } else {
        targetEl.click();
      }
    } finally {
      committing = false;
    }
  }

  function clearDrag({ commit = false, velocity = 0 } = {}) {
    if (!gesture) return;
    const currentGesture = gesture;
    const wasDragging = dragging;
    gesture = null;
    dragging = false;
    track.classList.remove("is-seg-dragging");
    setPreviewItem(null);

    try {
      if (track.hasPointerCapture?.(currentGesture.pointerId)) {
        track.releasePointerCapture(currentGesture.pointerId);
      }
    } catch {
      // Ignore capture release errors on detached pointers.
    }

    if (!wasDragging) return;

    const targetSeg = commit
      ? currentGesture.enabledSegments[currentGesture.previewIndex]
      : currentGesture.enabledSegments[currentGesture.originIndex];
    const originSeg = currentGesture.enabledSegments[currentGesture.originIndex];

    if (commit && targetSeg && targetSeg.el !== originSeg?.el) {
      activeElement = targetSeg.el;
      if (prefersReducedMotion(view)) {
        leftPos = targetSeg.left;
        rightPos = targetSeg.right;
        targetLeft = targetSeg.left;
        targetRight = targetSeg.right;
        leftVel = 0;
        rightVel = 0;
        setAnimatingState(false);
        paint(leftPos, rightPos);
      } else {
        startSpringTo(targetSeg.left, targetSeg.right, { initialVelocity: velocity * 0.45 });
      }
      commitSelection(targetSeg.el);
      return;
    }

    // Released on same option or cancelled: suppress trailing click and spring home.
    suppressNextClick = true;
    view.clearTimeout?.(suppressTimer);
    suppressTimer = view.setTimeout?.(() => {
      suppressNextClick = false;
    }, 80) ?? 0;

    if (originSeg) {
      if (prefersReducedMotion(view)) {
        leftPos = originSeg.left;
        rightPos = originSeg.right;
        setAnimatingState(false);
        paint(leftPos, rightPos);
      } else {
        startSpringTo(originSeg.left, originSeg.right, { initialVelocity: velocity * 0.35 });
      }
    } else {
      setAnimatingState(false);
    }
  }

  function onPointerDown(event) {
    lastInputWasKeyboard = false;
    suppressNextClick = false;
    view.clearTimeout?.(suppressTimer);
    if (event.button !== 0 || event.isPrimary === false) return;
    if (!isDragEnabled()) return;

    const measured = measure();
    if (!measured.visible) return;
    const enabledSegments = measured.segments.filter((seg) => !seg.disabled);
    if (enabledSegments.length < 2) return;

    const activeSeg = measured.segments[measured.activeIndex];
    const originIndex = enabledSegments.findIndex((seg) => seg.el === activeSeg.el);
    if (originIndex < 0) return;

    // Sample live pill center in case a previous spring is mid-flight.
    const liveCenter = initialized ? (leftPos + rightPos) / 2 : activeSeg.center;
    const trackRect = track.getBoundingClientRect();
    const borderLeft = parseFloat(view.getComputedStyle?.(track)?.borderLeftWidth) || 0;
    const pointerLocalX = event.clientX - trackRect.left - borderLeft;

    // Preserve grab offset when grabbing inside the active pill; otherwise anchor gently.
    const grabbedOnPill = pointerLocalX >= leftPos - 6 && pointerLocalX <= rightPos + 6;
    const grabOffset = grabbedOnPill ? pointerLocalX - liveCenter : 0;

    gesture = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      trackLeft: trackRect.left + borderLeft,
      grabOffset,
      grabbedOnPill,
      originCenter: activeSeg.center,
      originIndex,
      previewIndex: originIndex,
      allSegments: measured.segments,
      enabledSegments,
      samples: [{ x: event.clientX, time: view.performance?.now?.() ?? Date.now() }]
    };
  }

  function onPointerMove(event) {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    const now = view.performance?.now?.() ?? Date.now();
    gesture.samples.push({ x: event.clientX, time: now });
    if (gesture.samples.length > 10) gesture.samples.shift();

    if (!dragging) {
      if (Math.hypot(dx, dy) < SEG_AXIS_LOCK_PX) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.1) {
        // Vertical scroll wins — release gesture cleanly.
        gesture = null;
        return;
      }
      dragging = true;
      stopAnimation();
      track.classList.add("is-seg-dragging");
      if (useOverlay) rebuildOverlay(gesture.allSegments);
      setAnimatingState(true);
      try {
        track.setPointerCapture?.(event.pointerId);
      } catch {
        // Continue cleanly without explicit capture.
      }
    }

    const pointerLocalX = event.clientX - gesture.trackLeft;
    const rawCenter = gesture.grabbedOnPill
      ? pointerLocalX - gesture.grabOffset
      : pointerLocalX;

    const nextPreview = resolveDragTargetIndex(
      rawCenter,
      gesture.enabledSegments,
      gesture.previewIndex,
      { hysteresisPx }
    );
    gesture.previewIndex = nextPreview;
    setPreviewItem(gesture.enabledSegments[nextPreview]?.el ?? null);

    if (prefersReducedMotion(view)) {
      const snapped = gesture.enabledSegments[nextPreview];
      if (snapped) {
        leftPos = snapped.left;
        rightPos = snapped.right;
        paint(leftPos, rightPos);
      }
      return;
    }

    const bounds = computeDragBounds(rawCenter, gesture.enabledSegments, {
      resistance,
      edgePullMax
    });
    leftPos = bounds.left;
    rightPos = bounds.right;
    leftVel = 0;
    rightVel = 0;
    paint(leftPos, rightPos);
  }

  function onPointerUp(event) {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    if (!dragging) {
      gesture = null;
      return;
    }
    const now = view.performance?.now?.() ?? Date.now();
    const vel = recentVelocity(gesture.samples, now);
    const travelPx = event.clientX - gesture.startX;
    const pointerLocalX = event.clientX - gesture.trackLeft;
    const rawCenter = gesture.grabbedOnPill
      ? pointerLocalX - gesture.grabOffset
      : pointerLocalX;
    gesture.previewIndex = resolveDragTargetIndex(
      rawCenter,
      gesture.enabledSegments,
      gesture.previewIndex,
      { hysteresisPx, velocityPxPerSec: vel, travelPx, allowFlick: true }
    );
    clearDrag({ commit: true, velocity: vel });
  }

  function onPointerCancel(event) {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    clearDrag({ commit: false, velocity: 0 });
  }

  function onClickCapture(event) {
    if (committing) return;
    if (suppressNextClick) {
      suppressNextClick = false;
      view.clearTimeout?.(suppressTimer);
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }

  function onKeyDown() {
    lastInputWasKeyboard = true;
    suppressNextClick = false;
    view.clearTimeout?.(suppressTimer);
  }

  function onChange() {
    sync();
  }

  track.addEventListener("pointerdown", onPointerDown);
  track.addEventListener("pointermove", onPointerMove);
  track.addEventListener("pointerup", onPointerUp);
  track.addEventListener("pointercancel", onPointerCancel);
  track.addEventListener("click", onClickCapture, true);
  track.addEventListener("keydown", onKeyDown, true);
  track.addEventListener("change", onChange);

  let mutationScheduled = false;
  const mutationObserver = typeof MutationObserver === "function"
    ? new MutationObserver((records) => {
      if (destroyed || dragging || mutationScheduled) return;
      const relevant = records.some((r) => !overlay?.contains(r.target) && r.target !== thumb && r.target !== overlay);
      if (!relevant) return;
      mutationScheduled = true;
      queueMicrotask(() => {
        mutationScheduled = false;
        sync();
      });
    })
    : null;

  mutationObserver?.observe(track, {
    attributes: true,
    attributeFilter: ["class", "aria-pressed", "aria-checked", "aria-current", "disabled", "hidden"],
    characterData: true,
    childList: true,
    subtree: true
  });

  const resizeObserver = typeof ResizeObserver === "function"
    ? new ResizeObserver(() => {
      if (!destroyed && !dragging) sync({ immediate: true });
    })
    : null;
  resizeObserver?.observe(track);
  doc.fonts?.ready?.then(() => {
    if (!destroyed && !dragging) sync({ immediate: true });
  });

  sync({ immediate: true });

  return {
    sync,
    destroy() {
      destroyed = true;
      stopAnimation();
      clearDrag({ commit: false });
      view.clearTimeout?.(suppressTimer);
      mutationObserver?.disconnect();
      resizeObserver?.disconnect();
      track.removeEventListener("pointerdown", onPointerDown);
      track.removeEventListener("pointermove", onPointerMove);
      track.removeEventListener("pointerup", onPointerUp);
      track.removeEventListener("pointercancel", onPointerCancel);
      track.removeEventListener("click", onClickCapture, true);
      track.removeEventListener("keydown", onKeyDown, true);
      track.removeEventListener("change", onChange);
      thumb.remove();
      overlay?.remove();
      delete track.dataset.segmentedEnhanced;
      delete track.dataset.segmentedVariant;
      track.removeAttribute("data-segmented-pill");
      track.classList.remove("is-seg-animating", "is-seg-dragging");
    }
  };
}

// Spring-driven settlement for existing 2px tab underlines (.detail-tab-indicator),
// preserving exact DOM node identity and existing swipe/scroll ownership.
const tabIndicatorState = new WeakMap();

export function animateTabIndicator(indicator, targetIndex, { immediate = false, omega = SEG_SPRING_OMEGA } = {}) {
  if (!indicator) return;
  const doc = indicator.ownerDocument;
  const view = doc?.defaultView ?? globalThis;
  const targetPct = targetIndex * 100;
  let state = tabIndicatorState.get(indicator);
  if (!state) {
    state = { pos: targetPct, vel: 0, target: targetPct, rafId: 0, lastTime: 0, initialized: false };
    tabIndicatorState.set(indicator, state);
  }
  indicator.dataset.springIndicator = "true";

  const keyboardMode = doc?.documentElement?.dataset?.overlayInput === "keyboard";
  if (immediate || !state.initialized || keyboardMode || prefersReducedMotion(view) || typeof view.requestAnimationFrame !== "function") {
    if (state.rafId) {
      view.cancelAnimationFrame?.(state.rafId);
      state.rafId = 0;
    }
    state.pos = targetPct;
    state.vel = 0;
    state.target = targetPct;
    state.initialized = true;
    indicator.style.transform = `translateX(${targetPct}%)`;
    return;
  }

  state.target = targetPct;
  state.initialized = true;
  if (state.rafId) return;

  state.lastTime = view.performance?.now?.() ?? Date.now();
  const step = (now) => {
    state.rafId = 0;
    const dt = Math.min(0.05, Math.max(0.001, (now - state.lastTime) / 1000));
    state.lastTime = now;
    const next = springStep(state.pos, state.target, state.vel, dt, omega);
    state.pos = next.position;
    state.vel = next.velocity;

    if (Math.abs(state.pos - state.target) <= 0.15 && Math.abs(state.vel) <= 1.5) {
      state.pos = state.target;
      state.vel = 0;
      indicator.style.transform = `translateX(${state.target}%)`;
      return;
    }
    indicator.style.transform = `translateX(${state.pos}%)`;
    state.rafId = view.requestAnimationFrame(step);
  };
  state.rafId = view.requestAnimationFrame(step);
}
