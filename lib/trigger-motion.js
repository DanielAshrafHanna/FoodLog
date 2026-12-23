// Shared mobile FAB-origin spring sheet motion for bottom sheets launched
// from primary floating action buttons (#dockAddButton and #detailFab).

const fabSheetTriggers = new WeakMap();
const fabEntranceTimers = new WeakMap();

function clearFabEntranceTimer(dialog) {
  const timer = fabEntranceTimers.get(dialog);
  if (timer) {
    clearTimeout(timer);
    fabEntranceTimers.delete(dialog);
  }
}

export function computeFabSheetMetrics(triggerBounds, sheetWidth, sheetHeight, viewportWidth, viewportHeight) {
  if (!triggerBounds || !(triggerBounds.width > 0) || !(triggerBounds.height > 0)) return null;
  if (!(sheetWidth > 0) || !(sheetHeight > 0)) return null;
  const x = triggerBounds.right - viewportWidth;
  const y = triggerBounds.bottom - viewportHeight;
  const scaleX = triggerBounds.width / sheetWidth;
  const scaleY = triggerBounds.height / sheetHeight;
  return {
    x,
    y,
    scaleX,
    scaleY,
    transform: `translate(${x}px, ${y}px) scale(${scaleX}, ${scaleY})`,
    inset: `auto ${-x}px ${-y}px ${triggerBounds.left}px`
  };
}

export function clearFabSheetMotion(dialog) {
  if (!dialog) return;
  clearFabEntranceTimer(dialog);
  fabSheetTriggers.delete(dialog);
  delete dialog.dataset.addMotion;
  dialog.style.removeProperty("--add-button-transform");
  dialog.style.removeProperty("--add-button-inset");
  dialog.style.removeProperty("--add-sheet-release-offset");
}

function applyFabMetrics(dialog, triggerBounds, view = window) {
  const metrics = computeFabSheetMetrics(
    triggerBounds,
    dialog.offsetWidth,
    dialog.offsetHeight,
    view.innerWidth,
    view.innerHeight
  );
  if (!metrics) return false;
  dialog.style.setProperty("--add-button-transform", metrics.transform);
  dialog.style.setProperty("--add-button-inset", metrics.inset);
  return true;
}

export function startFabSheetOpen(dialog, triggerBounds, triggerEl = null, view = window) {
  if (!dialog || !triggerBounds) return false;
  clearFabEntranceTimer(dialog);
  if (!applyFabMetrics(dialog, triggerBounds, view)) return false;
  if (triggerEl instanceof Element) {
    fabSheetTriggers.set(dialog, {
      el: triggerEl,
      viewportWidth: view.innerWidth,
      viewportHeight: view.innerHeight,
      sheetWidth: dialog.offsetWidth,
      sheetHeight: dialog.offsetHeight
    });
  }
  dialog.dataset.addMotion = "from-button";
  const timer = (view.setTimeout ?? setTimeout)(() => finishFabSheetEntrance(dialog), 380);
  fabEntranceTimers.set(dialog, timer);
  return true;
}

export function finishFabSheetEntrance(dialog) {
  clearFabEntranceTimer(dialog);
  if (dialog?.dataset.addMotion === "from-button") {
    dialog.dataset.addMotion = "ready";
  }
}

export function bindFabSheetLifecycle(dialog) {
  if (!dialog) return () => {};
  const onPointerDown = () => finishFabSheetEntrance(dialog);
  const onAnimationDone = (event) => {
    if (
      event.target === dialog
      && (event.animationName === "restaurant-add-surface-in" || event.animationName === "restaurant-add-form-in")
    ) {
      finishFabSheetEntrance(dialog);
    }
  };
  const onClose = () => clearFabEntranceTimer(dialog);
  dialog.addEventListener("pointerdown", onPointerDown);
  dialog.addEventListener("animationend", onAnimationDone);
  dialog.addEventListener("animationcancel", onAnimationDone);
  dialog.addEventListener("close", onClose);
  return () => {
    clearFabEntranceTimer(dialog);
    dialog.removeEventListener("pointerdown", onPointerDown);
    dialog.removeEventListener("animationend", onAnimationDone);
    dialog.removeEventListener("animationcancel", onAnimationDone);
    dialog.removeEventListener("close", onClose);
  };
}

let cachedDisplayTransitionSupport;

export function canTransitionDisplay(doc = document) {
  if (cachedDisplayTransitionSupport !== undefined) return cachedDisplayTransitionSupport;
  const view = doc?.defaultView ?? globalThis;
  if (!view.CSS?.supports?.("transition-behavior", "allow-discrete") || !doc?.body) {
    return false;
  }
  const probe = doc.createElement("div");
  probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
  doc.body.appendChild(probe);
  view.getComputedStyle?.(probe)?.display;
  probe.style.display = "none";
  cachedDisplayTransitionSupport = view.getComputedStyle?.(probe)?.display === "block";
  probe.remove();
  return cachedDisplayTransitionSupport;
}

export function supportsDiscreteSheetReturn(doc = document) {
  return doc.documentElement.dataset.overlayLifecycle === "true"
    && typeof CSS !== "undefined"
    && CSS.supports("overlay", "auto")
    && CSS.supports("transition-behavior", "allow-discrete")
    && canTransitionDisplay(doc);
}

export function canReturnFabSheet(dialog, {
  returnToTrigger = false,
  phoneLayout = false,
  reducedMotion = false,
  view = window
} = {}) {
  if (!returnToTrigger || !dialog?.dataset.addMotion || !phoneLayout || reducedMotion) return false;
  if (!supportsDiscreteSheetReturn(dialog.ownerDocument)) return false;
  const visibleViewport = view.visualViewport;
  const viewportIsReduced = Boolean(visibleViewport && Math.ceil(visibleViewport.height) < view.innerHeight);
  if (viewportIsReduced) return false;
  const record = fabSheetTriggers.get(dialog);
  if (record?.el) {
    if (!record.el.isConnected || record.el.hidden) return false;
    // If orientation/viewport changed after open, avoid returning to stale coordinates.
    if (record.viewportWidth !== view.innerWidth || record.viewportHeight !== view.innerHeight) {
      return false;
    }
  }
  return true;
}

export function prepareFabSheetClose(dialog, { swipeOffset = 0, view = window } = {}) {
  if (!dialog) return;
  const record = fabSheetTriggers.get(dialog);
  // If sheet height changed while open (e.g., expanded section/photos), refresh the return scale/offset.
  if (record?.el?.isConnected && (dialog.offsetWidth !== record.sheetWidth || dialog.offsetHeight !== record.sheetHeight)) {
    const rect = record.el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      applyFabMetrics(dialog, rect, view);
    }
  }
  if (swipeOffset) dialog.style.setProperty("--add-sheet-release-offset", `${swipeOffset}px`);
  dialog.dataset.addMotion = "to-button";
}
