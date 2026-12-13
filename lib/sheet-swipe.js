const DISMISS_SETTLE_MS = 220;
const DISMISS_SETTLE_MIN_MS = 145;
const DISMISS_SETTLE_MAX_MS = 240;
const DISMISS_OMEGA = (2 * Math.PI) / 0.28;
const AXIS_LOCK_PX = 8;

export function sheetSettleDuration(start, target, velocity = 0) {
  const remaining = Math.abs((Number(target) || 0) - (Number(start) || 0));
  if (remaining <= 1) return DISMISS_SETTLE_MIN_MS;
  const speed = Math.abs(Number(velocity) || 0);
  // Fast flicks or nearly-finished drags settle briskly; calm full travels stay near 220ms.
  const travelMs = (remaining / Math.max(1500, speed * 1.15 + 1100)) * 1000;
  return Math.round(Math.max(DISMISS_SETTLE_MIN_MS, Math.min(DISMISS_SETTLE_MAX_MS, travelMs + 90)));
}

function prefersReducedMotion(win = globalThis) {
  try {
    return Boolean(win.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
  } catch {
    return false;
  }
}

export function springStep(start, target, velocity, seconds, omega = DISMISS_OMEGA) {
  const displacement = start - target;
  const slope = velocity + omega * displacement;
  const decay = Math.exp(-omega * seconds);
  return {
    position: target + (displacement + slope * seconds) * decay,
    velocity: (velocity - omega * slope * seconds) * decay
  };
}

export function sheetSwipeShouldDismiss(offset, velocity, height) {
  if (velocity < -250) return false;
  const threshold = Math.min(130, Math.max(72, (Number(height) || 360) * 0.25));
  return offset >= threshold || (offset >= 32 && velocity >= 650);
}

// Scrollable bodies opt in to downward drags that start at the top.
export function bindSheetSwipe(
  dialog,
  {
    handleSelector = ".sheet-handle, .sheet-header, .capture-choice-heading",
    surfaceSelector = ".sheet-card",
    scrollSelector = "",
    enabled = () => true,
    onDismissRelease,
    onDismiss = () => dialog?.close()
  } = {}
) {
  if (!dialog) return () => {};
  const view = dialog.ownerDocument?.defaultView ?? window;
  const surface = (surfaceSelector && dialog.querySelector(surfaceSelector)) || dialog;
  const scrollBody = scrollSelector ? dialog.querySelector(scrollSelector) : null;

  let gesture = null;
  let offset = 0;
  let surfaceHeight = 360;
  let settleMotion = null;
  let dismissing = false;
  let suppressDragClick = false;
  let suppressDragClickTimer = 0;
  let dragFrame = 0;
  let pendingDragOffset = null;
  let draggingStylesActive = false;
  let lastProgressKey = "";

  function cancelDragFrame() {
    if (dragFrame) {
      view.cancelAnimationFrame?.(dragFrame);
      dragFrame = 0;
    }
    pendingDragOffset = null;
  }

  function clearSuppressDragClick() {
    suppressDragClick = false;
    view.clearTimeout?.(suppressDragClickTimer);
    suppressDragClickTimer = 0;
  }

  function applyOffset(value) {
    offset = Math.max(0, value);
    if (offset > 0) {
      const progress = Math.min(1, offset / surfaceHeight);
      const progressKey = progress.toFixed(2);
      surface.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
      if (!draggingStylesActive) {
        draggingStylesActive = true;
        surface.classList.add("is-sheet-swiping");
        dialog.classList.add("is-sheet-dragging");
      }
      if (progressKey !== lastProgressKey) {
        lastProgressKey = progressKey;
        dialog.style.setProperty("--sheet-drag-progress", progressKey);
      }
    } else {
      surface.style.removeProperty("transform");
      if (draggingStylesActive) {
        draggingStylesActive = false;
        surface.classList.remove("is-sheet-swiping");
        dialog.classList.remove("is-sheet-dragging");
      }
      if (lastProgressKey) {
        lastProgressKey = "";
        dialog.style.removeProperty("--sheet-drag-progress");
      }
    }
  }

  function scheduleOffset(value) {
    offset = Math.max(0, value);
    if (typeof view.requestAnimationFrame !== "function") {
      applyOffset(offset);
      return;
    }
    pendingDragOffset = offset;
    if (dragFrame) return;
    dragFrame = view.requestAnimationFrame(() => {
      dragFrame = 0;
      if (pendingDragOffset === null) return;
      const next = pendingDragOffset;
      pendingDragOffset = null;
      applyOffset(next);
    });
  }

  function clearClosingClasses() {
    dialog.classList.remove("is-swipe-dismissing", "is-swipe-closing");
  }

  function interruptSettle() {
    if (!settleMotion) return 0;
    const motion = settleMotion;
    const elapsed = Number(motion.animation.currentTime ?? 0) / 1000;
    const point = springStep(motion.start, motion.target, motion.velocity, elapsed);
    settleMotion = null;
    dismissing = false;
    dialog.classList.remove("is-swipe-dismissing", "is-swipe-closing");
    const matrix = view.getComputedStyle?.(surface)?.transform;
    const liveOffset = view.DOMMatrixReadOnly && matrix && matrix !== "none"
      ? new view.DOMMatrixReadOnly(matrix).m42
      : point.position;
    motion.animation.cancel();
    applyOffset(liveOffset);
    return point.velocity;
  }

  function reset() {
    cancelDragFrame();
    interruptSettle();
    gesture = null;
    dismissing = false;
    clearSuppressDragClick();
    applyOffset(0);
    clearClosingClasses();
  }

  function finishDismiss(animation = null) {
    if (dismissing) return;
    dismissing = true;
    gesture = null;
    // Suppress the dialog's own CSS close transition so it does not snap back and replay a second exit.
    dialog.classList.add("is-swipe-closing");
    if (dialog.open) onDismiss();
    // Flush display:none synchronously while transition-duration:0s is active, then clean inline styles.
    void dialog.offsetHeight;
    animation?.cancel();
    applyOffset(0);
    clearClosingClasses();
    dismissing = false;
  }

  function settle(close, velocity = 0) {
    cancelDragFrame();
    interruptSettle();
    const start = offset;
    const target = close ? Math.max(start, surfaceHeight + 48) : 0;

    if (prefersReducedMotion(view) || typeof surface.animate !== "function" || (start === 0 && !close)) {
      if (close) finishDismiss();
      else reset();
      return;
    }

    draggingStylesActive = false;
    dialog.classList.remove("is-sheet-dragging");
    if (close) dialog.classList.add("is-swipe-dismissing");

    const duration = sheetSettleDuration(start, target, velocity);
    const frames = Array.from({ length: 17 }, (_, index) => {
      const progress = index / 16;
      const pos = index === 16 ? target : springStep(start, target, velocity, (progress * duration) / 1000).position;
      return { transform: `translate3d(0, ${Math.max(0, pos).toFixed(1)}px, 0)`, offset: progress };
    });

    const animation = surface.animate(frames, {
      duration,
      easing: "linear",
      fill: "forwards"
    });
    settleMotion = { animation, start, target, velocity };
    animation.finished
      .then(() => {
        if (settleMotion?.animation !== animation) return;
        settleMotion = null;
        if (close) {
          finishDismiss(animation);
        } else {
          animation.cancel();
          reset();
        }
      })
      .catch(() => {});
  }

  function releaseCapture(target, pointerId) {
    try {
      if (target?.hasPointerCapture?.(pointerId)) target.releasePointerCapture(pointerId);
    } catch {
      // Browser may already have released pointer capture.
    }
  }

  function acquireCapture(target, pointerId) {
    try {
      target?.setPointerCapture?.(pointerId);
    } catch {
      // Synthetic events may reject pointer capture.
    }
  }

  function onPointerDown(event) {
    if (!dialog.open || gesture || !enabled()) return;
    if (event.button !== 0 || event.isPrimary === false) return;
    clearSuppressDragClick();
    const handle = event.target?.closest?.(handleSelector);
    const fromScrollTop = !handle && scrollBody?.contains(event.target) && scrollBody.scrollTop <= 1;
    if (!handle && !fromScrollTop) return;
    const control = event.target.closest("button, a, input, select, textarea, label, [role='button']");
    if (control && !control.hasAttribute("data-sheet-swipe")) return;

    const carriedVelocity = interruptSettle();
    surfaceHeight = Math.max(surface.offsetHeight, 120);
    const now = performance.now();
    gesture = {
      pointerId: event.pointerId,
      handle: handle ?? scrollBody,
      fromScrollTop,
      startX: event.clientX,
      startY: event.clientY,
      baseY: offset,
      axis: offset > 0 ? "vertical" : null,
      velocity: carriedVelocity,
      samples: [{ position: offset, time: now }]
    };
    if (gesture.axis === "vertical") acquireCapture(gesture.handle, event.pointerId);
  }

  function onPointerMove(event) {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    if (event.pointerType === "mouse" && event.buttons === 0) {
      onPointerCancel(event);
      return;
    }
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    if (!gesture.axis) {
      if (Math.hypot(dx, dy) < AXIS_LOCK_PX) return;
      if (gesture.fromScrollTop && dy <= 0) {
        gesture = null;
        return;
      }
      gesture.axis = Math.abs(dy) >= Math.abs(dx) * 1.1 ? "vertical" : "horizontal";
      if (gesture.axis !== "vertical") {
        releaseCapture(gesture.handle, event.pointerId);
        gesture = null;
        if (offset > 0) settle(false, 0);
        return;
      }
      acquireCapture(gesture.handle, event.pointerId);
    }
    if (event.cancelable) event.preventDefault();
    scheduleOffset(gesture.baseY + dy);
    gesture.samples.push({ position: offset, time: performance.now() });
    if (gesture.samples.length > 10) gesture.samples.shift();
  }

  function onTouchMove(event) {
    if (!gesture?.fromScrollTop || !event.cancelable || event.touches.length !== 1) return;
    const touch = event.touches[0];
    const dx = touch.clientX - gesture.startX;
    const dy = touch.clientY - gesture.startY;
    // Win the downward drag before the browser commits to native scrolling.
    if (gesture.axis === "vertical" || (dy > 0 && Math.abs(dy) >= Math.abs(dx) * 1.1)) {
      event.preventDefault();
    }
  }

  function onClickCapture(event) {
    if (suppressDragClick && event.detail > 0) {
      clearSuppressDragClick();
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function computeVelocity(activeGesture, now) {
    activeGesture.samples.push({ position: offset, time: now });
    const recent = activeGesture.samples.filter((sample) => now - sample.time <= 80);
    const first = recent[0];
    const last = recent.at(-1);
    const origin = last && first && last.time > first.time ? first : activeGesture.samples.at(-2);
    if (origin && last && last.position !== origin.position) {
      return Math.max(-3000, Math.min(3000, ((last.position - origin.position) * 1000) / Math.max(1, last.time - origin.time)));
    }
    return origin && last && last.time > origin.time ? 0 : activeGesture.velocity;
  }

  function onPointerUp(event) {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    cancelDragFrame();
    const activeGesture = gesture;
    gesture = null;
    releaseCapture(activeGesture.handle, event.pointerId);
    if (activeGesture.axis !== "vertical" && offset === 0) return;

    suppressDragClick = true;
    view.clearTimeout?.(suppressDragClickTimer);
    suppressDragClickTimer = view.setTimeout?.(() => {
      suppressDragClick = false;
      suppressDragClickTimer = 0;
    }, 120) ?? 0;
    const dy = event.clientY - activeGesture.startY;
    applyOffset(activeGesture.baseY + dy);
    const velocity = computeVelocity(activeGesture, performance.now());
    const shouldClose = sheetSwipeShouldDismiss(offset, velocity, surfaceHeight);
    // A sheet with its own exit can continue from the released drag position.
    if (shouldClose && onDismissRelease && !prefersReducedMotion(view) && onDismissRelease(offset, surfaceHeight)) {
      applyOffset(0);
      return;
    }
    settle(shouldClose, velocity);
  }

  function onPointerCancel(event) {
    if (!gesture || (event?.pointerId !== undefined && event.pointerId !== gesture.pointerId)) return;
    cancelDragFrame();
    const { handle, pointerId } = gesture;
    gesture = null;
    releaseCapture(handle, pointerId);
    if (offset > 0) settle(false, 0);
  }

  function onLostPointerCapture(event) {
    // Touch can transfer implicit capture from a child to the drag handle.
    if (event.target === gesture?.handle) onPointerCancel(event);
  }

  function onClose() {
    if (!dialog.open && !dismissing) reset();
  }

  dialog.addEventListener("pointerdown", onPointerDown);
  dialog.addEventListener("pointermove", onPointerMove, { passive: false });
  if (scrollBody) dialog.addEventListener("touchmove", onTouchMove, { passive: false });
  dialog.addEventListener("click", onClickCapture, true);
  dialog.addEventListener("pointerup", onPointerUp);
  dialog.addEventListener("pointercancel", onPointerCancel);
  dialog.addEventListener("lostpointercapture", onLostPointerCapture);
  dialog.addEventListener("close", onClose);

  return () => {
    reset();
    dialog.removeEventListener("pointerdown", onPointerDown);
    dialog.removeEventListener("pointermove", onPointerMove);
    dialog.removeEventListener("touchmove", onTouchMove);
    dialog.removeEventListener("click", onClickCapture, true);
    dialog.removeEventListener("pointerup", onPointerUp);
    dialog.removeEventListener("pointercancel", onPointerCancel);
    dialog.removeEventListener("lostpointercapture", onLostPointerCapture);
    dialog.removeEventListener("close", onClose);
  };
}
