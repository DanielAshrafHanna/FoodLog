// Native dialogs keep ownership of focus, modality and logical close timing.
// This module only coordinates input-aware motion and visual cleanup.
const exitOwners = new WeakMap();

export function afterOverlayExit(dialog, cleanup) {
  const owner = { cleanup };
  exitOwners.set(dialog, owner);
  const finish = () => {
    if (!dialog.open && exitOwners.get(dialog) === owner) {
      exitOwners.delete(dialog);
      cleanup();
    }
  };
  const animations = dialog.getAnimations?.().filter(animation =>
    Number.isFinite(animation.effect?.getTiming().iterations)
  ) ?? [];
  if (!animations.length) finish();
  else Promise.all(animations.map(animation => animation.finished.catch(() => {}))).then(finish);
}

// Flush an old visual reset before the next opener populates new values.
export function prepareOverlayOpen(dialog) {
  const owner = exitOwners.get(dialog);
  exitOwners.delete(dialog);
  if (owner && !dialog.open) owner.cleanup();
}

export function computeMenuTransformOrigin({
  anchor,
  menuLeft,
  menuTop,
  menuWidth,
  menuHeight,
  placement = "below"
}) {
  const safeWidth = Math.max(1, Number(menuWidth) || 0);
  const safeHeight = Math.max(1, Number(menuHeight) || 0);
  const y = placement === "above" ? Math.round(safeHeight) : 0;
  if (!anchor) {
    return { x: Math.round(safeWidth / 2), y };
  }
  const anchorCenterX = Number(anchor.left) + (Number(anchor.width) || 0) / 2;
  const rawX = anchorCenterX - Number(menuLeft);
  return {
    x: Math.round(Math.min(safeWidth, Math.max(0, rawX))),
    y
  };
}

export function applyMenuTransformOrigin(menuEl, options) {
  if (!menuEl) return null;
  const origin = computeMenuTransformOrigin(options);
  menuEl.style.setProperty("--menu-origin-x", `${origin.x}px`);
  menuEl.style.setProperty("--menu-origin-y", `${origin.y}px`);
  return origin;
}

export function bindOverlayMotion(doc = document) {
  const root = doc.documentElement;
  // Retaining a closing top-layer card also requires removing it from access/focus.
  const dialogs = [...doc.querySelectorAll('dialog.t-modal, dialog.sheet')];
  // Popover support alone doesn't prove that a browser fires dialog lifecycle events.
  const probe = doc.createElement('dialog');
  const states = new Set();
  probe.addEventListener('beforetoggle', event => states.add(event.newState));
  try { probe.show(); probe.close(); } catch { /* Use immediate native closing. */ }
  const lifecycle = states.has('open') && states.has('closed');
  root.dataset.overlayLifecycle = String(lifecycle);
  const onDialogToggle = event => {
    const closed = event.newState === 'closed';
    event.currentTarget.inert = closed;
    if (closed) event.currentTarget.setAttribute('aria-hidden', 'true');
    else event.currentTarget.removeAttribute('aria-hidden');
  };
  if (lifecycle) dialogs.forEach(dialog => dialog.addEventListener('beforetoggle', onDialogToggle));
  const onPointer = event => {
    if (event.isPrimary !== false && root.dataset.overlayInput !== 'pointer') root.dataset.overlayInput = 'pointer';
  };
  const onKey = event => {
    if (!['Shift', 'Control', 'Alt', 'Meta'].includes(event.key) && root.dataset.overlayInput !== 'keyboard') root.dataset.overlayInput = 'keyboard';
  };
  const account = doc.querySelector('#accountMenu');
  const likes = doc.querySelector('#dishLikesPopover');
  const filterChoices = doc.querySelector('#filterChoiceMenu');
  const popovers = [account, likes, filterChoices].filter(Boolean);
  if (lifecycle) popovers.forEach(popover => popover.addEventListener('beforetoggle', onDialogToggle));
  const positionAccount = event => {
    if (event.newState !== 'open') return;
    const trigger = doc.querySelector('#accountMenuButton');
    if (!trigger) return;
    const box = trigger.getBoundingClientRect();
    const top = Math.round(box.bottom + 8);
    const right = Math.max(12, doc.defaultView.innerWidth - box.right);
    account.style.top = `${top}px`;
    account.style.right = `${right}px`;
    account.style.maxHeight = `calc(100dvh - ${top + 12}px)`;
    const width = account.offsetWidth || Math.min(288, doc.defaultView.innerWidth - 24);
    const height = account.offsetHeight || 220;
    const menuLeft = doc.defaultView.innerWidth - right - width;
    applyMenuTransformOrigin(account, {
      anchor: box,
      menuLeft,
      menuTop: top,
      menuWidth: width,
      menuHeight: height,
      placement: 'below'
    });
  };
  const onResize = () => {
    if (account?.matches(':popover-open')) positionAccount({ newState: 'open' });
  };
  doc.defaultView.addEventListener('resize', onResize);
  doc.addEventListener('pointerdown', onPointer, true);
  doc.addEventListener('keydown', onKey, true);
  account?.addEventListener('beforetoggle', positionAccount);
  account?.addEventListener('toggle', positionAccount);
  return () => {
    doc.defaultView.removeEventListener('resize', onResize);
    doc.removeEventListener('pointerdown', onPointer, true);
    doc.removeEventListener('keydown', onKey, true);
    account?.removeEventListener('beforetoggle', positionAccount);
    account?.removeEventListener('toggle', positionAccount);
    if (lifecycle) [...dialogs, ...popovers].forEach(dialog => dialog.removeEventListener('beforetoggle', onDialogToggle));
    delete root.dataset.overlayInput;
    delete root.dataset.overlayLifecycle;
  };
}
