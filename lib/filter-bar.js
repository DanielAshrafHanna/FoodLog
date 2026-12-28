// Inline browse filter chips. Each chip opens a small single-choice menu whose
// choice is written back to the existing filter <select>, so saved preferences,
// URLs and the full Filters sheet keep one source of truth.

import { applyMenuTransformOrigin } from "./overlay-motion.js";

const SEARCHABLE_OPTION_COUNT = 9;

/**
 * Place a floating surface next to an anchor rectangle without leaving the viewport.
 * Tall anchors (a held list row) are treated as their vertical midpoint.
 */
export function anchorPosition({ anchor, width, height, viewportWidth, viewportHeight, viewportLeft = 0, viewportTop = 0, align = "end", gap = 8, margin = 12 }) {
  // Copy explicitly: DOMRect edges are prototype getters that object spread drops.
  const middle = (anchor.top + anchor.bottom) / 2;
  const tall = anchor.bottom - anchor.top > 160;
  const box = { left: anchor.left, right: anchor.right, top: tall ? middle : anchor.top, bottom: tall ? middle : anchor.bottom };
  const preferredLeft = align === "start" ? box.left : box.right - width;
  const left = Math.max(viewportLeft + margin, Math.min(viewportLeft + viewportWidth - width - margin, preferredLeft));
  const below = box.bottom + gap;
  const above = box.top - gap - height;
  const minTop = viewportTop + margin;
  const maxTop = viewportTop + viewportHeight - height - margin;
  let top;
  if (below >= minTop && below <= maxTop) top = below;
  else if (above >= minTop && above <= maxTop) top = above;
  else top = Math.max(minTop, Math.min(maxTop, below));
  return { left: Math.round(left), top: Math.round(top), placement: top < box.top ? "above" : "below" };
}

export function filterChipLabel(filter, value, optionText) {
  if (filter.key === "sort") return optionText || filter.label;
  if (value === filter.defaultValue || value == null || value === "") return filter.label;
  if (filter.key === "price") return String(optionText).split(" · ")[0];
  if (filter.key === "rating") return `${value}+ rating`;
  return optionText || value;
}

export function createFilterBar({ root, menu, filters, onSelect }) {
  if (!root || !menu) return { sync() {}, close() {} };
  const list = menu.querySelector("[data-choice-list]");
  const search = menu.querySelector("[data-choice-search]");
  const searchField = menu.querySelector("[data-choice-search-field]");
  const empty = menu.querySelector("[data-choice-empty]");
  let activeFilter = null;
  let activeChip = null;
  let activeAlign = "start";
  let restoreFocus = false;
  let pointerDownOnOpenChip = null;
  let dismissClickGuardTimer = null;

  function clearDismissClickGuard() {
    if (dismissClickGuardTimer) {
      clearTimeout(dismissClickGuardTimer);
      dismissClickGuardTimer = null;
    }
    document.removeEventListener("click", suppressOutsideDismissClick, true);
  }

  function suppressOutsideDismissClick(event) {
    clearDismissClickGuard();
    if (menu.contains(event.target)) return;
    if (event.target.closest?.("[data-filter-chip], #mobileSortButton")) return;
    event.preventDefault();
    event.stopPropagation();
  }

  const chipFor = (key) => root.querySelector(`[data-filter-chip="${key}"]`);
  const options = (filter) => [...filter.select.options].map((option) => ({ value: option.value, text: option.textContent.trim() }));
  const currentText = (filter) => filter.select.selectedOptions[0]?.textContent.trim() ?? "";
  const items = () => [...list.querySelectorAll('[role="menuitemradio"]:not([hidden])')];

  function sync() {
    for (const filter of filters) {
      const chip = chipFor(filter.key);
      if (!chip) continue;
      const value = filter.select.value;
      const text = currentText(filter);
      const set = value !== filter.defaultValue;
      const label = chip.querySelector("[data-chip-label]");
      const next = filterChipLabel(filter, value, text);
      if (label && label.textContent !== next) label.textContent = next;
      chip.classList.toggle("is-set", set);
      chip.setAttribute("aria-label", `${filter.label}: ${text || filter.label}`);
    }
  }

  function position() {
    if (!activeChip) return;
    const rect = activeChip.getBoundingClientRect();
    const size = menu.getBoundingClientRect();
    const width = menu.offsetWidth > 0 ? menu.offsetWidth : size.width;
    const height = menu.offsetHeight > 0 ? menu.offsetHeight : size.height;
    const { left, top, placement } = anchorPosition({
      anchor: rect, width, height,
      viewportWidth: window.innerWidth, viewportHeight: window.visualViewport?.height ?? window.innerHeight, align: activeAlign
    });
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    menu.dataset.placement = placement;
    applyMenuTransformOrigin(menu, {
      anchor: rect,
      menuLeft: left,
      menuTop: top,
      menuWidth: width,
      menuHeight: height,
      placement
    });
  }

  function renderItems(filter) {
    const value = filter.select.value;
    list.replaceChildren(...options(filter).map((option) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "choice-menu-item";
      item.setAttribute("role", "menuitemradio");
      item.setAttribute("aria-checked", String(option.value === value));
      item.dataset.value = option.value;
      item.textContent = option.text;
      return item;
    }));
    const searchable = list.childElementCount >= SEARCHABLE_OPTION_COUNT;
    if (searchField) searchField.hidden = !searchable;
    if (empty) empty.hidden = true;
    if (search) {
      search.value = "";
      search.setAttribute("aria-label", `Search ${filter.label.toLowerCase()}`);
      search.placeholder = `Search ${filter.label.toLowerCase()}`;
    }
  }

  function open(filter, chip, align = "start") {
    activeFilter = filter;
    activeChip = chip;
    activeAlign = align;
    renderItems(filter);
    list.setAttribute("aria-label", filter.label);
    menu.setAttribute("aria-label", `${filter.label} choices`);
    root.querySelectorAll("[data-filter-chip]").forEach((node) => node.setAttribute("aria-expanded", String(node === chip)));
    if (chip && !root.contains(chip)) chip.setAttribute("aria-expanded", "true");
    if (!menu.matches(":popover-open")) menu.showPopover({ source: chip });
    position();
    const checked = items().find((item) => item.getAttribute("aria-checked") === "true") ?? items()[0];
    checked?.focus({ preventScroll: true });
    checked?.scrollIntoView?.({ block: "nearest" });
  }

  function close({ focusChip = true } = {}) {
    restoreFocus = focusChip;
    if (menu.matches(":popover-open")) menu.hidePopover();
  }

  function choose(value) {
    const filter = activeFilter;
    if (!filter) return;
    close();
    if (filter.select.value !== value) onSelect(filter, value);
  }

  document.addEventListener("pointerdown", (event) => {
    if (!activeChip) {
      pointerDownOnOpenChip = null;
      return;
    }
    pointerDownOnOpenChip = activeChip.contains(event.target) ? activeChip : null;
    if (
      menu.matches(":popover-open")
      && !menu.contains(event.target)
      && !pointerDownOnOpenChip
      && !event.target.closest?.("[data-filter-chip], #mobileSortButton")
    ) {
      clearDismissClickGuard();
      document.addEventListener("click", suppressOutsideDismissClick, true);
      dismissClickGuardTimer = setTimeout(clearDismissClickGuard, 350);
    }
  }, { capture: true, passive: true });

  root.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-filter-chip]");
    // Native light dismiss can close the popover before the same chip click.
    const dismissedByThisPress = event.detail > 0 && chip === pointerDownOnOpenChip && !activeChip;
    pointerDownOnOpenChip = null;
    if (!chip) return;
    const filter = filters.find((entry) => entry.key === chip.dataset.filterChip);
    if (!filter) return;
    if (menu.matches(":popover-open") && activeChip === chip) { close(); return; }
    if (dismissedByThisPress) return;
    open(filter, chip);
  });

  root.addEventListener("keydown", (event) => {
    const chip = event.target.closest("[data-filter-chip]");
    if (!chip || event.key !== "ArrowDown") return;
    const filter = filters.find((entry) => entry.key === chip.dataset.filterChip);
    if (!filter) return;
    event.preventDefault();
    open(filter, chip);
  });

  list.addEventListener("click", (event) => {
    const item = event.target.closest('[role="menuitemradio"]');
    if (item) choose(item.dataset.value);
  });

  menu.addEventListener("keydown", (event) => {
    if (event.key === "Escape") { restoreFocus = true; return; }
    const all = items();
    if (event.key === "Tab") {
      if (event.shiftKey && event.target !== search && search && !searchField?.hidden) {
        event.preventDefault();
        search.focus();
      } else if (!event.shiftKey && event.target === search && all.length) {
        event.preventDefault();
        all[0].focus();
      } else close({ focusChip: false });
      return;
    }
    // Search keeps its native caret keys. Its own ArrowDown handler enters the menu.
    if (event.target === search) return;
    if (!all.length) return;
    const index = all.indexOf(document.activeElement);
    let next = null;
    if (event.key === "ArrowDown") next = index < 0 ? 0 : (index + 1) % all.length;
    else if (event.key === "ArrowUp") next = index < 0 ? all.length - 1 : (index - 1 + all.length) % all.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = all.length - 1;
    if (next == null) return;
    event.preventDefault();
    all[next].focus({ preventScroll: false });
  });

  search?.addEventListener("input", () => {
    const query = search.value.trim().toLocaleLowerCase();
    for (const item of list.querySelectorAll('[role="menuitemradio"]')) {
      item.hidden = Boolean(query) && !item.textContent.toLocaleLowerCase().includes(query);
    }
    if (empty) empty.hidden = items().length > 0;
  });
  search?.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") { event.preventDefault(); items()[0]?.focus(); }
    if (event.key === "Enter") { event.preventDefault(); const first = items()[0]; if (first) choose(first.dataset.value); }
  });

  // beforetoggle is synchronous, so a click on another chip cannot race this cleanup.
  menu.addEventListener("beforetoggle", (event) => {
    if (event.newState === "open") { restoreFocus = false; return; }
    root.querySelectorAll("[data-filter-chip]").forEach((node) => node.setAttribute("aria-expanded", "false"));
    if (activeChip && !root.contains(activeChip)) activeChip.setAttribute("aria-expanded", "false");
    const chip = activeChip;
    const focusWasInside = menu.contains(document.activeElement);
    if (restoreFocus && focusWasInside) requestAnimationFrame(() => {
      if (!activeChip && (document.activeElement === document.body || menu.contains(document.activeElement))) {
        chip?.focus({ preventScroll: true });
      }
    });
    activeFilter = null;
    activeChip = null;
  });

  function updateScrollEdges() {
    const width = root.clientWidth;
    const offset = root.matches(":dir(rtl)") ? -root.scrollLeft : root.scrollLeft;
    root.toggleAttribute("data-overflow-start", width > 0 && offset > 2);
    root.toggleAttribute("data-overflow-end", width > 0 && root.scrollWidth - width - offset > 2);
  }

  // Chip widths can change when a label, permission or web font changes.
  if (typeof ResizeObserver === "function") {
    const sizeObserver = new ResizeObserver(updateScrollEdges);
    sizeObserver.observe(root);
    for (const chip of root.children) sizeObserver.observe(chip);
  } else {
    updateScrollEdges();
    window.addEventListener("resize", updateScrollEdges);
  }
  window.addEventListener("resize", () => { if (menu.matches(":popover-open")) position(); });
  root.addEventListener("scroll", () => {
    updateScrollEdges();
    // Keyboard focus can reveal a chip just before its menu opens.
    if (activeChip && document.documentElement.dataset.overlayInput === "keyboard") {
      const chip = activeChip.getBoundingClientRect();
      const rail = root.getBoundingClientRect();
      if (chip.right > rail.left && chip.left < rail.right) {
        position();
        return;
      }
    }
    close({ focusChip: false });
  }, { passive: true });

  function openFor(key, anchor, align = "end", event = null) {
    const filter = filters.find((entry) => entry.key === key);
    const dismissedByThisPress = (!event || event.detail > 0) && anchor === pointerDownOnOpenChip && !activeChip;
    pointerDownOnOpenChip = null;
    if (!filter || !anchor) return;
    if (menu.matches(":popover-open") && activeChip === anchor) { close(); return; }
    if (dismissedByThisPress) return;
    open(filter, anchor, align);
  }

  return { sync, close, openFor };
}
