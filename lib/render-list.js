import {
  activeRecords,
  restaurantIsFastFood,
  restaurantOrderChannels,
  restaurantOrderedBy,
  restaurantSection,
  restaurantVisitStatus
} from './foodlog-core.js';
import { restaurantLocations } from './restaurant-locations.js';

// Promotes the first photo-bearing item into the lead slot when a mixed feed
// would otherwise open with a cover tile. Every other item keeps its order.
export function orderForMixedFeed(items, { hasPhoto, uniform = false }) {
  if (uniform || !Array.isArray(items) || items.length < 2 || hasPhoto(items[0])) return items;
  const firstPhotoIndex = items.findIndex((item) => hasPhoto(item));
  if (firstPhotoIndex <= 0) return items;
  return [items[firstPhotoIndex], ...items.slice(0, firstPhotoIndex), ...items.slice(firstPhotoIndex + 1)];
}

// Gives a feed an editorial rhythm: one lead photo, then pairs alternating with a
// wide break. Items without a photo join the pairs as cover tiles, or become text
// rows with `empty: "row"`. DOM order never changes, and a tile is widened when it
// would otherwise sit beside a hole.
export function mixedLayout(items, { getKey = item => item.id, hasPhoto, uniform = false, empty = "tile" }) {
  const layout = new Map();
  let openTile = null;
  let hasLead = false;
  let pairs = 0;
  const closeTile = () => {
    if (openTile !== null) layout.set(openTile, "wide");
    openTile = null;
  };
  for (const item of items) {
    const key = getKey(item);
    const photo = hasPhoto(item);
    if (!photo && empty === "row") {
      closeTile();
      layout.set(key, "row");
    } else if (uniform) {
      layout.set(key, "wide");
    } else if (openTile !== null) {
      layout.set(key, "tile");
      openTile = null;
      pairs += 1;
    } else if (photo && !hasLead) {
      hasLead = true;
      pairs = 0;
      layout.set(key, "lead");
    } else if (photo && pairs >= 1) {
      layout.set(key, "wide");
      pairs = 0;
    } else {
      layout.set(key, "tile");
      openTile = key;
    }
  }
  closeTile();
  return layout;
}

export const COVER_TONES = 6;

// A place without a photo keeps the same cover color everywhere it appears.
export function coverTone(id) {
  let hash = 0;
  for (const char of String(id)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % COVER_TONES;
}

// The newest written opinion that reads well as a short quote.
export function featuredReview(ratings) {
  const written = (ratings ?? [])
    .map(entry => ({ entry, text: String(entry.notes ?? "").replace(/\s+/g, " ").trim() }))
    .filter(({ text }) => text)
    .sort((a, b) => (Date.parse(b.entry.updatedAt) || Number(b.entry.updatedAt) || 0) - (Date.parse(a.entry.updatedAt) || Number(a.entry.updatedAt) || 0));
  return written.find(({ text }) => text.length >= 12 && text.length <= 120) ?? written[0] ?? null;
}

function photoPaintFields(photo) {
  return [photo.id, photo.photoPath || photo.photo, photo.thumbPath || photo.thumb, photo.userId,
    photo.contributorName, photo.createdAt, photo.isCover, photo.deletedAt || photo.deleted_at];
}

function reviewPaintFields(review) {
  return [review.id, review.email, review.name, review.rating, review.notes, review.updatedAt, review.deletedAt || review.deleted_at];
}

export function restaurantDetailFingerprint(restaurant) {
  if (!restaurant) return "";
  // Related photo and review rows can change without a new parent timestamp.
  return JSON.stringify([
    restaurant.id, restaurant.name, restaurant.userId, restaurant.updatedAt, restaurant.updatedBy,
    restaurantSection(restaurant), restaurantIsFastFood(restaurant),
    restaurantOrderChannels(restaurant), restaurantOrderedBy(restaurant),
    restaurantLocations(restaurant), restaurant.cuisine, restaurant.price, restaurant.notes,
    restaurant.playlists, restaurant.visited, restaurant.pendingSync,
    (restaurant.photos ?? []).map(photoPaintFields),
    (restaurant.ratings ?? []).map(reviewPaintFields),
    (restaurant.dishes ?? []).map((dish) => [
      dish.id, dish.name, dish.userId, dish.updatedAt, dish.updatedBy, dish.deletedAt || dish.deleted_at,
      dish.verdict, dish.photoPath || dish.photo, dish.thumbPath || dish.thumb, dish.coverPhotoId,
      (dish.photos ?? []).map(photoPaintFields),
      (dish.photoRemovals ?? []).map(photo => photo.photoPath || photo.photo),
      (dish.likes ?? []).map(like => [like.userId, like.name, like.likedAt]),
      dish.likedBy, (dish.ratings ?? []).map(reviewPaintFields)
    ])
  ]);
}

export function restaurantRowFingerprint(restaurant, extras = {}) {
  const dishes = restaurant?.dishes ?? [];
  const photos = restaurant?.photos ?? [];
  const channels = restaurantOrderChannels(restaurant);
  const orderedBy = restaurantOrderedBy(restaurant);
  const locations = restaurantLocations(restaurant);
  let activeDishCount = 0;
  for (let i = 0; i < dishes.length; i += 1) {
    if (!dishes[i].deletedAt && !dishes[i].deleted_at) activeDishCount += 1;
  }
  return [
    restaurant?.id ?? "",
    restaurant?.updatedAt ?? "",
    restaurant?.name ?? "",
    restaurantSection(restaurant),
    restaurantIsFastFood(restaurant) ? "1" : "0",
    channels.length ? channels.map((c) => `${c.kind}\u001e${c.label}\u001e${c.value}`).join("\u001d") : "",
    orderedBy.length ? orderedBy.join("\u001e") : "",
    locations.length ? locations.map((l) => `${l.location}\u001e${l.maps}`).join("\u001d") : "",
    restaurant?.cuisine ?? "",
    restaurant?.price ?? "",
    (restaurant?.playlists ?? []).join(","),
    restaurant?.pendingSync ? "1" : "0",
    extras.visitStatus ?? "",
    extras.wantToGo ? "1" : "0",
    extras.rating ?? "",
    extras.ratingCount ?? "0",
    extras.mediaSrc ?? "",
    extras.highlightDish ?? "",
    activeDishCount,
    photos.length
  ].join("|");
}

export function reconcileKeyedChildren(parent, items, { getKey, create, update }) {
  if (!parent) return [];
  const existing = new Map();
  for (const child of [...parent.children]) {
    const key = child.dataset?.id;
    if (key) existing.set(key, child);
  }
  const used = new Set();
  const nextNodes = items.map((item) => {
    const key = String(getKey(item) ?? "");
    used.add(key);
    const current = existing.get(key);
    if (current) return update(current, item) || current;
    return create(item);
  });
  for (const [key, node] of existing) {
    if (!used.has(key)) node.remove();
  }
  nextNodes.forEach((node, index) => {
    if (!node) return;
    const reference = parent.children[index] ?? null;
    placeKeyedChild(parent, node, reference);
  });
  return nextNodes;
}

export function placeKeyedChild(parent, node, reference) {
  if (node === reference) return;
  if (node.parentNode === parent && typeof parent.moveBefore === "function") {
    parent.moveBefore(node, reference);
    return;
  }
  const active = node.parentNode === parent ? parent.ownerDocument.activeElement : null;
  const restoreFocus = node.contains(active);
  parent.insertBefore(node, reference);
  if (restoreFocus && active !== parent.ownerDocument.activeElement) active.focus({ preventScroll: true });
}

export function paintFingerprint(parts) {
  return parts.map((part) => String(part ?? "")).join("\u001f");
}
// Counts and lookup choices depend on membership and metadata, including local edits.
// Ignore photo/review content that does not change a restaurant's visit status.
export function restaurantFilterFingerprint(restaurants) {
  return JSON.stringify(activeRecords(restaurants).map(restaurant => [
    restaurant.id,
    restaurantSection(restaurant),
    restaurantIsFastFood(restaurant),
    restaurantOrderChannels(restaurant).length,
    restaurantLocations(restaurant).map(entry => entry.location),
    restaurant.cuisine,
    restaurant.playlists ?? [],
    restaurantVisitStatus(restaurant),
    restaurant.wantToGo === true
  ]));
}
