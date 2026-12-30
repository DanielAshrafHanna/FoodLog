import { syncDishCarouselPosition } from './photo-gallery.js';
import { placeKeyedChild } from './render-list.js';

const markupByNode = new WeakMap();

// Remember authored markup before carousel mounting changes pagination/attributes.
// Only recurse through reconciliation boundaries, not every photo/text node.
function rememberMarkup(node, markup = node.outerHTML) {
  markupByNode.set(node, markup);
  if (node.matches('.detail-title, .detail-hero, .detail-hero-copy, .detail-sheet, .detail-section-nav, .detail-tab-stage, .detail-dishes-view, .dish-grid, .dish-card, .restaurant-photo-grid')) {
    for (const child of node.children) rememberMarkup(child);
  }
}

function syncAttributes(current, incoming) {
  for (const attribute of [...current.attributes]) {
    if (!incoming.hasAttribute(attribute.name)) current.removeAttribute(attribute.name);
  }
  for (const attribute of incoming.attributes) {
    if (current.getAttribute(attribute.name) !== attribute.value) current.setAttribute(attribute.name, attribute.value);
  }
}

// Reconcile in place. Do not detach unchanged cards, their focused controls,
// images, or a carousel's active touch listeners during an unrelated update.
function reconcileNodes(parent, children) {
  const retained = new Set(children);
  for (const child of [...parent.children]) if (!retained.has(child)) child.remove();
  children.forEach((child, index) => {
    const current = parent.children[index] ?? null;
    placeKeyedChild(parent, child, current);
  });
}

function reconcileGrid(current, incoming, identity) {
  const existing = new Map([...current.children].map(node => [node.getAttribute(identity), node]));
  const children = [...incoming.children].map(next => {
    const id = next.getAttribute(identity);
    const old = id && existing.get(id);
    const markup = next.outerHTML;
    if (old && (markupByNode.get(old) ?? old.outerHTML) === markup) return old;
    if (old?.matches('.dish-card, .library-tile')) {
      // Keep the focus target and loaded photo through metadata changes.
      syncAttributes(old, next);
      reconcileDetailChildren(old, next);
      markupByNode.set(old, markup);
      return old;
    }
    rememberMarkup(next, markup);
    return next;
  });
  reconcileNodes(current, children);
  return current;
}

export function updateDishGrid(grid, markup, filter) {
  const panel = grid.parentElement;
  const template = grid.ownerDocument.createElement('template');
  template.innerHTML = markup;
  reconcileGrid(grid, template.content, 'data-dish-id');
  for (const button of panel.querySelectorAll('[data-dish-filter]')) {
    const selected = button.dataset.dishFilter === filter;
    button.setAttribute('aria-pressed', String(selected));
    button.classList.toggle('is-active', selected);
  }
  // The next full render should compare against this locally filtered view.
  markupByNode.delete(panel?.parentElement);
  markupByNode.delete(panel);
  markupByNode.delete(grid);
  markupByNode.delete(panel.querySelector('.dishes-toolbar'));
}

export function reconcileDetailMarkup(panel, markup) {
  const template = panel.ownerDocument.createElement('template');
  template.innerHTML = markup;
  reconcileDetailChildren(panel, template.content);
}

// Descend through the already parsed template, even for deep dish grids.
function reconcileDetailChildren(panel, incoming) {
  const key = node => node.hasAttribute('data-library-group')
    ? `library-group:${node.dataset.libraryGroup}`
    : node.id || (node.classList.contains('section-heading') ? node.classList[1] : node.classList[0] || node.tagName);
  const existing = new Map([...panel.children].map(node => [key(node), node]));
  const children = [...incoming.children].map(next => {
    const old = existing.get(key(next));
    const markup = next.outerHTML;
    if (old && (markupByNode.get(old) ?? old.outerHTML) === markup) return old;
    // Runtime priority and responsive sizes can change independently of the image.
    if (old?.tagName === 'IMG' && next.tagName === 'IMG' && panel.matches('.restaurant-ticket-media, .detail-hero, .dish-thumb-wrap, .hero-photo-stack')
      && old.getAttribute('src') === next.getAttribute('src')) {
      syncAttributes(old, next);
      markupByNode.set(old, markup);
      return old;
    }
    if (old?.classList.contains('matched-dish-hint')) {
      old.replaceChildren(...next.childNodes);
      markupByNode.set(old, markup);
      return old;
    }
    const syncContainer = old?.matches('.detail-hero, .hero-photos-button, .hero-photo-stack, .restaurant-main, .photo-library-group, .restaurant-ticket-media, .card-media-top, .restaurant-card-open, .card-media-bookmark, .detail-bookmark-action');
    if (syncContainer || old?.matches('.detail-title, .detail-hero-copy, .detail-sheet, .detail-mobile-nav, .detail-header-actions, .detail-section-nav, [role="tab"], .detail-tab-stage, .detail-dishes-view')) {
      if (syncContainer) syncAttributes(old, next);
      reconcileDetailChildren(old, next);
      markupByNode.set(old, markup);
      return old;
    }
    for (const [className, identity] of [['dish-grid', 'data-dish-id'], ['restaurant-photo-grid', 'data-photo-id'], ['photo-library-grid', 'data-library-key']]) {
      if (old?.classList.contains(className)) {
        reconcileGrid(old, next, identity);
        markupByNode.set(old, markup);
        return old;
      }
    }
    rememberMarkup(next, markup);
    return next;
  });
  reconcileNodes(panel, children);
}

const anchorSelector = '[data-library-key], [data-rating-email], .dish-card[data-dish-id], .restaurant-photo-card[data-photo-id], .detail-hero, .detail-title, .detail-section-nav, .restaurant-description, .detail-grid, .ratings-breakdown, .detail-dishes-heading, .detail-photos-heading';
function anchorKey(node) {
  if (node.dataset.libraryKey) return `library:${node.dataset.libraryKey}`;
  if (node.dataset.ratingEmail) return `review:${node.dataset.ratingEmail}`;
  if (node.matches('.dish-card')) return `dish:${node.dataset.dishId}`;
  if (node.dataset.photoId) return `photo:${node.dataset.photoId}`;
  return `section:${node.classList.contains('section-heading') ? node.classList[1] : node.classList[0]}`;
}

export function createDetailViewStore(getPanel) {
  const views = new Map();
  return {
    capture(restaurantId = getPanel()?.dataset.restaurantId) {
      const panel = getPanel();
      if (!restaurantId || panel?.dataset.restaurantId !== restaurantId) return null;
      const bounds = panel.getBoundingClientRect();
      if (!bounds.height) return null;
      const { top, bottom } = bounds;
      const visibleTop = Math.max(top, panel.querySelector('.detail-section-nav')?.getBoundingClientRect().bottom ?? top);
      let anchor;
      for (const node of panel.querySelectorAll(anchorSelector)) {
        const rect = node.getBoundingClientRect();
        if (rect.bottom <= visibleTop + 1 || rect.top >= bottom) continue;
        if (!anchor || rect.top >= visibleTop) anchor = { node, rect };
        if (rect.top >= visibleTop) break;
      }
      const view = {
        scrollTop: panel.scrollTop,
        anchor: anchor ? { key: anchorKey(anchor.node), offset: anchor.rect.top - top } : null,
        dishPhotos: new Map([...panel.querySelectorAll('.dish-card[data-dish-id]')].map(card => {
          const track = card.querySelector('.dish-photo-track');
          return [card.dataset.dishId, track ? track.scrollLeft / Math.max(track.clientWidth, 1) : 0];
        }))
      };
      views.set(restaurantId, view);
      return view;
    },
    restore(restaurantId = getPanel()?.dataset.restaurantId, { useAnchor = true } = {}) {
      const panel = getPanel();
      const view = views.get(restaurantId);
      if (panel?.dataset.restaurantId !== restaurantId) return;
      if (!view) { panel.scrollTop = 0; return; }
      panel.scrollTop = view.scrollTop;
      const anchor = useAnchor && view.anchor && [...panel.querySelectorAll(anchorSelector)].find(node => anchorKey(node) === view.anchor.key);
      if (anchor) panel.scrollTop += anchor.getBoundingClientRect().top - panel.getBoundingClientRect().top - view.anchor.offset;
      const tracks = [...panel.querySelectorAll('.dish-card[data-dish-id]')].map(card => {
        const track = card.querySelector('.dish-photo-track');
        if (!track || !view.dishPhotos.has(card.dataset.dishId)) return null;
        const index = Math.min(view.dishPhotos.get(card.dataset.dishId), Math.max(0, track.children.length - 1));
        return { track, current: track.scrollLeft, position: index * track.clientWidth, index: Math.round(index) };
      }).filter(Boolean);
      for (const { track, current, position } of tracks) if (Math.abs(current - position) > 1) track.scrollLeft = position;
      // Update labels from the batch measurements; no per-track geometry reads.
      for (const { track, index } of tracks) syncDishCarouselPosition(track, index);
    }
  };
}
