import { describe, expect, it, vi } from "vitest";
import {
  DISH_VERDICTS,
  activeRecords,
  applyGoogleMapsDetails,
  canManageContribution,
  createSubmissionGate,
  createTrailingRefreshQueue,
  dishReviewDraftKey,
  dishVerdictLabel,
  findRestaurantDuplicates,
  findSimilarDishes,
  findSimilarLookupValues,
  findSimilarRestaurants,
  mergePendingRestaurants,
  normalizeDishVerdict,
  normalizeLookupValue,
  normalizeRestaurantName,
  formatReleaseLabel,
  isFoodLogOwner,
  orderReviewsForViewer,
  parseDishReviewDraft,
  parseGoogleMapsUrl,
  formValidationCopy,
  mapPinStatusHint,
  recoverExpiredSession,
  restaurantNeedsDetails,
  restaurantVisitStatus,
  restaurantNameSimilarity,
  restoreRecord,
  runCompensated,
  trashRecord,
  validateImportPayload
} from "../lib/foodlog-core.js";

describe("release identity and session recovery", () => {
  it("shows owner-only features only for the exact email, case-insensitively", () => {
    expect(isFoodLogOwner("DanielHanna0001@GMAIL.COM")).toBe(true);
    expect(isFoodLogOwner("danielhanna0001+preview@gmail.com")).toBe(false);
    expect(isFoodLogOwner("friend@example.com")).toBe(false);
  });

  it("lets contributors manage their own records and lets the FoodLog owner manage every record", () => {
    const base = {
      cloudEnabled: true,
      canEdit: true,
      currentUserId: "friend-a",
      contributorUserId: "friend-a"
    };
    expect(canManageContribution(base)).toBe(true);
    expect(canManageContribution({ ...base, contributorUserId: "friend-b" })).toBe(false);
    expect(canManageContribution({ ...base, canEdit: false })).toBe(false);
    expect(canManageContribution({ ...base, isOwner: true, contributorUserId: "friend-b" })).toBe(true);
    expect(canManageContribution({ ...base, cloudEnabled: false, canEdit: false })).toBe(true);
  });

  it("formats a short, human-readable release label", () => {
    expect(formatReleaseLabel({
      channel: "UX Preview",
      buildId: "86ce263f5abc",
      builtAt: "2026-09-04T18:22:00.000Z"
    })).toBe("UX Preview · 2026.09.04 · 86ce263");
  });

  it("clears only the stale local auth session and returns the friendly message", async () => {
    const auth = { signOut: vi.fn(async () => ({ error: null })) };
    await expect(recoverExpiredSession(auth, new Error("Invalid Refresh Token")))
      .resolves.toBe("Session expired — sign in again");
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    await expect(recoverExpiredSession(auth, new Error("Network unavailable"))).resolves.toBeNull();
  });
});

describe("review ordering and draft restoration", () => {
  it("puts the current user's review first, then keeps the newest reviews first", () => {
    const reviews = [
      { email: "old@example.com", updatedAt: 10 },
      { email: "new@example.com", updatedAt: 30 },
      { email: "me@example.com", updatedAt: 20 }
    ];
    expect(orderReviewsForViewer(reviews, "ME@example.com").map((entry) => entry.email))
      .toEqual(["me@example.com", "new@example.com", "old@example.com"]);
    expect(reviews.map((entry) => entry.email)).toEqual([
      "old@example.com",
      "new@example.com",
      "me@example.com"
    ]);
  });

  it("restores a valid session draft and rejects corrupt draft data", () => {
    const key = dishReviewDraftKey("dish-1", "Me@Example.com");
    expect(key).toBe("foodlog-dish-review-draft-v1:me@example.com:dish-1");
    expect(parseDishReviewDraft(JSON.stringify({
      rating: 4.5,
      notes: "Crisp and bright",
      savedAt: "2026-09-04T18:22:00.000Z",
      sourceUpdatedAt: 123
    }))).toEqual({
      rating: 4.5,
      notes: "Crisp and bright",
      savedAt: "2026-09-04T18:22:00.000Z",
      sourceUpdatedAt: 123
    });
    expect(parseDishReviewDraft("not json")).toBeNull();
    expect(parseDishReviewDraft(JSON.stringify({ rating: 8 }))).toBeNull();
  });
});

describe("recoverable records", () => {
  it("moves a record to Trash without mutating the original", () => {
    const original = { id: "r1", name: "Silkroad" };
    const trashed = trashRecord(original, "Dany@example.com", "2026-07-23T10:00:00.000Z");
    expect(original.deletedAt).toBeUndefined();
    expect(trashed).toMatchObject({
      deletedAt: "2026-07-23T10:00:00.000Z",
      deletedBy: "dany@example.com"
    });
    expect(activeRecords([original, trashed])).toEqual([original]);
  });

  it("restores a trashed record", () => {
    expect(restoreRecord({ id: "r1", deletedAt: "now", deletedBy: "dany" })).toMatchObject({
      deletedAt: null,
      deletedBy: null
    });
  });
});

describe("import safety", () => {
  it("accepts partial branch details and rejects malformed imported locations", () => {
    const valid = { name: 'Fixture', additionalLocations: [
      { location: 'Garden City' },
      { maps: 'https://www.google.com/maps?q=30,31' }
    ] };
    expect(validateImportPayload([valid])).toEqual({ valid: true, errors: [] });
    expect(validateImportPayload([{ ...valid, additionalLocations: [
      {},
      { maps: 'javascript:alert(1)' },
      { location: 42 }
    ] }])).toEqual({
      valid: false,
      errors: [1, 2, 3].map(n => `Restaurant 1, additional location ${n} needs a valid area or Maps link.`)
    });
  });

  it("rejects malformed nested data", () => {
    const result = validateImportPayload([{ name: "", location: "Maadi", cuisine: "Thai", dishes: {} }]);
    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining(["Restaurant 1 needs a name.", "Restaurant 1.dishes must be an array."])
    );
  });

  it("accepts name-first saved places and rejects malformed dish galleries", () => {
    expect(validateImportPayload([{name:"Future place",location:"",cuisine:"",photos:[],dishes:[]}]).valid).toBe(true);
    expect(validateImportPayload([{name:"Place",dishes:[{name:"Dish",photos:{}}]}]).errors).toContain("Restaurant 1, dish 1.photos must be an array.");
  });

  it("detects duplicates against current and incoming data", () => {
    const duplicates = findRestaurantDuplicates(
      [
        { name: "Silkroad", location: "Maadi" },
        { name: "Gaya", location: "Maadi" },
        { name: "GAYA", location: "maadi" }
      ],
      [{ name: "Silkroad", location: "Maadi" }]
    );
    expect(duplicates.map((item) => item.index)).toEqual([0, 2]);
  });
});

describe("restaurant duplicate prevention", () => {
  const restaurants = [
    { id: "shantung", name: "SHANTUNG", location: "Masr El Gdida", cuisine: "Chinese", updatedBy: "Dany" },
    { id: "silkroad", name: "Silk Road Restaurant", location: "Maadi", cuisine: "Asian", updatedBy: "Mina" },
    { id: "gaya", name: "Gaya", location: "Maadi", cuisine: "Korean", updatedBy: "Paul" }
  ];

  it("normalizes punctuation, spacing, accents, and generic restaurant words", () => {
    expect(normalizeRestaurantName("  The Café Roma & Kitchen  ")).toBe("roma");
    expect(normalizeRestaurantName("Silk-Road Restaurant")).toBe("silk road");
    expect(restaurantNameSimilarity("Shan Tung", "SHANTUNG")).toBe(1);
  });

  it("warns for exact and likely misspelled matches while ranking the same location first", () => {
    const exact = findSimilarRestaurants(
      { name: "Shan Tung Restaurant", location: "Masr el-Gdida" },
      restaurants
    );
    expect(exact[0]).toMatchObject({
      restaurant: { id: "shantung" },
      exactName: true,
      sameLocation: true
    });

    const misspelled = findSimilarRestaurants(
      { name: "Silk Rood", location: "Maadi" },
      restaurants
    );
    expect(misspelled.map((match) => match.restaurant.id)).toContain("silkroad");
  });

  it("does not warn for unrelated short restaurant names and excludes the record being edited", () => {
    expect(findSimilarRestaurants({ name: "Aya", location: "Maadi" }, restaurants)).toEqual([]);
    expect(
      findSimilarRestaurants(
        { name: "Gaya", location: "Maadi" },
        restaurants,
        { excludeId: "gaya" }
      )
    ).toEqual([]);
  });

  it("preserves explicit and legacy local-only records when fresh cloud data arrives", () => {
    const remote = [
      { id: "remote", name: "Cloud Place", updatedBy: "Dany" },
      { id: "edited", name: "Server version", updatedBy: "Dany" }
    ];
    const local = [
      { id: "remote", name: "Cached place", updatedBy: "Dany" },
      { id: "legacy-local", name: "Shantung", location: "Heliopolis" },
      { id: "edited", name: "Pending edit", updatedBy: "Dany", pendingSync: true, pendingSyncMode: "edit" }
    ];
    const merged = mergePendingRestaurants(local, remote);

    expect(merged.pending.map((restaurant) => restaurant.id)).toEqual(["legacy-local", "edited"]);
    expect(merged.restaurants.map((restaurant) => restaurant.name)).toEqual([
      "Shantung",
      "Pending edit",
      "Cloud Place"
    ]);
    expect(merged.pending[0]).toMatchObject({ pendingSync: true, pendingSyncMode: "create" });
  });

  it("preserves a pending dish inside an existing restaurant during cloud reconciliation", () => {
    const local = [{
      id: "restaurant",
      name: "Cached",
      updatedBy: "Dany",
      dishes: [
        { id: "pending", name: "Offline dish", pendingSync: true, pendingSyncMode: "create" },
        { id: "existing", name: "Cached old dish" }
      ]
    }];
    const remote = [{
      id: "restaurant",
      name: "Cloud",
      updatedBy: "Dany",
      dishes: [{ id: "existing", name: "Cloud old dish" }]
    }];

    const merged = mergePendingRestaurants(local, remote).restaurants[0];
    expect(merged.name).toBe("Cloud");
    expect(merged.dishes.map((dish) => dish.name)).toEqual(["Offline dish", "Cloud old dish"]);
  });
});

describe("location and cuisine lookup safety", () => {
  it("normalizes case, accents, spacing, and punctuation before comparing choices", () => {
    expect(normalizeLookupValue("  Masr el-Gdida ")).toBe("masr el gdida");
    expect(normalizeLookupValue("CAFÉ")).toBe("cafe");
  });

  it("finds exact existing values and likely misspellings without matching unrelated choices", () => {
    const locations = ["Maadi", "Zamalek", "New Cairo"];
    expect(findSimilarLookupValues(" MAADI ", locations)[0]).toMatchObject({
      value: "Maadi",
      exact: true
    });
    expect(findSimilarLookupValues("Maddi", locations)[0]).toMatchObject({
      value: "Maadi",
      exact: false
    });
    expect(findSimilarLookupValues("Garden City", locations)).toEqual([]);
  });
});

describe("capture-first helpers", () => {
  it("marks only restaurants missing a location or cuisine as needing details", () => {
    expect(restaurantNeedsDetails({ name: "Quick note", location: "", cuisine: "" })).toBe(true);
    expect(restaurantNeedsDetails({ name: "Complete", location: "Maadi", cuisine: "Thai" })).toBe(false);
  });

  it("treats ratings, visited-by names, or dishes as Visited and empty journals as Not visited", () => {
    expect(restaurantVisitStatus({ name: "Idea", ratings: [], visited: [], dishes: [] })).toBe("want");
    expect(restaurantVisitStatus({ name: "Rated", ratings: [{ rating: 4 }] })).toBe("been");
    expect(restaurantVisitStatus({ name: "Named", visited: ["Dany"] })).toBe("been");
    expect(restaurantVisitStatus({ name: "Logged", dishes: [{ name: "Noodles" }] })).toBe("been");
    expect(restaurantVisitStatus({ name: "Trashed dish", dishes: [{ name: "Old", deletedAt: "now" }] })).toBe("want");
  });

  it("detects duplicate dishes despite punctuation, spacing, and likely misspellings", () => {
    const dishes = [
      { id: "d1", name: "Wide-fried noodle" },
      { id: "d2", name: "Pho" }
    ];
    expect(findSimilarDishes("wide fried noodles", dishes)[0].dish.id).toBe("d1");
    expect(findSimilarDishes("Pie", dishes)).toEqual([]);
    expect(findSimilarDishes("Pho", dishes, { excludeId: "d2" })).toEqual([]);
  });

  it("parses direct Maps URLs and never overwrites an answer already typed", () => {
    const parsed = parseGoogleMapsUrl(
      "https://www.google.com/maps/place/Shantung+Restaurant/@30.123,31.456,17z?query_place_id=abc"
    );
    expect(parsed).toMatchObject({
      placeName: "Shantung Restaurant",
      placeId: "abc",
      latitude: 30.123,
      longitude: 31.456
    });
    expect(
      applyGoogleMapsDetails(
        { name: "My spelling", maps: "old" },
        { placeName: "Google spelling", finalUrl: "https://www.google.com/maps/place/Google" }
      )
    ).toEqual({
      name: "My spelling",
      maps: "https://www.google.com/maps/place/Google"
    });
  });
});

describe("request stability", () => {
  it("rejects a duplicate submission while the first request is active", async () => {
    const gate = createSubmissionGate();
    let release;
    const waiting = new Promise((resolve) => { release = resolve; });
    const first = gate.run("save-place", async () => {
      await waiting;
      return "saved";
    });
    const duplicate = await gate.run("save-place", async () => "duplicate");
    expect(duplicate).toEqual({ accepted: false, value: undefined });
    release();
    await expect(first).resolves.toEqual({ accepted: true, value: "saved" });
  });

  it("coalesces refreshes received during a fetch into one trailing run", async () => {
    const releases = [];
    let runs = 0;
    const queue = createTrailingRefreshQueue(async () => {
      runs += 1;
      await new Promise((resolve) => releases.push(resolve));
    });
    queue.request();
    queue.request();
    queue.request();
    expect(runs).toBe(1);
    releases.shift()();
    await Promise.resolve();
    await Promise.resolve();
    expect(runs).toBe(2);
    releases.shift()();
    await Promise.resolve();
  });

  it("uses product copy for a required empty field and keeps native type errors", () => {
    expect(formValidationCopy(
      { validity: { valueMissing: true }, validationMessage: "Please fill out this field." },
      "Restaurant name is required."
    )).toBe("Restaurant name is required.");
    expect(formValidationCopy(
      { validity: { valueMissing: true }, validationMessage: "Please fill out this field." },
      "Dish name is required."
    )).toBe("Dish name is required.");
    expect(formValidationCopy(
      { validity: { valueMissing: false, typeMismatch: true }, validationMessage: "Please enter a URL." },
      "Restaurant name is required."
    )).toBe("Please enter a URL.");
  });

  it("explains Map pins when a Maps link exists but has no coordinates", () => {
    expect(mapPinStatusHint({ placeCount: 3, pinCount: 0, unpinnedLinkCount: 2 })).toBe(
      "2 places have short Maps links without a map position. Edit a place and paste its full Google Maps link to add a pin."
    );
    expect(mapPinStatusHint({ placeCount: 1, pinCount: 0, unpinnedLinkCount: 1 })).toBe(
      "1 place has a short Maps link without a map position. Edit the place and paste its full Google Maps link to add a pin."
    );
    expect(mapPinStatusHint({ placeCount: 3, pinCount: 2, unpinnedLinkCount: 1 })).toBe(
      "2 on map · 1 needs a full Google Maps link"
    );
    expect(mapPinStatusHint({ placeCount: 0, pinCount: 0, unpinnedLinkCount: 0 })).toBe(
      "No places with map coordinates yet. Add a Google Maps link when editing a restaurant."
    );
  });

  it("cleans up only newly prepared resources when commit fails", async () => {
    const cleaned = [];
    await expect(
      runCompensated(
        async () => "new-upload.jpg",
        async () => { throw new Error("database failed"); },
        async (path) => cleaned.push(path)
      )
    ).rejects.toThrow("database failed");
    expect(cleaned).toEqual(["new-upload.jpg"]);
  });

  it("normalizes and labels dish verdict tags (Must order / Solid / Skip)", () => {
    expect(DISH_VERDICTS.map((v) => v.value)).toEqual(["must_order", "solid", "skip"]);
    expect(normalizeDishVerdict("Must Order")).toBe("must_order");
    expect(normalizeDishVerdict("must-order")).toBe("must_order");
    expect(normalizeDishVerdict("SOLID")).toBe("solid");
    expect(normalizeDishVerdict(" skip ")).toBe("skip");
    expect(normalizeDishVerdict("unknown")).toBe("");
    expect(dishVerdictLabel("must_order")).toBe("Must order");
    expect(dishVerdictLabel("solid")).toBe("Solid");
    expect(dishVerdictLabel("skip")).toBe("Skip");
    expect(dishVerdictLabel("")).toBe("");
  });
});
