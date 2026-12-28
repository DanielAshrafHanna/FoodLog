// Critically damped springs for segmented selectors: the leading edge arrives
// first, the trailing edge follows, and neither overshoots (Design 4.0). Elastic
// motion is reserved for likes and bookmarks in lib/micro-motion.js.

export const SEG_LEAD_OMEGA = 32;
export const SEG_LEAD_ZETA = 1;
export const SEG_TRAIL_OMEGA = 26;
export const SEG_TRAIL_ZETA = 1;
export const SEG_UNDERLINE_OMEGA = 29;
export const SEG_UNDERLINE_ZETA = 1;

export const SEG_AXIS_LOCK_PX = 8;
export const SEG_HYSTERESIS_PX = 4;
export const SEG_STICKY_RESISTANCE = 0.56;
export const SEG_EDGE_PULL_MAX_PX = 9.5;
export const SEG_MAX_DRAG_STRETCH_RATIO = 0.16;
export const SEG_TRACK_NUDGE_MAX_PX = 2.5;

const VELOCITY_WINDOW_MS = 100;
const FLICK_VELOCITY_PX_S = 280;
const FLICK_MIN_TRAVEL_PX = 10;
const SETTLE_POS_EPSILON = 0.28;
const SETTLE_VEL_EPSILON = 4.5;

function prefersReducedMotion(win = globalThis) {
  try {
    return Boolean(win.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
  } catch {
    return false;
  }
}

/**
 * Exact closed-form harmonic oscillator step supporting underdamped (0 < zeta < 1,
 * elastic overshoot & rebound) and critically damped (zeta >= 1) springs.
 * Unconditionally stable at any frame rate (60Hz, 120Hz ProMotion, or frame drops).
 */
export function elasticSpringStep(start, target, velocity, seconds, omega = SEG_LEAD_OMEGA, zeta = SEG_LEAD_ZETA) {
  const z = Math.max(0.15, Math.min(1, Number(zeta) || 1));
  const w = Math.max(1, Number(omega) || SEG_LEAD_OMEGA);
  const dt = Math.max(0, Number(seconds) || 0);
  const x0 = start - target;

  if (z >= 0.999) {
    const slope = velocity + w * x0;
    const decay = Math.exp(-w * dt);
    return {
      position: target + (x0 + slope * dt) * decay,
      velocity: (velocity - w * slope * dt) * decay
    };
  }

  const omegaD = w * Math.sqrt(1 - z * z);
  const decay = Math.exp(-z * w * dt);
  const cos = Math.cos(omegaD * dt);
  const sin = Math.sin(omegaD * dt);
  const A = x0;
  const B = (velocity + z * w * x0) / omegaD;
  const position = target + decay * (A * cos + B * sin);
  const nextVelocity = decay * (
    (B * omegaD - A * z * w) * cos - (A * omegaD + B * z * w) * sin
  );
  return { position, velocity: nextVelocity };
}

/**
 * Computes area-conserving vertical squash-and-stretch factor (scaleY) from
 * live pill width vs natural interpolated width.
 * - Stretched wide mid-flight or during sticky pull -> thins gently (down to 0.88)
 * - Compressed on landing / rebound -> plumps softly (up to 1.07)
 */
export function computeSquashScaleY(liveWidth, naturalWidth) {
  const ref = Math.max(24, Number(naturalWidth) || 24);
  const stretchRatio = (liveWidth - ref) / ref;
  const raw = 1 - stretchRatio * 0.46;
  return Math.max(0.88, Math.min(1.07, raw));
}

/**
 * Continuous sticky-resistance mapping inside a segmented track plus bounded
 * asymptotic rubber-band pull outside the first/last enabled segments.
 *
 * Inside each adjacent pair [a, b], t in [0, 1] maps via:
 *   f(t) = t - (r / (2 * PI)) * sin(2 * PI * t)
 * With r = 0.56:
 *   - at segment centers (t = 0, 1): moves at 44% of finger speed (palpable sticky grip)
 *   - at break-free midpoint (t = 0.5): accelerates to 156% as tension releases
 */
export function mapStickyCenter(
  rawCenter,
  segments,
  { resistance = SEG_STICKY_RESISTANCE, edgePullMax = SEG_EDGE_PULL_MAX_PX } = {}
) {
  if (!Array.isArray(segments) || !segments.length) {
    return { center: rawCenter, edgePull: 0, pairIndex: 0, t: 0, stickyT: 0 };
  }
  const clampedR = Math.max(0, Math.min(0.8, Number(resistance) || 0));
  const maxPull = Math.max(0, Number(edgePullMax) || 0);
  const first = segments[0];
  const last = segments[segments.length - 1];

  if (segments.length === 1 || rawCenter <= first.center) {
    const overflow = Math.max(0, first.center - rawCenter);
    const damped = overflow > 0 && maxPull > 0
      ? maxPull * (overflow / (overflow + maxPull * 2.8))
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
      ? maxPull * (overflow / (overflow + maxPull * 2.8))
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
 * Computes pill [left, right] edges, naturalWidth, scaleY, and subtle track nudge
 * during an active drag. Produces unmistakable jelly stretch as the trailing edge
 * clings to its home segment before breaking free, plus plush outer-edge rubber-banding.
 */
export function computeDragBounds(
  rawCenter,
  segments,
  {
    resistance = SEG_STICKY_RESISTANCE,
    edgePullMax = SEG_EDGE_PULL_MAX_PX,
    maxStretchRatio = SEG_MAX_DRAG_STRETCH_RATIO
  } = {}
) {
  if (!Array.isArray(segments) || !segments.length) {
    return { left: 0, right: 0, width: 0, naturalWidth: 0, scaleY: 1, edgePull: 0, trackNudge: 0 };
  }
  const mapped = mapStickyCenter(rawCenter, segments, { resistance, edgePullMax });
  const stretchCap = Math.max(0, Math.min(0.22, Number(maxStretchRatio) || 0));

  if (segments.length === 1) {
    const only = segments[0];
    const extra = Math.min(only.width * stretchCap, Math.abs(mapped.edgePull) * 0.7);
    const left = mapped.edgePull < 0 ? only.left + mapped.edgePull - extra * 0.65 : only.left + mapped.edgePull;
    const right = mapped.edgePull > 0 ? only.right + mapped.edgePull + extra * 0.65 : only.right + mapped.edgePull;
    const width = Math.max(0, right - left);
    const trackNudge = edgePullMax > 0
      ? (mapped.edgePull / edgePullMax) * SEG_TRACK_NUDGE_MAX_PX
      : 0;
    return {
      left,
      right,
      width,
      naturalWidth: only.width,
      scaleY: computeSquashScaleY(width, only.width),
      edgePull: mapped.edgePull,
      trackNudge
    };
  }

  const a = segments[mapped.pairIndex];
  const b = segments[mapped.pairIndex + 1];
  const naturalWidth = a.width + (b.width - a.width) * mapped.stickyT;
  let left = mapped.center - naturalWidth / 2;
  let right = mapped.center + naturalWidth / 2;
  let trackNudge = 0;

  if (mapped.edgePull !== 0) {
    // Plush rubber-band stretch toward the pulled rim + subtle container lean.
    const edgeStretch = Math.min(naturalWidth * stretchCap, Math.abs(mapped.edgePull) * 0.85);
    if (mapped.edgePull < 0) {
      left -= edgeStretch * 0.72;
      right += edgeStretch * 0.12;
    } else {
      right += edgeStretch * 0.72;
      left -= edgeStretch * 0.12;
    }
    if (edgePullMax > 0) {
      trackNudge = (mapped.edgePull / edgePullMax) * SEG_TRACK_NUDGE_MAX_PX;
    }
  } else {
    // Sticky-tail stretch: while pulling away from a center, the leading edge
    // reaches ahead while the trailing edge clings behind until break-free.
    const pullFactor = Math.sin(Math.PI * mapped.t);
    const stretchPx = naturalWidth * stretchCap * pullFactor;
    if (mapped.t <= 0.5) {
      right += stretchPx * 0.78;
      left -= stretchPx * 0.22;
    } else {
      left -= stretchPx * 0.78;
      right += stretchPx * 0.22;
    }
  }

  const width = Math.max(0, right - left);
  return {
    left,
    right,
    width,
    naturalWidth,
    scaleY: computeSquashScaleY(width, naturalWidth),
    edgePull: mapped.edgePull,
    trackNudge
  };
}

/**
 * Resolves the preview or committed segment index from the dragged pill center,
 * applying boundary hysteresis so a resting finger near a midpoint never flickers,
 * and flick-velocity promotion on release.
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
  return Math.max(-2600, Math.min(2600, (last.x - first.x) / dt));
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
      .filter((cls) =>
        cls === "mobile-dock-count"
        || cls === "visit-chip-count"
        || cls === "primary-nav-icon"
        || cls === "playlist-chip-count"
        || cls === "dishes-filter-icon"
        || cls === "dishes-filter-star"
      );
    if (safeClasses.length) mirror.className = safeClasses.join(" ");
  }
  for (const child of node.childNodes) {
    const clonedChild = sanitizeMirrorSubtree(child, view);
    if (clonedChild) mirror.appendChild(clonedChild);
  }
  return mirror;
}

/**
 * Enhances a segmented selector track with a GPU-composited sliding pill driven by
 * critically damped leading/trailing edge springs and sticky-resistance dragging.
 */
export function bindSegmentedPill(
  track,
  {
    itemSelector = "button, label",
    variant = "strong",
    isActive = defaultIsItemActive,
    isDisabled = defaultIsItemDisabled,
    isDragEnabled = () => true,
    leadOmega = SEG_LEAD_OMEGA,
    leadZeta = SEG_LEAD_ZETA,
    trailOmega = SEG_TRAIL_OMEGA,
    trailZeta = SEG_TRAIL_ZETA,
    resistance = SEG_STICKY_RESISTANCE,
    edgePullMax = SEG_EDGE_PULL_MAX_PX,
    hysteresisPx = SEG_HYSTERESIS_PX
  } = {}
) {
  if (!track) {
    return { sync() {}, scrub() {}, destroy() {} };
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
  let startCenter = 0;
  let startWidth = 0;
  let targetWidth = 0;
  let moveDirection = 0; // +1 right, -1 left, 0 neutral
  let activeTrailOmega = trailOmega;
  let minFlightLeft = -4;
  let maxFlightRight = 0;
  let lastObservedTrackWidth = 0;
  let nudgePos = 0;
  let nudgeVel = 0;
  let pillTop = 0;
  let pillHeight = 0;
  let paintedTop = null;
  let paintedHeight = null;
  let paintedWidth = 0;
  let trackInnerWidth = 0;
  let trackInnerHeight = 0;
  let pillRadius = 999;
  let rafId = 0;
  let lastFrameTime = 0;
  let animating = false;
  let dragging = false;
  let scrubbing = false;
  let pressing = false;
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
    // Prefer layout clientWidth/offsetLeft so CSS :active scale() or dialog @starting-style
    // scale-in transforms never distort pill coordinates; fall back to rects for jsdom.
    trackInnerWidth = track.clientWidth > 0
      ? track.clientWidth
      : Math.max(0, trackRect.width - borderLeft - borderRight);
    trackInnerHeight = track.clientHeight > 0
      ? track.clientHeight
      : Math.max(0, trackRect.height - borderTop - borderBottom);

    const items = getItems();
    const segments = [];
    let activeIndex = -1;
    let firstRadius = null;

    for (const item of items) {
      if (item.hidden) continue;
      const useOffset = item.offsetParent === track && item.offsetWidth > 0 && item.offsetHeight > 0;
      const rect = useOffset ? null : item.getBoundingClientRect();
      const width = useOffset ? item.offsetWidth : (rect?.width ?? 0);
      const height = useOffset ? item.offsetHeight : (rect?.height ?? 0);
      if (width <= 0 || height <= 0) continue;
      const left = useOffset ? item.offsetLeft : (rect.left - trackRect.left - borderLeft);
      const top = useOffset ? item.offsetTop : (rect.top - trackRect.top - borderTop);
      const right = left + width;
      const segment = {
        el: item,
        left,
        top,
        right,
        width,
        height,
        center: left + width / 2,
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

  function applyTrackNudge(px) {
    nudgePos = px;
    if (Math.abs(px) > 0.05) {
      track.style.transform = `translate3d(${px.toFixed(2)}px, 0, 0)`;
    } else {
      track.style.removeProperty("transform");
    }
  }

  function paint(left, right, scaleY = 1) {
    const width = Math.max(0, right - left);
    if (paintedTop !== pillTop) {
      paintedTop = pillTop;
      thumb.style.top = `${pillTop}px`;
    }
    if (paintedHeight !== pillHeight) {
      paintedHeight = pillHeight;
      thumb.style.height = `${pillHeight}px`;
    }
    // Keep the thumb's layout box stable during a drag or spring. The
    // transform scales around its center, so compensate at the left edge.
    if (!paintedWidth || (!dragging && (!animating || (left === targetLeft && right === targetRight)))) {
      paintedWidth = width;
      thumb.style.width = `${width}px`;
    }
    const x = left + (width - paintedWidth) / 2;
    const sx = paintedWidth ? width / paintedWidth : 1;
    const sy = Math.abs(scaleY - 1) > 0.002 ? scaleY : 1;
    thumb.style.transform = `translate3d(${x}px, 0, 0)`
      + (sx === 1 ? "" : ` scaleX(${sx})`)
      + (sy === 1 ? "" : ` scaleY(${sy.toFixed(4)})`);

    if (overlay && (animating || dragging)) {
      const leftInset = left;
      const rightInset = trackInnerWidth - right;
      const halfDeltaY = (pillHeight * (1 - sy)) / 2;
      const topInset = Math.max(0, pillTop + halfDeltaY);
      const bottomInset = Math.max(0, trackInnerHeight - (pillTop + pillHeight - halfDeltaY));
      const r = Math.min(pillRadius, (pillHeight * sy) / 2, width / 2);
      overlay.style.clipPath = `inset(${topInset.toFixed(2)}px ${rightInset.toFixed(2)}px ${bottomInset.toFixed(2)}px ${leftInset.toFixed(2)}px round ${r.toFixed(2)}px)`;
    }
  }

  function setAnimatingState(active) {
    animating = active;
    track.classList.toggle("is-seg-animating", active || dragging);
    if (!active && !dragging && overlay) {
      overlay.style.removeProperty("clip-path");
    }
  }

  function setPressingState(active) {
    pressing = active;
    track.classList.toggle("is-seg-pressing", active);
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

    // Asymmetric leading / trailing edge springs create organic sticky stretch & snap.
    const leftOmega = moveDirection < 0 ? leadOmega : (moveDirection > 0 ? activeTrailOmega : leadOmega);
    const leftZeta = moveDirection < 0 ? leadZeta : (moveDirection > 0 ? trailZeta : leadZeta);
    const rightOmega = moveDirection > 0 ? leadOmega : (moveDirection < 0 ? activeTrailOmega : leadOmega);
    const rightZeta = moveDirection > 0 ? leadZeta : (moveDirection < 0 ? trailZeta : leadZeta);

    const nextLeft = elasticSpringStep(leftPos, targetLeft, leftVel, dt, leftOmega, leftZeta);
    const nextRight = elasticSpringStep(rightPos, targetRight, rightVel, dt, rightOmega, rightZeta);
    leftPos = nextLeft.position;
    leftVel = nextLeft.velocity;
    rightPos = nextRight.position;
    rightVel = nextRight.velocity;

    if (Math.abs(nudgePos) > 0.05 || Math.abs(nudgeVel) > 0.5) {
      const nextNudge = elasticSpringStep(nudgePos, 0, nudgeVel, dt, leadOmega, 1);
      nudgePos = nextNudge.position;
      nudgeVel = nextNudge.velocity;
      applyTrackNudge(nudgePos);
    } else if (nudgePos !== 0) {
      nudgePos = 0;
      nudgeVel = 0;
      applyTrackNudge(0);
    }

    // Softly cushion tap-flight overshoot against the outer track walls (<= 4px)
    // without snapping/teleporting when springing back from a deeper outer-edge drag.
    if (trackInnerWidth > 0) {
      if (leftPos < minFlightLeft) leftPos = minFlightLeft;
      if (rightPos > maxFlightRight) rightPos = maxFlightRight;
    }

    // Ensure edges never invert during extreme fast reversals.
    if (rightPos < leftPos + 12) {
      const mid = (leftPos + rightPos) / 2;
      leftPos = mid - 6;
      rightPos = mid + 6;
    }

    const liveWidth = rightPos - leftPos;
    const liveCenter = (leftPos + rightPos) / 2;
    const targetCenter = (targetLeft + targetRight) / 2;
    const totalSpan = targetCenter - startCenter;
    const progress = Math.abs(totalSpan) > 1
      ? Math.max(0, Math.min(1, (liveCenter - startCenter) / totalSpan))
      : 1;
    const naturalWidth = startWidth + (targetWidth - startWidth) * progress;
    const scaleY = computeSquashScaleY(liveWidth, naturalWidth);

    const settled =
      Math.abs(leftPos - targetLeft) <= SETTLE_POS_EPSILON
      && Math.abs(rightPos - targetRight) <= SETTLE_POS_EPSILON
      && Math.abs(leftVel) <= SETTLE_VEL_EPSILON
      && Math.abs(rightVel) <= SETTLE_VEL_EPSILON
      && Math.abs(nudgePos) <= 0.08;

    if (settled) {
      leftPos = targetLeft;
      rightPos = targetRight;
      leftVel = 0;
      rightVel = 0;
      moveDirection = 0;
      nudgePos = 0;
      nudgeVel = 0;
      applyTrackNudge(0);
      paint(leftPos, rightPos, 1);
      setAnimatingState(false);
      return;
    }

    paint(leftPos, rightPos, scaleY);
    rafId = view.requestAnimationFrame(tick);
  }

  function startSpringTo(nextLeft, nextRight, { initialVelocity = null } = {}) {
    const liveCenter = (leftPos + rightPos) / 2;
    const nextCenter = (nextLeft + nextRight) / 2;
    startCenter = liveCenter;
    startWidth = Math.max(12, rightPos - leftPos);
    targetLeft = nextLeft;
    targetRight = nextRight;
    targetWidth = Math.max(12, nextRight - nextLeft);
    moveDirection = nextCenter > liveCenter + 1 ? 1 : (nextCenter < liveCenter - 1 ? -1 : 0);
    minFlightLeft = Math.min(-4, leftPos);
    maxFlightRight = Math.max(trackInnerWidth + 4, rightPos);
    activeTrailOmega = trailOmega;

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
      moveDirection = 0;
      applyTrackNudge(0);
      setAnimatingState(false);
      paint(leftPos, rightPos, 1);
      return;
    }
    setAnimatingState(true);
    paint(leftPos, rightPos, computeSquashScaleY(rightPos - leftPos, startWidth));
    if (!rafId) {
      lastFrameTime = view.performance?.now?.() ?? Date.now();
      rafId = view.requestAnimationFrame(tick);
    }
  }

  function sync({ immediate = false } = {}) {
    if (destroyed || dragging || scrubbing) return;
    const measured = measure();
    if (!measured.visible) {
      stopAnimation();
      setAnimatingState(false);
      setPressingState(false);
      applyTrackNudge(0);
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
      targetWidth = activeSeg.width;
      return;
    }

    const shouldSnap = immediate || !initialized || !changed || keyboardMode || prefersReducedMotion(view);

    if (shouldSnap) {
      stopAnimation();
      leftPos = activeSeg.left;
      rightPos = activeSeg.right;
      targetLeft = activeSeg.left;
      targetRight = activeSeg.right;
      startWidth = activeSeg.width;
      targetWidth = activeSeg.width;
      leftVel = 0;
      rightVel = 0;
      moveDirection = 0;
      applyTrackNudge(0);
      initialized = true;
      setAnimatingState(false);
      paint(leftPos, rightPos, 1);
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
    setPressingState(false);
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
        applyTrackNudge(0);
        setAnimatingState(false);
        paint(leftPos, rightPos, 1);
      } else {
        startSpringTo(targetSeg.left, targetSeg.right, { initialVelocity: velocity * 0.5 });
      }
      commitSelection(targetSeg.el);
      return;
    }

    suppressNextClick = true;
    view.clearTimeout?.(suppressTimer);
    suppressTimer = view.setTimeout?.(() => {
      suppressNextClick = false;
    }, 80) ?? 0;

    if (originSeg) {
      if (prefersReducedMotion(view)) {
        leftPos = originSeg.left;
        rightPos = originSeg.right;
        applyTrackNudge(0);
        setAnimatingState(false);
        paint(leftPos, rightPos, 1);
      } else {
        startSpringTo(originSeg.left, originSeg.right, { initialVelocity: velocity * 0.4 });
      }
    } else {
      applyTrackNudge(0);
      setAnimatingState(false);
    }
  }

  function onPointerDown(event) {
    lastInputWasKeyboard = false;
    scrubbing = false;
    suppressNextClick = false;
    view.clearTimeout?.(suppressTimer);
    if (event.button !== 0 || event.isPrimary === false) return;
    if (!isDragEnabled()) return;
    if (
      (event.pointerType === "touch" || event.pointerType === "pen")
      && event.clientX <= 24
      && track.closest("#detailPanel")
    ) {
      return;
    }

    const measured = measure();
    if (!measured.visible) return;
    const enabledSegments = measured.segments.filter((seg) => !seg.disabled);
    if (enabledSegments.length < 2) return;

    const activeSeg = measured.segments[measured.activeIndex];
    const originIndex = enabledSegments.findIndex((seg) => seg.el === activeSeg.el);
    if (originIndex < 0) return;

    const liveCenter = initialized ? (leftPos + rightPos) / 2 : activeSeg.center;
    const trackRect = track.getBoundingClientRect();
    const borderLeft = parseFloat(view.getComputedStyle?.(track)?.borderLeftWidth) || 0;
    const unnudgedTrackLeft = trackRect.left + borderLeft - nudgePos;
    const pointerLocalX = event.clientX - unnudgedTrackLeft;

    const grabbedOnPill = pointerLocalX >= leftPos - 6 && pointerLocalX <= rightPos + 6;
    const grabOffset = grabbedOnPill ? pointerLocalX - liveCenter : 0;

    if (grabbedOnPill && !prefersReducedMotion(view)) {
      setPressingState(true);
    }

    gesture = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      trackLeft: unnudgedTrackLeft,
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
        setPressingState(false);
        gesture = null;
        return;
      }
      dragging = true;
      setPressingState(false);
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
        applyTrackNudge(0);
        paint(leftPos, rightPos, 1);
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
    applyTrackNudge(bounds.trackNudge);
    paint(leftPos, rightPos, bounds.scaleY);
  }

  function onPointerUp(event) {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    if (!dragging) {
      setPressingState(false);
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

  function onPointerLeave() {
    if (!dragging && gesture) {
      setPressingState(false);
      gesture = null;
    }
  }

  function onLostPointerCapture(event) {
    if (dragging && gesture && event.pointerId === gesture.pointerId) {
      clearDrag({ commit: false, velocity: 0 });
    }
  }

  function onWindowBlur() {
    if (dragging || gesture || pressing) {
      clearDrag({ commit: false, velocity: 0 });
    }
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
  track.addEventListener("pointerleave", onPointerLeave);
  track.addEventListener("lostpointercapture", onLostPointerCapture);
  track.addEventListener("click", onClickCapture, true);
  track.addEventListener("keydown", onKeyDown, true);
  track.addEventListener("change", onChange);
  view.addEventListener?.("blur", onWindowBlur);

  let mutationScheduled = false;
  const mutationObserver = typeof MutationObserver === "function"
    ? new MutationObserver((records) => {
      if (destroyed || dragging || mutationScheduled) return;
      const relevant = records.some((r) => {
        if (r.target === thumb || r.target === overlay || overlay?.contains(r.target)) return false;
        // Ignore our own animation/press class toggles on the track itself.
        if (r.target === track && r.type === "attributes" && r.attributeName === "class") return false;
        return true;
      });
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
      if (destroyed || dragging) return;
      const width = track.clientWidth > 0 ? track.clientWidth : track.getBoundingClientRect().width;
      const majorResize = lastObservedTrackWidth <= 0 || width <= 0 || Math.abs(width - lastObservedTrackWidth) >= 24;
      lastObservedTrackWidth = width;
      // Minor inline width tweaks (e.g. active font-weight or count digits) must not cancel a running jelly spring.
      sync({ immediate: majorResize || !animating });
    })
    : null;
  resizeObserver?.observe(track);
  lastObservedTrackWidth = track.clientWidth > 0 ? track.clientWidth : track.getBoundingClientRect().width;
  doc.fonts?.ready?.then(() => {
    if (!destroyed && !dragging) sync({ immediate: true });
  });

  sync({ immediate: true });

  function scrub(deltaProgress, { settle = false } = {}) {
    if (destroyed || dragging) return;
    if (deltaProgress === null || deltaProgress === undefined) {
      if (!scrubbing) return;
      scrubbing = false;
      if (settle) {
        const measured = measure();
        if (measured.visible && !prefersReducedMotion(view)) {
          const activeSeg = measured.segments[measured.activeIndex];
          activeElement = activeSeg.el;
          pillTop = activeSeg.top;
          pillHeight = activeSeg.height;
          startSpringTo(activeSeg.left, activeSeg.right);
        } else {
          sync({ immediate: true });
        }
      }
      return;
    }
    if (prefersReducedMotion(view)) return;
    const measured = measure();
    if (!measured.visible) return;
    const activeSeg = measured.segments[measured.activeIndex];
    const sign = Math.sign(deltaProgress);
    const neighbor = sign !== 0 ? measured.segments[measured.activeIndex + sign] : null;
    const span = neighbor ? Math.abs(neighbor.center - activeSeg.center) : activeSeg.width;
    const rawCenter = activeSeg.center + deltaProgress * span;

    stopAnimation();
    const entering = !scrubbing;
    scrubbing = true;
    initialized = true;
    activeElement = activeSeg.el;
    pillTop = activeSeg.top;
    pillHeight = activeSeg.height;
    thumb.hidden = false;
    if (useOverlay && entering) rebuildOverlay(measured.segments);
    setAnimatingState(true);

    const bounds = computeDragBounds(rawCenter, measured.segments, {
      resistance,
      edgePullMax
    });
    leftPos = bounds.left;
    rightPos = bounds.right;
    leftVel = 0;
    rightVel = 0;
    applyTrackNudge(bounds.trackNudge);
    paint(leftPos, rightPos, bounds.scaleY);
  }

  return {
    sync,
    scrub,
    destroy() {
      destroyed = true;
      scrubbing = false;
      stopAnimation();
      clearDrag({ commit: false });
      view.clearTimeout?.(suppressTimer);
      mutationObserver?.disconnect();
      resizeObserver?.disconnect();
      track.removeEventListener("pointerdown", onPointerDown);
      track.removeEventListener("pointermove", onPointerMove);
      track.removeEventListener("pointerup", onPointerUp);
      track.removeEventListener("pointercancel", onPointerCancel);
      track.removeEventListener("pointerleave", onPointerLeave);
      track.removeEventListener("lostpointercapture", onLostPointerCapture);
      track.removeEventListener("click", onClickCapture, true);
      track.removeEventListener("keydown", onKeyDown, true);
      track.removeEventListener("change", onChange);
      view.removeEventListener?.("blur", onWindowBlur);
      thumb.remove();
      overlay?.remove();
      applyTrackNudge(0);
      delete track.dataset.segmentedEnhanced;
      delete track.dataset.segmentedVariant;
      track.removeAttribute("data-segmented-pill");
      track.classList.remove("is-seg-animating", "is-seg-dragging", "is-seg-pressing");
    }
  };
}

// Underdamped spring settlement for Place Detail's 2px underline (.detail-tab-indicator),
// preserving exact DOM node identity and existing swipe/scroll ownership.
const tabIndicatorState = new WeakMap();

export function scrubTabIndicator(indicator, fractionalIndex) {
  if (!indicator) return;
  const doc = indicator.ownerDocument;
  const view = doc?.defaultView ?? globalThis;
  if (prefersReducedMotion(view)) return;
  const pos = Number(fractionalIndex) * 100;
  let state = tabIndicatorState.get(indicator);
  if (!state) {
    state = { pos, vel: 0, target: pos, rafId: 0, lastTime: 0, initialized: true };
    tabIndicatorState.set(indicator, state);
  }
  if (state.rafId) {
    view.cancelAnimationFrame?.(state.rafId);
    state.rafId = 0;
  }
  indicator.dataset.springIndicator = "true";
  state.pos = pos;
  state.vel = 0;
  state.target = pos;
  state.initialized = true;
  const pull = Math.min(0.62, Math.abs(fractionalIndex - Math.round(fractionalIndex)));
  const stretch = 1 + pull * 0.24;
  indicator.style.transform = `translateX(${pos.toFixed(2)}%) scaleX(${stretch.toFixed(3)})`;
}

export function animateTabIndicator(
  indicator,
  targetIndex,
  { immediate = false, omega = SEG_UNDERLINE_OMEGA, zeta = SEG_UNDERLINE_ZETA } = {}
) {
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
    const next = elasticSpringStep(state.pos, state.target, state.vel, dt, omega, zeta);
    state.pos = next.position;
    state.vel = next.velocity;

    if (Math.abs(state.pos - state.target) <= 0.15 && Math.abs(state.vel) <= 2.5) {
      state.pos = state.target;
      state.vel = 0;
      indicator.style.transform = `translateX(${state.target}%)`;
      return;
    }
    const speedStretch = 1 + Math.min(0.14, (Math.abs(state.vel) / 1400) * 0.14);
    indicator.style.transform = speedStretch > 1.005
      ? `translateX(${state.pos.toFixed(2)}%) scaleX(${speedStretch.toFixed(3)})`
      : `translateX(${state.pos.toFixed(2)}%)`;
    state.rafId = view.requestAnimationFrame(step);
  };
  state.rafId = view.requestAnimationFrame(step);
}
