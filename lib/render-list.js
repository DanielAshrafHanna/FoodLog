import {
  activeRecords,
  restaurantIsFastFood,
  restaurantOrderChannels,
  restaurantOrderedBy,
  restaurantSection,
  restaurantVisitStatus
} from './foodlog-core.js';
import { restaurantLocations } from './restaurant-locations.js';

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
  return [
    restaurant?.id ?? "",
    restaurant?.updatedAt ?? "",
    restaurant?.name ?? "",
    restaurantSection(restaurant),
    restaurantIsFastFood(restaurant) ? "1" : "0",
    JSON.stringify(restaurantOrderChannels(restaurant)),
    JSON.stringify(restaurantOrderedBy(restaurant)),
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
    extras.highlightDish ?? "",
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
