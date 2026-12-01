import { activeRecords, restaurantVisitStatus } from './foodlog-core.js';
import { restaurantLocations } from './restaurant-locations.js';

export function restaurantDetailFingerprint(restaurant) {
  const dishes = restaurant?.dishes ?? [];
  const ratings = restaurant?.ratings ?? [];
  return paintFingerprint([
    restaurant?.id ?? "",
    restaurant?.updatedAt ?? "",
    JSON.stringify(restaurantLocations(restaurant)),
    (restaurant?.visited ?? []).join(),
    (restaurant?.photos ?? []).map((photo) => photo.id || photo.photoPath || photo.photo).join(),
    ratings.map((entry) => [entry.email, entry.rating, entry.notes, entry.updatedAt, entry.deletedAt || entry.deleted_at || ""].join(":")).join(),
    dishes.map((dish) => [
      dish.id,
      dish.updatedAt ?? "",
      dish.deletedAt || dish.deleted_at || "",
      dish.verdict ?? "",
      dish.photo ?? "",
      dish.photoPath ?? "",
      dish.coverPhotoId ?? "",
      (dish.photos ?? []).map((photo) => photo.id || photo.photoPath || photo.photo).join(),
      (dish.photoRemovals ?? []).map((photo) => photo.photoPath || photo.photo).join(),
      (dish.likes ?? []).map(like => [like.userId, like.name, like.likedAt].join(':')).join(),
      (dish.likedBy ?? []).join(),
      (dish.ratings ?? []).map((entry) => [entry.email, entry.rating, entry.notes, entry.updatedAt, entry.deletedAt || entry.deleted_at || ""].join(":")).join()
    ].join("~")).join()
  ]);
}

export function restaurantRowFingerprint(restaurant, extras = {}) {
  const dishes = restaurant?.dishes ?? [];
  const photos = restaurant?.photos ?? [];
  return [
    restaurant?.id ?? "",
    restaurant?.updatedAt ?? "",
    restaurant?.name ?? "",
    JSON.stringify(restaurantLocations(restaurant)),
    restaurant?.cuisine ?? "",
    restaurant?.price ?? "",
    (restaurant?.playlists ?? []).join(","),
    restaurant?.pendingSync ? "1" : "0",
    extras.visitStatus ?? "",
    extras.wantToGo ? "1" : "0",
    extras.rating ?? "",
    extras.ratingCount ?? "0",
    extras.mediaSrc ?? "",
    dishes.filter(dish => !dish.deletedAt && !dish.deleted_at).length,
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
    restaurantLocations(restaurant).map(entry => entry.location),
    restaurant.cuisine,
    restaurant.playlists ?? [],
    restaurantVisitStatus(restaurant),
    restaurant.wantToGo === true
  ]));
}
