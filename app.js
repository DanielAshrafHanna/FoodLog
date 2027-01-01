import { activeDishLikes, applyDishLike, importedDishLikeNames, likeInitials } from './lib/dish-likes.js';
import { createGoogleSignInController } from './lib/google-auth.js';
import { buildLookupCatalog, canonicalLookupValue, exactLookupEntry, lookupKey, normalizeImportedLookups, sameLookupValue, searchLookupCatalog } from './lib/lookup-catalog.js';
import { bindOwnReviewPress, updateOwnReviewTrash } from './lib/review-actions.js';
import { afterOverlayExit, applyMenuTransformOrigin, bindOverlayMotion, prepareOverlayOpen } from './lib/overlay-motion.js';
import {
  bindFabSheetLifecycle,
  canReturnFabSheet,
  clearFabSheetMotion,
  prepareFabSheetClose,
  startFabSheetOpen,
  supportsDiscreteSheetReturn
} from './lib/trigger-motion.js';
import { bindSheetSwipe } from './lib/sheet-swipe.js';
import { animateTabIndicator, bindSegmentedPill, scrubTabIndicator } from './lib/segmented-pill.js';
import {
  animateBookmarkPop,
  animateChipPop,
  animateCountBump,
  animateDetailSheetEntrance,
  animateFeedTransition,
  animateHeartPop,
  animateMorphPill,
  animateStarTick,
  bindToastSwipe,
  cancelMorphPill,
  mapSwipeContentOffset
} from './lib/micro-motion.js';
import { isHapticsEnabled, setHapticsEnabled, triggerHaptic } from './lib/haptics.js';
import { galleryPhotos, mountGallery, mountDishCarousels, syncDishCarouselPosition, commitQueuedPhoto, photoAttribution } from './lib/photo-gallery.js';
import { buildPhotoLibrary, filterPhotoLibrary, groupLibraryByDish, photoLibraryCounts } from './lib/photo-library.js';
import {
  readPendingOperations,
  removePendingOperation,
  retryTransient,
  safeStorageWrite,
  upsertPendingOperation,
  withTimeout
} from './lib/reliable-sync.js';
import {
  DISH_VERDICTS,
  FOODLOG_OWNER_EMAIL,
  RESTAURANT_PRICE_BANDS,
  activeRecords,
  isActiveRecord,
  canManageContribution,
  createDebouncedIdRefresh,
  dishVerdictLabel,
  findSimilarDishes,
  findSimilarLookupValues,
  findRestaurantDuplicates,
  findSimilarRestaurants,
  formatReleaseLabel,
  formValidationCopy,
  mapPinStatusHint,
  dishReviewDraftKey,
  normalizeDishVerdict,
  orderReviewsForViewer,
  parseDishReviewDraft,
  parseGoogleMapsUrl,
  mergePendingRestaurants,
  normalizeLookupValue,
  recoverExpiredSession,
  restaurantIdFromRealtimeChange,
  restaurantIsFastFood,
  restaurantIsOrderIn,
  restaurantNeedsDetails,
  restaurantOrderChannels,
  restaurantOrderedBy,
  restaurantPriceLabel,
  restaurantSection,
  restaurantVisitStatus,
  restoreRecord,
  trashRecord,
  shouldShowOwnerRelease,
  validateImportPayload
} from "./lib/foodlog-core.js";
import {
  ORDER_CHANNEL_KINDS,
  detectOrderChannelKind,
  highlightedOrderDish,
  journalSectionLabel,
  normalizeJournalSection,
  normalizeOrderChannels,
  orderChannelActionLabel,
  orderChannelDisplayName,
  orderChannelHref,
  orderChannelShortLabel,
  validateOrderChannelInput
} from "./lib/order-channels.js";
import {
  ORIGINAL_MAX_DIMENSION,
  ORIGINAL_QUALITY,
  THUMB_MAX_DIMENSION,
  THUMB_QUALITY,
  compressImage as compressStoredImage,
  displayPhotoSrc,
  isDuplicateObjectError,
  isMissingColumnError,
  mapPool,
  preparePhotoVariants,
  photoSrcSet,
  reservedPhotoPath,
  siblingThumbPath
} from "./lib/photo-delivery.js";
import {
  browseQueryValues,
  browseSnapshot,
  compareBrowseRestaurants,
  createBrowseOrder,
  createNavigationController,
  detailOffscreenX,
  detailSwipeProgress,
  detailSwipeSettleDuration,
  detailUnderlayPresentation,
  hasOAuthParams,
  paintWithTransition,
  prefersReducedMotion,
  recentSwipeVelocity,
  resolveBrowseSelection,
  shouldPushBrowseSnapshot,
  writeBrowseQuery
} from "./lib/navigation.js";
import { createDetailViewStore, reconcileDetailMarkup, updateDishGrid } from './lib/detail-view.js';
import {
  coverTone,
  featuredReview,
  mixedLayout, orderForMixedFeed, paintFingerprint, reconcileKeyedChildren, restaurantDetailFingerprint, restaurantFilterFingerprint, restaurantRowFingerprint } from "./lib/render-list.js";
import { additionalLocations, restaurantLocations, safeMapsLink } from "./lib/restaurant-locations.js";
import { createCaptureChoiceSheet, phoneChoiceLayout } from "./lib/capture-choice-sheet.js";
import { createIndexedDbPhotoStore, createMemoryPhotoStore, createPhotoWriteCoordinator, retainPhotoFile, queuedPhotoRecord } from "./lib/photo-queue.js";
import { mergeRefreshOptions } from "./lib/remote-refresh.js";
import { anchorPosition, createFilterBar } from "./lib/filter-bar.js";

bindOverlayMotion();

const STORAGE_KEY = "plate-log-data-v1";
const CLOUD_CACHE_KEY = "plate-log-cloud-cache-v1";
const TRASH_STORAGE_KEY = "foodlog-trash-v1";
const ACTIVITY_STORAGE_KEY = "foodlog-activity-v1";
const PLAYLIST_STORAGE_KEY = "foodlog-playlists-v1";
const CLOUD_PLAYLIST_CACHE_KEY = "foodlog-cloud-playlists-v1";
const PHOTO_BUCKET = "plate-photos";
const PRODUCTION_URL = "https://food.danyhanna.uk";
// Exact origins allowed to use the production database. A preview needs Dany's
// approval, a full origin (never a wildcard) and removal once it is released.
const PRODUCTION_DATA_ORIGINS = [PRODUCTION_URL];
const PRODUCTION_PROJECT_REF = "lmkkmzpwsdhlpjugrwjr";
const SUPERUSER_EMAIL = FOODLOG_OWNER_EMAIL;
const FILTER_PREFS_KEY = "plate-log-filters-v1";
const SYNC_PANEL_OPEN_KEY = "plate-log-sync-open-v1";
function captureDraftKey(base) {
  return canUseSupabase ? base + ":editor:" + (state.session?.user?.id ?? "guest") : base;
}
function restaurantDraftKey() { return captureDraftKey("foodlog-restaurant-capture-draft-v1"); }
const DISH_DRAFT_PREFIX = "foodlog-dish-capture-draft-v1:";
const SHARED_CAPTURE_KEY = "foodlog-shared-restaurant-capture-v1";
const RECENT_CAPTURE_CHOICES_KEY = "foodlog-recent-capture-choices-v1";
const PENDING_OPERATIONS_KEY = "foodlog-pending-operations-v1";
const PHOTO_QUEUE_STEP_TIMEOUT_MS = 45_000;
const ACCESS_CHECK_TIMEOUT_MS = 12_000;
const REMOTE_LOAD_TIMEOUT_MS = 15_000;
const ACCESS_RECHECK_INTERVAL_MS = 30_000;

function readReleaseMetadata() {
  return {
    channel: document.querySelector('meta[name="foodlog-release-channel"]')?.content?.trim() || "",
    buildId: document.querySelector('meta[name="plate-log-build"]')?.content?.trim() || "",
    builtAt: document.querySelector('meta[name="foodlog-built-at"]')?.content?.trim() || ""
  };
}

function getAuthRedirectUrl() {
  return window.location.origin;
}

function parsePeopleList(value) {
  if (!value) return [];
  return String(value)
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
}

function recentCaptureChoices() {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_CAPTURE_CHOICES_KEY) ?? "{}");
    return {
      location: Array.isArray(parsed.location) ? parsed.location : [],
      cuisine: Array.isArray(parsed.cuisine) ? parsed.cuisine : []
    };
  } catch {
    return { location: [], cuisine: [] };
  }
}

function recordRecentCaptureChoice(key, value) {
  const normalized = String(value ?? "").trim();
  if (!normalized || !["location", "cuisine"].includes(key)) return;
  const recent = recentCaptureChoices();
  recent[key] = [
    normalized,
    ...recent[key].filter((item) => item.toLowerCase() !== normalized.toLowerCase())
  ].slice(0, 5);
  localStorage.setItem(RECENT_CAPTURE_CHOICES_KEY, JSON.stringify(recent));
}

function editorEmail() {
  return state.session?.user?.email?.toLowerCase() ?? "";
}

function emailLocalPart(email) {
  const value = String(email ?? "").trim().toLowerCase();
  const at = value.indexOf("@");
  return at > 0 ? value.slice(0, at) : value;
}

function looksLikeEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value ?? "").trim());
}

function editorDisplayName() {
  if (!state.session?.user) return "";
  const { displayName, email } = sessionIdentity(state.session);
  return displayName.trim() || emailLocalPart(email);
}

function resolveUpdatedByLabel(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  if (!looksLikeEmail(raw)) return raw;
  const mapped = state.editorDisplayNames[raw.toLowerCase()];
  if (mapped) return mapped;
  return emailLocalPart(raw);
}

// No saved key means "Auto": the inline boot script in index.html follows the device.
const THEME_STORAGE_KEY = "plate-log-theme";
const systemDarkQuery = window.matchMedia?.("(prefers-color-scheme: dark)") ?? null;

function themePreference() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_STORAGE_KEY); } catch { /* storage unavailable */ }
  return saved === "dark" || saved === "light" ? saved : "system";
}

function syncThemeColor() {
  const isDark = document.documentElement.classList.contains("dark-theme");
  document.documentElement.style.colorScheme = isDark ? "dark" : "light";
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (!themeMeta) return;
  const viewerOpen = Boolean(
    document.querySelector("#sharedGallery")?.open
    || document.querySelector("#photoLightbox")?.open
  );
  themeMeta.setAttribute("content", viewerOpen ? "#0b0a09" : isDark ? "#141513" : "#F8F7F4");
}

function applyThemePreference(preference = themePreference()) {
  const isDark = preference === "system" ? Boolean(systemDarkQuery?.matches) : preference === "dark";
  document.documentElement.classList.toggle("dark-theme", isDark);
  syncThemeColor();
  updateThemeControl();
  void googleAuth?.refreshButtons?.();
}

function setThemePreference(preference) {
  try {
    if (preference === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch { /* the choice still applies for this session */ }
  applyThemePreference(preference);
}

systemDarkQuery?.addEventListener?.("change", () => {
  if (themePreference() === "system") applyThemePreference("system");
});

function updateThemeControl() {
  const preference = themePreference();
  document.querySelectorAll("[data-theme-choice]").forEach((choice) => {
    const checked = String(choice.dataset.themeChoice === preference);
    if (choice.getAttribute("aria-checked") !== checked) choice.setAttribute("aria-checked", checked);
  });
}

function closeAccountMenu() {
  if (!els?.accountMenu) return;
  try {
    if (els.accountMenu.matches(":popover-open")) els.accountMenu.hidePopover();
  } catch {
    els.accountMenu.hidden = true;
    els.accountMenuButton?.setAttribute("aria-expanded", "false");
  }
}

const seedData = [
  {
    id: crypto.randomUUID(),
    name: "Silkroad",
    location: "Maadi",
    cuisine: "Chinese",
    price: "$$",
    ratings: [
      { email: "dany", name: "Dany", rating: 4.5, updatedAt: Date.now() - 1000 * 60 * 60 * 12 },
      { email: "mina", name: "Mina", rating: 5, updatedAt: Date.now() - 1000 * 60 * 60 * 11 }
    ],
    maps: "https://maps.app.goo.gl/",
    notes: "Reliable comfort order. Great for noodles and tofu skins.",
    visited: ["Dany", "Mina"],
    playlists: ["Favorites", "Date night"],
    updatedAt: Date.now() - 1000 * 60 * 60 * 12,
    photos: [],
    dishes: [
      { id: crypto.randomUUID(), name: "Liang pi", rating: 5, likedBy: ["Dany", "Mina"], notes: "Cold, chewy, sharp sauce.", photo: "", photoPath: "" },
      { id: crypto.randomUUID(), name: "Tofu skins", rating: 5, likedBy: ["Dany", "Mina"], notes: "Repeat order.", photo: "", photoPath: "" },
      { id: crypto.randomUUID(), name: "Wide fried noodle", rating: 5, likedBy: ["Dany"], notes: "Best texture.", photo: "", photoPath: "" }
    ]
  },
  {
    id: crypto.randomUUID(),
    name: "Gaya",
    location: "Maadi",
    cuisine: "Korean",
    price: "$$$",
    ratings: [
      { email: "dany", name: "Dany", rating: 4, updatedAt: Date.now() - 1000 * 60 * 60 * 30 }
    ],
    maps: "",
    notes: "Good for groups.",
    visited: ["Dany", "Mina", "Paul"],
    playlists: ["Date night"],
    updatedAt: Date.now() - 1000 * 60 * 60 * 30,
    photos: [],
    dishes: [{ id: crypto.randomUUID(), name: "Bibimbap", ratings: [{ email: "you", name: "You", rating: 4, notes: "", updatedAt: Date.now() }], likedBy: ["Mina"], photo: "", photoPath: "" }]
  },
  {
    id: crypto.randomUUID(),
    name: "Hailong",
    location: "Madenet Nasr",
    cuisine: "Chinese",
    price: "$$",
    ratings: [],
    playlists: [],
    maps: "https://maps.app.goo.gl/",
    notes: "Waitress: Engy.",
    visited: ["Dany", "Mina"],
    updatedAt: Date.now() - 1000 * 60 * 7,
    photos: [],
    dishes: [{ id: crypto.randomUUID(), name: "Hand pulled noodles", ratings: [{ email: "you", name: "You", rating: 5, notes: "Worth crossing town for.", updatedAt: Date.now() }], likedBy: ["Dany"], photo: "", photoPath: "" }]
  }
];

const config = window.PLATE_LOG_CONFIG ?? {};
const pointsAtProduction = String(config.supabaseUrl ?? "").includes(PRODUCTION_PROJECT_REF);
const productionConfigBlocked = pointsAtProduction && !PRODUCTION_DATA_ORIGINS.includes(window.location.origin);
const canUseSupabase = Boolean(
  config.supabaseUrl &&
  config.supabasePublishableKey &&
  window.supabase &&
  !productionConfigBlocked
);
if (productionConfigBlocked) {
  console.error("FoodLog blocked production Supabase credentials outside the production origin.");
}
const client = canUseSupabase
  ? window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey, {
      auth: {
        detectSessionInUrl: true,
        flowType: "pkce",
        persistSession: true,
        autoRefreshToken: true,
        storage: window.localStorage
      }
    })
  : null;

const googleAuth = canUseSupabase && config.googleClientId
  ? createGoogleSignInController({
      clientId: config.googleClientId,
      onCredential: ({ token, nonce }) => handleGoogleIdToken(token, nonce),
      getTheme: () => (document.documentElement.classList.contains("dark-theme") ? "dark" : "light")
    })
  : null;

function authParamsFromUrl(url = new URL(window.location.href)) {
  const hashParams = new URLSearchParams(url.hash.replace(/^#/, ""));
  const get = (key) => url.searchParams.get(key) || hashParams.get(key);
  return {
    code: get("code"),
    error: get("error"),
    errorCode: get("error_code"),
    errorDescription: get("error_description"),
    hashParams
  };
}

function decodeAuthError(value) {
  if (!value) return "";
  return decodeURIComponent(String(value).replace(/\+/g, " "));
}

function friendlyAuthError(error, errorCode) {
  const code = errorCode || "";
  const text = decodeAuthError(error) || decodeAuthError(errorCode) || String(error || "");

  if (code === "signup_disabled" || text.toLowerCase().includes("signup")) {
    return "New Google sign-ins are turned off in Supabase. Enable “Allow new users to sign up” under Authentication → Sign In / Providers (friends still need your approval to edit).";
  }

  if (code === "access_denied") {
    return text || "Google sign-in was cancelled.";
  }

  return text || "Google sign-in failed.";
}

function friendlySessionError(error) {
  const msg = error?.message || String(error || "");

  if (msg.includes("code verifier") || msg.includes("code_verifier")) {
    return "Finish sign-in in the browser where you started. Request a new confirmation email or try Google again here.";
  }

  if (
    msg.toLowerCase().includes("invalid grant") ||
    msg.toLowerCase().includes("already been used") ||
    msg.toLowerCase().includes("auth code")
  ) {
    return "This sign-in link expired. Request a new confirmation email or try Google again.";
  }

  if (msg.toLowerCase().includes("timed out")) {
    return msg;
  }

  return msg || "Could not finish sign-in. Try again.";
}

function readAuthCallbackFromUrl() {
  const { error, errorCode, errorDescription } = authParamsFromUrl();

  // Only treat real OAuth errors as failures — ?code=... is a successful redirect, not an error.
  if (!error && !errorDescription) {
    return { error: null, errorCode: null };
  }

  return {
    error: friendlyAuthError(errorDescription || error, errorCode),
    errorCode
  };
}

function hasOAuthCallbackInUrl() {
  const url = new URL(window.location.href);
  const { code, error, errorDescription } = authParamsFromUrl(url);
  return Boolean(code || error || errorDescription || url.hash.includes("access_token"));
}

function stripAuthParamsFromUrl() {
  const url = new URL(window.location.href);
  const { code, error, errorDescription } = authParamsFromUrl(url);
  const hadAuthParams =
    Boolean(code || error || errorDescription) ||
    url.hash.includes("access_token") ||
    url.hash.includes("error=");

  if (!hadAuthParams) return;

  url.searchParams.delete("code");
  url.searchParams.delete("error");
  url.searchParams.delete("error_code");
  url.searchParams.delete("error_description");
  if (
    url.hash.includes("access_token") ||
    url.hash.includes("error=") ||
    url.hash.includes("error_code=")
  ) {
    url.hash = "";
  }
  window.history.replaceState(preservedBrowseHistoryState(), document.title, url.pathname + url.search + url.hash);
}

function captureSharedRestaurantFromUrl() {
  const url = new URL(window.location.href);
  if (url.searchParams.get("capture") !== "restaurant") return;
  const title = url.searchParams.get("shared_title") ?? "";
  const text = url.searchParams.get("shared_text") ?? "";
  const sharedUrl = url.searchParams.get("shared_url") ?? "";
  const combined = [sharedUrl, text].join(" ");
  const maps = combined.match(/https:\/\/(?:maps\.app\.goo\.gl|goo\.gl|(?:www\.|maps\.)?google\.com\/maps)\/?\S*/i)?.[0] ?? "";
  const name = /google maps/i.test(title) ? "" : title.trim();
  sessionStorage.setItem(SHARED_CAPTURE_KEY, JSON.stringify({ name, maps }));
  ["capture", "shared_title", "shared_text", "shared_url"].forEach((key) => {
    url.searchParams.delete(key);
  });
  window.history.replaceState(preservedBrowseHistoryState(), document.title, url.pathname + url.search + url.hash);
}

function pendingSharedRestaurant() {
  try {
    const value = JSON.parse(sessionStorage.getItem(SHARED_CAPTURE_KEY) ?? "null");
    return value && typeof value === "object" ? value : null;
  } catch {
    sessionStorage.removeItem(SHARED_CAPTURE_KEY);
    return null;
  }
}

function maybeOpenSharedRestaurant() {
  const shared = pendingSharedRestaurant();
  if (!shared || els.restaurantModal.open) return;
  if (canUseSupabase && (!state.session || !state.canEdit)) return;
  openRestaurantModal(null, shared);
  sessionStorage.removeItem(SHARED_CAPTURE_KEY);
}

captureSharedRestaurantFromUrl();

const initialData = loadLocalData();
const state = {
  data: initialData,
  selectedId: null,
  editingRestaurantId: null,
  restaurantFormVisited: [],
  restaurantFormOrderedBy: [],
  restaurantFormPlaylists: [],
  restaurantBookmarkTouched: false,
  editingDishId: null,
  dishEditorContext: null,
  sort: "recent",
  pendingPhoto: "",
  pendingPhotoFile: null,
  session: null,
  remoteReady: false,
  canEdit: false,
  loading: canUseSupabase && initialData.length === 0,
  authResolved: !canUseSupabase,
  accessResolved: !canUseSupabase,
  syncError: null,
  accessError: null,
  cacheError: null,
  lastSyncedAt: null,
  lastAccessCheckedAt: null,
  refreshing: false,
  approvedUsers: [],
  pendingApprovals: [],
  checkingAccess: false,
  lookupCatalog: readLookupCatalogCache(),
  lookupRegistryReady: false,
  additionalLocationsReady: null,
  dishVerdictReady: null,
  orderInReady: null,
  lookupLocations: [],
  lookupCuisines: [],
  lookupPlaylists: readLocalCollection(canUseSupabase ? CLOUD_PLAYLIST_CACHE_KEY : PLAYLIST_STORAGE_KEY).filter(name => typeof name === "string" && name.trim()),
  playlistCatalogReady: !canUseSupabase,
  editorDisplayNames: {},
  section: "dine_in",
  dineInSurface: "places",
  panelView: "list",
  activeSurface: "places",
  desktopLayout: (() => {
    try {
      return localStorage.getItem("plate-log-desktop-layout-v1") === "split" ? "split" : "grid";
    } catch {
      return "grid";
    }
  })(),
  mobileLayout: (() => {
    try {
      return localStorage.getItem("plate-log-mobile-layout-v1") === "list" ? "list" : "grid";
    } catch {
      return "grid";
    }
  })(),
  desktopDetailOpen: false,
  mobileDetailOpen: false,
  playlistFilter: "all",
  visitFilter: "all",
  wantToGoFilter: false,
  fastFoodFilter: false,
  needsDetailsFilter: false,
  managingPlaylistName: null,
  trashItems: [],
  localTrash: loadLocalTrash(),
  localActivity: loadLocalActivity(),
  pendingImport: null,
  restaurantDuplicateMatches: [],
  dishDuplicateMatches: [],
  mapsResolution: null,
  mapsResolutionRequest: 0,
  mapsResolutionValue: "",
  originalDishPhoto: "",
  lastSavedRestaurantId: null,
  submitting: new Set(),
  dataVersion: 0,
  thumbColumnsReady: null
};

let initialLoadDone = false;
let mapInstance = null;
let leafletLoadPromise = null;
let leafletReady = Boolean(window.L);
let leafletAttempt = 0;
let authBootDone = false;
let remoteLoadInFlight = false;
let remoteLoadPromise = null;
let remoteReloadQueued = null;
let remoteReloadPromise = null;
let resolveRemoteReload = null;
let remoteLoadGeneration = 0;
let optionalLikesController = null;
let refreshAccessGeneration = 0;
let realtimeChannel = null;
let applyingHistory = false;
let pendingPopstateNavigation = null;
let historyClosingDetail = false;
let lastPaintFingerprint = {};
let browseSelectionChanged = false;
let filterBar = null;
const browseOrder = createBrowseOrder();
const detailViews = createDetailViewStore(() => els.detailPanel);
const detailNavigation = createNavigationController({
  captureView: () => detailViews.capture(),
  cancelPending: () => { clearDetailSwipeTimers(); clearOpeningCover(); applyingHistory = false; }
});
let lastMapFitQuery = null;
let mapMarkerById = new Map();
let photoQueueStore = typeof indexedDB === "undefined" ? createMemoryPhotoStore() : createIndexedDbPhotoStore();
let toastTimer = null;
let reviewActionContext = null;
let restaurantReviewBaseVersion = null;
let toastCleanupTimer = null;
let searchDebounceTimer = null;
let recentSearches = [];
let playlistLongPressTimer = null;
let suppressedPlaylistChip = null;
let playlistLongPressOrigin = null;
let detailDesktopAnimation = null;
let detailResizeFrame = 0;
let restaurantLongPressTimer = null;
let suppressedRestaurantRow = null;
let restaurantLongPressOrigin = null;
let placeActionRestaurantId = null;
let placeActionReturnFocus = null;
let placeActionFocusFrame = 0;
let dishActionDishId = null;
let dishActionReturnFocus = null;
let dishActionFocusFrame = 0;
let dishLongPressTimer = null;
let dishLongPressOrigin = null;
let dishReviewsDishId = null;
let dishReviewsReturnFocus = null;
let dishReviewDishId = null;
let restaurantRatingRestaurantId = null;
let mobileListScrollY = 0;
let detailSwipeGesture = null;
// Read viewport geometry on resize, not after gesture-class/style writes.
let lastLayoutWidth = window.innerWidth;
let detailSwipeSettleTimer = 0;
let detailSwipeClickTimer = 0;
let pendingDetailOpenAnimation = false;
let pendingDetailOpenX = null;
let detailCarouselTouchActive = false;
let pendingDetailRender = false;
let suppressDetailPanelClick = false;
let detailCloseCommitted = false;
let detailRecentlyClosedUntil = 0;
let restoringBrowseScroll = false;
let restoringBrowseScrollFrame = 0;
let pendingRestaurantOpen = null;
let closingRestaurantTap = null;
let handledClosingTap = null;
let duplicateWarningTimer = null;
let duplicateWarningSignature = "";
let dishDuplicateWarningTimer = null;
let dishDuplicateWarningSignature = "";
const dirtyForms = new Set();
const RESTAURANT_LONG_PRESS_MS = 520;
const RESTAURANT_LONG_PRESS_MOVE_PX = 10;
const DETAIL_SWIPE_AXIS_PX = 10;
const DETAIL_SWIPE_VELOCITY_PX_MS = 0.42;
const DETAIL_SWIPE_SETTLE_MS = 180;
const DETAIL_POST_CLOSE_TAP_WINDOW_MS = 450;
const DETAIL_SWIPE_HINT_KEY = "foodlog-detail-swipe-hint-seen-v1";
const DETAIL_SECTIONS = ["dishes", "reviews", "photos"];
const PHOTO_LIBRARY_FILTERS = ["all", "place", "dish"];
const DETAIL_BACK_EDGE_PX = 24;
const DETAIL_SECTION_TRAVEL_PX = 24;
const LEAFLET_CSS_URL = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
const LEAFLET_JS_URL = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
const LEAFLET_CSS_INTEGRITY = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=";
const LEAFLET_JS_INTEGRITY = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=";

function readLocalCollection(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadLocalTrash() {
  return readLocalCollection(TRASH_STORAGE_KEY);
}

function loadLocalActivity() {
  return readLocalCollection(ACTIVITY_STORAGE_KEY);
}

function saveLocalTrash() {
  localStorage.setItem(TRASH_STORAGE_KEY, JSON.stringify(state.localTrash));
}

function recordLocalActivity(action, entityType, entityId, details = {}) {
  state.localActivity.unshift({
    id: crypto.randomUUID(),
    action,
    entityType,
    entityId: String(entityId ?? ""),
    actor: currentRaterIdentity().email,
    details,
    createdAt: new Date().toISOString()
  });
  localStorage.setItem(ACTIVITY_STORAGE_KEY, JSON.stringify(state.localActivity.slice(0, 1000)));
}

function setFormPending(form, pending, message = "", { error = Boolean(message) && !pending } = {}) {
  if (!form) return;
  form.setAttribute("aria-busy", String(pending));
  form.querySelectorAll('button[type="submit"], button[data-request-action]').forEach((button) => {
    button.disabled = pending;
  });
  let status = form.querySelector(".form-status");
  if (!status) {
    status = document.createElement("p");
    status.className = "form-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    form.append(status);
  }
  status.textContent = message;
  status.classList.toggle("form-status--error", Boolean(message) && !pending && error);
  status.hidden = !message;
}

async function withSubmission(key, form, task) {
  if (state.submitting.has(key)) return null;
  state.submitting.add(key);
  const lockedControls = ['restaurant', 'dish', 'dish-details', 'dish-review', 'playlist-create'].includes(key)
    ? [...form.querySelectorAll('input,button,select,textarea')].map(control => [control, control.disabled]) : [];
  lockedControls.forEach(([control]) => { control.disabled = true; });
  setFormPending(form, true, "Saving…");
  let completionMessage = "";
  let completionError = false;
  try {
    return await task();
  } catch (error) {
    completionMessage = error?.message || "Could not save. Your draft is still here.";
    completionError = true;
    throw error;
  } finally {
    state.submitting.delete(key);
    setFormPending(form, false, completionMessage, { error: completionError });
    lockedControls.forEach(([control, disabled]) => { control.disabled = disabled; });
  }
}

const els = {
  restaurantList: document.querySelector("#restaurantList"),
  detailPanel: document.querySelector("#detailPanel"),
  guestAccess: document.querySelector('#guestAccess'),
  quickAddButton: document.querySelector("#quickAddButton"),
  mobileFloatingDock: document.querySelector("#mobileFloatingDock"),
  mobileDockNav: document.querySelector("#mobileDockNav"),
  mobileDockFeedButton: document.querySelector("#mobileDockFeedButton"),
  mobileDockSavedButton: document.querySelector("#mobileDockSavedButton"),
  mobileDockSavedCount: document.querySelector("#mobileDockSavedCount"),
  dockAddButton: document.querySelector("#dockAddButton"),
  detailFab: document.querySelector("#detailFab"),
  detailFabIcon: document.querySelector("#detailFabIcon"),
  detailFabLabel: document.querySelector("#detailFabLabel"),
  quickCardPhotoInput: document.querySelector("#quickCardPhotoInput"),
  needsDetailsFilter: document.querySelector("#needsDetailsFilter"),
  appliedFilters: document.querySelector("#appliedFilters"),
  visitFilter: document.querySelector("#visitFilter"),
  wantToGoFilterButton: document.querySelector("#wantToGoFilterButton"),
  searchInput: document.querySelector("#searchInput"),
  searchClearButton: document.querySelector("#searchClearButton"),
  locationFilter: document.querySelector("#locationFilter"),
  cuisineFilter: document.querySelector("#cuisineFilter"),
  priceFilter: document.querySelector("#priceFilter"),
  ratingFilter: document.querySelector("#ratingFilter"),
  playlistSwitcher: document.querySelector("#playlistSwitcher"),
  playlistFilterHint: document.querySelector("#playlistFilterHint"),
  mobileBrowseCount: document.querySelector("#mobileBrowseCount"),
  mobileSortButton: document.querySelector("#mobileSortButton"),
  mobileSortLabel: document.querySelector("#mobileSortLabel"),
  playlistShowAllButton: document.querySelector("#playlistShowAllButton"),
  playlistBarTip: document.querySelector("#playlistBarTip"),
  playlistManageButton: document.querySelector("#playlistManageButton"),
  createPlaylistButton: document.querySelector("#createPlaylistButton"),
  playlistCreateModal: document.querySelector("#playlistCreateModal"),
  playlistCreateForm: document.querySelector("#playlistCreateForm"),
  playlistCreateInput: document.querySelector("#playlistCreateInput"),
  playlistManageModal: document.querySelector("#playlistManageModal"),
  playlistManageForm: document.querySelector("#playlistManageForm"),
  playlistManageTitle: document.querySelector("#playlistManageTitle"),
  playlistRenameInput: document.querySelector("#playlistRenameInput"),
  playlistManageNote: document.querySelector("#playlistManageNote"),
  deletePlaylistButton: document.querySelector("#deletePlaylistButton"),
  closePlaylistManageModal: document.querySelector("#closePlaylistManageModal"),
  syncPanel: document.querySelector("#syncPanel"),
  syncPanelToggle: document.querySelector("#syncPanelToggle"),
  syncPanelBody: document.querySelector("#syncPanelBody"),
  syncStatus: document.querySelector("#syncStatus"),
  syncDetail: document.querySelector("#syncDetail"),
  ownerActions: document.querySelector("#ownerActions"),
  googleSignInButton: document.querySelector("#googleSignInButton"),
  authDivider: document.querySelector("#authDivider"),
  authForm: document.querySelector("#authForm"),
  emailInput: document.querySelector("#emailInput"),
  passwordInput: document.querySelector("#passwordInput"),
  signOutButton: document.querySelector("#signOutButton"),
  restaurantModal: document.querySelector("#restaurantModal"),
  restaurantForm: document.querySelector("#restaurantForm"),
  modalEyebrow: document.querySelector("#modalEyebrow"),
  modalTitle: document.querySelector("#modalTitle"),
  nameInput: document.querySelector("#nameInput"),
  restaurantDuplicateWarning: document.querySelector("#restaurantDuplicateWarning"),
  restaurantDuplicateList: document.querySelector("#restaurantDuplicateList"),
  restaurantDuplicateOverride: document.querySelector("#restaurantDuplicateOverride"),
  restaurantErrorSummary: document.querySelector("#restaurantErrorSummary"),
  restaurantDraftStatus: document.querySelector("#restaurantDraftStatus"),
  restaurantIntentFieldset: document.querySelector("#restaurantIntentFieldset"),
  visitDetails: document.querySelector("#visitDetails"),
  restaurantDangerDetails: document.querySelector("#restaurantDangerDetails"),
  restaurantWantToGo: document.querySelector("#restaurantWantToGo"),
  restaurantEditorBody: document.querySelector("#restaurantEditorBody"),
  restaurantModalActions: document.querySelector("#restaurantModalActions"),
  discardRestaurantDraft: document.querySelector("#discardRestaurantDraft"),
  saveRestaurantButton: document.querySelector("#saveRestaurantButton"),
  locationSelect: document.querySelector("#locationSelect"),
  locationInput: document.querySelector("#locationInput"),
  cuisineSelect: document.querySelector("#cuisineSelect"),
  cuisineInput: document.querySelector("#cuisineInput"),
  playlistPicker: document.querySelector("#playlistPicker"),
  playlistInput: document.querySelector("#playlistInput"),
  priceInput: document.querySelector("#priceInput"),
  ratingInput: document.querySelector("#ratingInput"),
  restaurantReviewInput: document.querySelector("#restaurantReviewInput"),
  restaurantReviewDisclosure: document.querySelector("#restaurantReviewDisclosure"),
  restaurantReviewSummary: document.querySelector("#restaurantReviewSummary"),
  mapsInput: document.querySelector("#mapsInput"),
  retryMapsButton: document.querySelector("#retryMapsButton"),
  mapsResolveStatus: document.querySelector("#mapsResolveStatus"),
  mapsResolvePreview: document.querySelector("#mapsResolvePreview"),
  notesInput: document.querySelector("#notesInput"),
  mobileSignInButton: document.querySelector("#mobileSignInButton"),
  dishModal: document.querySelector("#dishModal"),
  dishForm: document.querySelector("#dishForm"),
  dishModalEyebrow: document.querySelector("#dishModalEyebrow"),
  dishModalTitle: document.querySelector("#dishModalTitle"),
  dishNameInput: document.querySelector("#dishNameInput"),
  dishErrorSummary: document.querySelector("#dishErrorSummary"),
  dishDraftStatus: document.querySelector("#dishDraftStatus"),
  dishDuplicateWarning: document.querySelector("#dishDuplicateWarning"),
  dishDuplicateList: document.querySelector("#dishDuplicateList"),
  dishDuplicateOverride: document.querySelector("#dishDuplicateOverride"),
  dishRatingInput: document.querySelector("#dishRatingInput"),
  dishVerdictInput: document.querySelector("#dishVerdictInput"),
  dishVerdictPicker: document.querySelector("#dishVerdictPicker"),
  dishDetailsVerdictInput: document.querySelector("#dishDetailsVerdictInput"),
  dishDetailsVerdictPicker: document.querySelector("#dishDetailsVerdictPicker"),
  dishLikedByInput: document.querySelector("#dishLikedByInput"),
  dishPhotoInput: document.querySelector("#dishPhotoInput"),
  dishCameraInput: document.querySelector("#dishCameraInput"),
  dishNotesInput: document.querySelector("#dishNotesInput"),
  photoPreview: document.querySelector("#photoPreview"),
  dishDangerDetails: document.querySelector("#dishDangerDetails"),
  discardDishDraft: document.querySelector("#discardDishDraft"),
  saveDishButton: document.querySelector("#saveDishButton"),
  saveDishAndAnotherButton: document.querySelector("#saveDishAndAnotherButton"),
  dishReviewModal: document.querySelector("#dishReviewModal"),
  dishReviewForm: document.querySelector("#dishReviewForm"),
  dishReviewEyebrow: document.querySelector("#dishReviewEyebrow"),
  dishReviewTitle: document.querySelector("#dishReviewTitle"),
  dishReviewIdentity: document.querySelector("#dishReviewIdentity"),
  dishReviewErrorSummary: document.querySelector("#dishReviewErrorSummary"),
  dishReviewRatingInput: document.querySelector("#dishReviewRatingInput"),
  dishReviewNotesInput: document.querySelector("#dishReviewNotesInput"),
  dishReviewDraftStatus: document.querySelector("#dishReviewDraftStatus"),
  discardDishReviewDraft: document.querySelector("#discardDishReviewDraft"),
  trashMyDishReview: document.querySelector("#trashMyDishReview"),
  restaurantRatingModal: document.querySelector("#restaurantRatingModal"),
  restaurantRatingForm: document.querySelector("#restaurantRatingForm"),
  restaurantRatingEyebrow: document.querySelector("#restaurantRatingEyebrow"),
  restaurantRatingTitle: document.querySelector("#restaurantRatingTitle"),
  restaurantRatingIdentity: document.querySelector("#restaurantRatingIdentity"),
  restaurantRatingErrorSummary: document.querySelector("#restaurantRatingErrorSummary"),
  restaurantRatingInput: document.querySelector("#restaurantRatingInput"),
  restaurantRatingNotesInput: document.querySelector("#restaurantRatingNotesInput"),
  trashMyRestaurantRating: document.querySelector("#trashMyRestaurantRating"),
  ownerReleaseBar: document.querySelector("#ownerReleaseBar"),
  ownerReleaseText: document.querySelector("#ownerReleaseText"),
  releaseDiagnostics: document.querySelector("#releaseDiagnostics"),
  settingsReleaseText: document.querySelector("#settingsReleaseText"),
  photoLightbox: document.querySelector("#photoLightbox"),
  lightboxImage: document.querySelector("#lightboxImage"),
  closePhotoLightbox: document.querySelector("#closePhotoLightbox"),
  importInput: document.querySelector("#importInput"),
  accountSignOutButton: document.querySelector("#accountSignOutButton"),
  accountMenuStatus: document.querySelector("#accountMenuStatus"),
  accountMenuButton: document.querySelector("#accountMenuButton"),
  accountMenu: document.querySelector("#accountMenu"),
  accountAvatar: document.querySelector("#accountAvatar"),
  accountMenuAvatar: document.querySelector("#accountMenuAvatar"),
  accountMenuIdentity: document.querySelector("#accountMenuIdentity"),
  accountTriggerStatus: document.querySelector("#accountTriggerStatus"),
  refreshLogButton: document.querySelector("#refreshLogButton"),
  refreshLogStatus: document.querySelector("#refreshLogStatus"),
  syncRetryButton: document.querySelector("#syncRetryButton"),
  adminPanel: document.querySelector("#adminPanel"),
  pendingList: document.querySelector("#pendingList"),
  approvedList: document.querySelector("#approvedList"),
  approveForm: document.querySelector("#approveForm"),
  approveEmail: document.querySelector("#approveEmail"),
  approveNote: document.querySelector("#approveNote"),
  addWaitingEmailButton: document.querySelector("#addWaitingEmailButton"),
  settingsButton: document.querySelector("#settingsButton"),
  settingsModal: document.querySelector("#settingsModal"),
  closeSettingsModal: document.querySelector("#closeSettingsModal"),
  hapticsToggle: document.querySelector("#hapticsToggle"),
  photoRecoveryPanel: document.querySelector("#photoRecoveryPanel"),
  photoRecoveryTitle: document.querySelector("#photoRecoveryTitle"),
  photoRecoveryDetail: document.querySelector("#photoRecoveryDetail"),
  discardQueuedPhotosButton: document.querySelector("#discardQueuedPhotosButton"),
  filterButton: document.querySelector("#filterButton"),
  desktopFilterButton: document.querySelector("#desktopFilterButton"),
  filterBadge: document.querySelector("#filterBadge"),
  browsePlaylistFilter: document.querySelector("#browsePlaylistFilter"),
  browseStatusFilter: document.querySelector("#browseStatusFilter"),
  browseStatusLabel: document.querySelector("#browseStatusLabel"),
  filterSheet: document.querySelector("#filterSheet"),
  closeFilterSheet: document.querySelector("#closeFilterSheet"),
  sortFilter: document.querySelector("#sortFilter"),
  clearFiltersButton: document.querySelector("#clearFiltersButton"),
  applyFiltersButton: document.querySelector("#applyFiltersButton"),
  trashButton: document.querySelector("#trashButton"),
  trashModal: document.querySelector("#trashModal"),
  closeTrashModal: document.querySelector("#closeTrashModal"),
  trashList: document.querySelector("#trashList"),
  importPreviewModal: document.querySelector("#importPreviewModal"),
  importPreviewBody: document.querySelector("#importPreviewBody"),
  closeImportPreviewModal: document.querySelector("#closeImportPreviewModal"),
  confirmImportButton: document.querySelector("#confirmImportButton"),
  placeActionSheet: document.querySelector("#placeActionSheet"),
  placeActionTitle: document.querySelector("#placeActionTitle"),
  placeActionWantToGo: document.querySelector("#placeActionWantToGo"),
  placeActionWantToGoLabel: document.querySelector("#placeActionWantToGoLabel"),
  placeActionMarkBeen: document.querySelector("#placeActionMarkBeen"),
  placeActionShare: document.querySelector("#placeActionShare"),
  placeActionEdit: document.querySelector("#placeActionEdit"),
  placeActionAddCover: document.querySelector("#placeActionAddCover"),
  placeActionUpdatedBy: document.querySelector("#placeActionUpdatedBy"),
  closePlaceActionSheet: document.querySelector("#closePlaceActionSheet"),
  dishActionSheet: document.querySelector("#dishActionSheet"),
  dishActionTitle: document.querySelector("#dishActionTitle"),
  dishActionTrashDish: document.querySelector("#dishActionTrashDish"),
  closeDishActionSheet: document.querySelector("#closeDishActionSheet"),
  restaurantReviewsSheet: document.querySelector("#restaurantReviewsSheet"),
  restaurantReviewsOverview: document.querySelector("#restaurantReviewsOverview"),
  restaurantReviewsSummary: document.querySelector("#restaurantReviewsSummary"),
  restaurantReviewsBody: document.querySelector("#restaurantReviewsBody"),
  dishReviewsSheet: document.querySelector("#dishReviewsSheet"),
  dishReviewsCard: document.querySelector("#dishReviewsCard"),
  dishSheetMiniHeader: document.querySelector("#dishSheetMiniHeader"),
  dishMiniTitle: document.querySelector("#dishMiniTitle"),
  dishMiniRating: document.querySelector("#dishMiniRating"),
  closeDishMiniHeader: document.querySelector("#closeDishMiniHeader"),
  dishDetailMoreButton: document.querySelector("#dishDetailMoreButton"),
  dishReviewsBody: document.querySelector("#dishReviewsBody"),
  dishDetailFooter: document.querySelector("#dishDetailFooter"),
  dishDetailSecondaryActions: document.querySelector("#dishDetailSecondaryActions"),
  closeDishReviewsSheet: document.querySelector("#closeDishReviewsSheet"),
  dishReviewsWriteButton: document.querySelector("#dishReviewsWriteButton"),
  ratingStarsRow: document.querySelector("#ratingStarsRow"),
  ratingReadout: document.querySelector("#ratingReadout"),
  ratingClear: document.querySelector("#ratingClear"),
  dishRatingStarsRow: document.querySelector("#dishRatingStarsRow"),
  dishRatingReadout: document.querySelector("#dishRatingReadout"),
  dishRatingClear: document.querySelector("#dishRatingClear"),
  dishReviewStarsRow: document.querySelector("#dishReviewStarsRow"),
  dishReviewRatingReadout: document.querySelector("#dishReviewRatingReadout"),
  dishReviewRatingClear: document.querySelector("#dishReviewRatingClear"),
  restaurantRatingStarsRow: document.querySelector("#restaurantRatingStarsRow"),
  restaurantRatingReadout: document.querySelector("#restaurantRatingReadout"),
  restaurantRatingClear: document.querySelector("#restaurantRatingClear"),
  toast: document.querySelector("#toast"),
  mapPanel: document.querySelector("#mapPanel"),
  listHeader: document.querySelector(".list-header"),
  filterBar: document.querySelector("#filterBar"),
  journalSectionBar: document.querySelector("#journalSectionBar"),
  journalSectionSwitch: document.querySelector("#journalSectionSwitch"),
  journalSectionIndicator: document.querySelector("#journalSectionIndicator"),
  fastFoodChipButton: document.querySelector("#fastFoodChipButton"),
  locationFilterField: document.querySelector("#locationFilterField"),
  fastFoodFilterRow: document.querySelector("#fastFoodFilterRow"),
  fastFoodFilter: document.querySelector("#fastFoodFilter"),
  needsDetailsFilterHint: document.querySelector("#needsDetailsFilterHint"),
  restaurantSectionFieldset: document.querySelector("#restaurantSectionFieldset"),
  restaurantLocationsSection: document.querySelector("#restaurantLocationsSection"),
  restaurantOrderChannelsSection: document.querySelector("#restaurantOrderChannelsSection"),
  orderChannelsList: document.querySelector("#orderChannelsList"),
  addOrderChannelButton: document.querySelector("#addOrderChannelButton"),
  restaurantFastFoodRow: document.querySelector("#restaurantFastFoodRow"),
  restaurantFastFood: document.querySelector("#restaurantFastFood"),
  nameInputLabel: document.querySelector("#nameInputLabel"),
  restaurantIntentLegend: document.querySelector("#restaurantIntentLegend"),
  restaurantIntentWantLabel: document.querySelector("#restaurantIntentWantLabel"),
  restaurantIntentBeenLabel: document.querySelector("#restaurantIntentBeenLabel"),
  listPanel: document.querySelector(".list-panel"),
  listLayout: document.querySelector("#listLayout"),
  detailUnderlayScrim: document.querySelector("#detailUnderlayScrim"),
  desktopDetailScrim: document.querySelector("#desktopDetailScrim"),
  restaurantMap: document.querySelector("#restaurantMap"),
  mapHint: document.querySelector("#mapHint"),
  retryMapButton: document.querySelector("#retryMapButton")
};

const initialUrlPlace = readPlaceFromUrl();
let initialPlacePending = Boolean(canUseSupabase && initialUrlPlace);
state.selectedId = initialUrlPlace ?? activeRecords(state.data)[0]?.id ?? null;
state.mobileDetailOpen = Boolean(initialUrlPlace) && window.innerWidth <= 980;
state.desktopDetailOpen = Boolean(initialUrlPlace) && window.innerWidth > 980 && state.desktopLayout === "grid";
loadFilterPrefs();

// Only public records may be painted before authentication. Legacy pending
// records remain recoverable, but ownership must come from the durable queue.
function publicRestaurants(rows, previous = []) {
  const prior = new Map(previous.map(row => [row.id, row]));
  return rows.flatMap(row => {
    const published = row.pendingSync ? prior.get(row.id) : row;
    if (!published || published.pendingSync) return [];
    const dishes = published.dishes ?? [];
    if (!dishes.some(dish => dish.pendingSync)) return [{ ...published, wantToGo: false }];
    const oldDishes = new Map((prior.get(row.id)?.dishes ?? []).map(dish => [dish.id, dish]));
    return [{ ...published, wantToGo: false, dishes: dishes.map(dish => dish.pendingSync ? oldDishes.get(dish.id) : dish)
      .filter(dish => dish && !dish.pendingSync) }];
  });
}

function privateCacheKey() {
  return CLOUD_CACHE_KEY + ":editor:" + state.session.user.id;
}

function hasPendingWork(row) {
  return row.pendingSync || row.dishes?.some(dish => dish.pendingSync);
}

function restoreEditorCache() {
  const saved = localStorage.getItem(privateCacheKey());
  let overlay;
  try { overlay = JSON.parse(saved); } catch { return; }
  if (overlay && (!Array.isArray(overlay.saved) || !Array.isArray(overlay.pending))) return;
  const ids = new Set(overlay?.saved ?? []);
  const pending = new Map((overlay?.pending ?? []).map(row => [row.id, row]));
  const operations = pendingOperations();
  if (!saved && operations.length) {
    const legacy = localStorage.getItem(CLOUD_CACHE_KEY + ":legacy") ?? localStorage.getItem(CLOUD_CACHE_KEY);
    let rows;
    try { rows = JSON.parse(legacy); } catch { return; }
    for (const row of Array.isArray(rows) ? rows : []) {
      if (!hasPendingWork(row)) continue;
      const ownsPlace = operations.some(op => op.kind === "restaurant" && op.entityId === row.id);
      if (row.pendingSync && !ownsPlace) continue;
      const dishes = (row.dishes ?? []).filter(dish => !dish.pendingSync ||
        operations.some(op => op.restaurantId === row.id && op.entityId === dish.id));
      if (ownsPlace || dishes.some(dish => dish.pendingSync)) pending.set(row.id, { ...row, dishes, wantToGo: false });
    }
  }
  const rows = state.data.map(row => ({ ...row, wantToGo: ids.has(row.id) }));
  state.data = mergePendingRestaurants([...pending.values()], rows).restaurants;
  state.dataVersion += 1;
}

function loadLocalData() {
  const key = canUseSupabase ? CLOUD_CACHE_KEY : STORAGE_KEY;
  const stored = localStorage.getItem(key);
  if (!stored) return canUseSupabase ? [] : seedData;

  try {
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return canUseSupabase ? [] : seedData;
    return canUseSupabase ? publicRestaurants(parsed) : parsed;
  } catch {
    return canUseSupabase ? [] : seedData;
  }
}

let legacyCacheChecked = false;
let localDataRevision = 0;
const lookupCatalogCache = new Map();
const searchTextCache = new WeakMap();
let cachedFilterFingerprint = { data: null, dataVersion: -1, localRev: -1, value: "" };

function saveLocalData(serializedData = null) {
  localDataRevision += 1;
  const key = canUseSupabase ? CLOUD_CACHE_KEY : STORAGE_KEY;
  let payload = serializedData;
  if (canUseSupabase) {
    const previous = localStorage.getItem(key);
    let rows = [];
    if (previous && (!legacyCacheChecked || state.data.some(hasPendingWork))) {
      try { rows = JSON.parse(previous); } catch { rows = []; }
      if (!Array.isArray(rows)) rows = [];
      if (rows.some(hasPendingWork) && !localStorage.getItem(key + ":legacy") &&
          !safeStorageWrite(localStorage, key + ":legacy", previous).ok) return false;
      legacyCacheChecked = true;
    }
    if (state.canEdit && state.session?.user?.id) {
      const overlay = { saved: state.data.filter(row => row.wantToGo).map(row => row.id),
        pending: state.data.filter(hasPendingWork) };
      if (!safeStorageWrite(localStorage, privateCacheKey(), JSON.stringify(overlay)).ok) {
        state.cacheError = "Could not update this device’s offline copy.";
        return false;
      }
    }
    payload = JSON.stringify(publicRestaurants(state.data, rows));
  }
  const result = safeStorageWrite(localStorage, key, payload ?? JSON.stringify(state.data));
  if (!result.ok) {
    console.warn("FoodLog could not update its display cache", result.error);
    state.cacheError = "This device could not update its local display cache. Cloud saves are still kept.";
  } else {
    state.cacheError = null;
  }
  return result.ok;
}

function setSync(message, detail) {
  els.syncStatus.textContent = message;
  els.syncDetail.textContent = detail;
}

function setAccordionOpen(accordion, open) {
  if (!accordion) return;
  const expanded = Boolean(open);
  accordion.dataset.open = String(expanded);
  const head = accordion.querySelector(":scope > button[aria-expanded]");
  head?.setAttribute("aria-expanded", String(expanded));
  const panelId = head?.getAttribute("aria-controls");
  const panel = panelId ? document.getElementById(panelId) : accordion.querySelector(":scope > .t-acc-panel");
  if (panel) panel.inert = !expanded;
}

function isAccordionOpen(accordion) {
  return accordion?.dataset.open === "true";
}

function initCaptureDisclosures() {
  document.querySelectorAll(".capture-disclosure.t-acc").forEach((disclosure) => {
    setAccordionOpen(disclosure, isAccordionOpen(disclosure));
    disclosure.querySelector(":scope > .capture-disclosure-summary")?.addEventListener("click", () => {
      setAccordionOpen(disclosure, !isAccordionOpen(disclosure));
    });
  });
}

function setSyncPanelExpanded(open, persist = true) {
  if (!els.syncPanel || !els.syncPanelToggle) return;

  els.syncPanel.classList.toggle("sync-panel--expanded", open);
  els.syncPanel.classList.toggle("sync-panel--collapsed", !open);
  setAccordionOpen(els.syncPanel, open);

  if (persist) {
    localStorage.setItem(SYNC_PANEL_OPEN_KEY, open ? "1" : "0");
  }
}

function initSyncPanel() {
  if (!els.syncPanelToggle || !els.syncPanelBody) return;

  const saved = localStorage.getItem(SYNC_PANEL_OPEN_KEY);
  setSyncPanelExpanded(saved === "1", false);
}

function expandSyncPanel() {
  setSyncPanelExpanded(true);
}

function syncHapticsToggleUI() {
  if (!els.hapticsToggle) return;
  els.hapticsToggle.checked = isHapticsEnabled();
}

function openSettings({ expandSync = false, focusEmail = false } = {}) {
  syncHapticsToggleUI();
  if (expandSync) expandSyncPanel();
  if (els.settingsModal && !els.settingsModal.open) {
    els.settingsModal.showModal();
  }
  if (isSuperuser()) void loadAdminLookups();
  if (focusEmail && els.emailInput && !els.emailInput.closest("[hidden]")) {
    requestAnimationFrame(() => els.emailInput.focus());
  }
}

function requireEditor() {
  if (!canUseSupabase) return true;

  if (!state.session) {
    setSync("Sign in needed", "Viewing is public. Sign in to request editing access.");
    openAuthModal();
    return false;
  }

  if (!state.canEdit) {
    setSync(
      "Waiting for approval",
      "You are signed in. The owner will see your email under Pending approval — you can browse until approved."
    );
    return false;
  }

  return true;
}

function isSuperuser() {
  return state.session?.user?.email?.toLowerCase() === SUPERUSER_EMAIL;
}

function canManageRecord(record) {
  return canManageContribution({
    cloudEnabled: canUseSupabase,
    canEdit: state.canEdit,
    isOwner: isSuperuser(),
    currentUserId: state.session?.user?.id,
    contributorUserId: record?.userId
  });
}

function canManageRestaurant(restaurant = currentRestaurant()) {
  return canManageRecord(restaurant);
}

function canManageDish(dish) {
  return canManageRecord(dish);
}

function canManageRestaurantPhoto(photo) {
  return canManageRecord(photo);
}

function uniqueValues(key) {
  const values = activeRecords(state.data).flatMap(item =>
    key === "location" ? restaurantLocations(item).map(entry => entry.location) : [item[key]]);
  return [...new Set(values.filter(Boolean))].sort((a, b) =>
    a.localeCompare(b)
  );
}

// Playlists are stored as an array per restaurant, so collect names across all of them.
function dataPlaylistNames() {
  const names = new Set();
  for (const restaurant of activeRecords(state.data)) {
    (restaurant.playlists ?? []).forEach((name) => name && names.add(name));
  }
  return [...names].sort((a, b) => a.localeCompare(b));
}

function lookupListFor(key) {
  if (key === "location") return state.lookupLocations;
  if (key === "cuisine") return state.lookupCuisines;
  if (key === "playlist") return state.lookupPlaylists;
  return [];
}

function readLookupCatalogCache() {
  try {
    const rows = JSON.parse(localStorage.getItem('foodlog-lookup-catalog-v1') || '[]');
    return Array.isArray(rows) ? rows.filter(row => row && Array.isArray(row.aliases)) : [];
  } catch { return []; }
}

function lookupCatalog(key) {
  const list = lookupListFor(key);
  const cached = lookupCatalogCache.get(key);
  if (
    cached &&
    cached.data === state.data &&
    cached.dataVersion === state.dataVersion &&
    cached.localRev === localDataRevision &&
    cached.list === list &&
    cached.remote === state.lookupCatalog
  ) {
    return cached.catalog;
  }
  const catalog = buildLookupCatalog(key, [...list, ...uniqueValues(key)], state.lookupCatalog);
  lookupCatalogCache.set(key, {
    data: state.data,
    dataVersion: state.dataVersion,
    localRev: localDataRevision,
    list,
    remote: state.lookupCatalog,
    catalog
  });
  return catalog;
}

function canonicalizeRestaurantLookups(restaurant) {
  for (const kind of ['location', 'cuisine']) {
    const entry = exactLookupEntry(restaurant[kind], lookupCatalog(kind));
    restaurant[kind] = entry?.name ?? canonicalLookupValue(restaurant[kind], []);
    restaurant[`${kind}Id`] = entry?.id ?? null;
  }
  if (restaurant.additionalLocations) {
    const catalog = lookupCatalog("location");
    restaurant.additionalLocations = canonicalAdditionalLocations(restaurant.additionalLocations, catalog);
  }
  return restaurant;
}

function canonicalAdditionalLocations(value, catalog) {
  return additionalLocations(value).map(entry => ({
    ...entry,
    location: canonicalLookupValue(entry.location, catalog)
  }));
}

function mergedLookupOptions(key) {
  if (key !== "playlist") {
    const catalog = lookupCatalog(key);
    const isUsed = entry => state.data.some(restaurant => key === "location"
      ? restaurantLocations(restaurant).some(branch => sameLookupValue(branch.location, entry.name, catalog))
      : sameLookupValue(restaurant[key], entry.name, catalog));
    return catalog.filter(entry => !entry.retired || isUsed(entry))
      .map(entry => entry.name).sort((a, b) => a.localeCompare(b));
  }
  const fromLog = lookupListFor(key);
  const fromData = key === "playlist" ? dataPlaylistNames() : uniqueValues(key);
  const canonical = new Map();
  [...fromLog, ...fromData]
    .map((value) => String(value ?? "").trim())
    .filter(Boolean)
    .forEach((value) => {
      const normalized = key === "playlist" ? value.toLocaleLowerCase() : normalizeLookupValue(value);
      if (!canonical.has(normalized)) canonical.set(normalized, value);
    });
  return [...canonical.values()].sort((a, b) => a.localeCompare(b));
}

function parseMapsCoordinates(mapsUrl) {
  if (!mapsUrl) return null;
  const url = String(mapsUrl);
  const atMatch = url.match(/@(-?\d+\.?\d*),(-?\d+\.?\d*)/);
  if (atMatch) return { lat: Number(atMatch[1]), lng: Number(atMatch[2]) };
  const qMatch = url.match(/[?&]q=(-?\d+\.?\d*),(-?\d+\.?\d*)/);
  if (qMatch) return { lat: Number(qMatch[1]), lng: Number(qMatch[2]) };
  return null;
}

function applyLookupLabels() {
  let changed = false;
  const catalogs = { location: lookupCatalog('location'), cuisine: lookupCatalog('cuisine') };
  for (const restaurant of state.data) {
    for (const kind of ['location', 'cuisine']) {
      const entry = exactLookupEntry(restaurant[kind], catalogs[kind]);
      if (entry) {
        changed ||= restaurant[kind] !== entry.name || restaurant[`${kind}Id`] !== entry.id;
        restaurant[kind] = entry.name; restaurant[`${kind}Id`] = entry.id;
      }
    }
    if (restaurant.additionalLocations) {
      const locations = canonicalAdditionalLocations(restaurant.additionalLocations, catalogs.location);
      if (JSON.stringify(locations) !== JSON.stringify(restaurant.additionalLocations)) {
        restaurant.additionalLocations = locations;
        changed = true;
      }
    }
  }
  return changed;
}

async function loadLookups() {
  const priorLabelsChanged = applyLookupLabels();
  const accountId = state.session?.user?.id ?? '';
  const before = JSON.stringify([state.lookupLocations, state.lookupCuisines, state.lookupPlaylists, state.lookupCatalog]);
  if (!client) {
    state.lookupLocations = uniqueValues("location");
    state.lookupCuisines = uniqueValues("cuisine");
    state.lookupPlaylists = [...new Set([...readLocalCollection(PLAYLIST_STORAGE_KEY).filter(name => typeof name === 'string' && name.trim()), ...dataPlaylistNames()])].sort((a, b) => a.localeCompare(b));
    if (before !== JSON.stringify([state.lookupLocations, state.lookupCuisines, state.lookupPlaylists, state.lookupCatalog])) {
      lastPaintFingerprint.filters = '';
      render();
    }
    return;
  }

  const [locationsResult, cuisinesResult, playlistsResult, catalogResult] = await Promise.all([
    client.from("locations").select("name").order("name"),
    client.from("cuisines").select("name").order("name"),
    client.from("playlists").select("name").is("deleted_at", null).order("name"),
    client.rpc("foodlog_lookup_catalog")
  ]);

  if (accountId !== (state.session?.user?.id ?? '')) return;
  if (!catalogResult?.error && Array.isArray(catalogResult?.data)) {
    const catalogChanged = JSON.stringify(state.lookupCatalog) !== JSON.stringify(catalogResult.data);
    state.lookupCatalog = catalogResult.data;
    state.lookupRegistryReady = true;
    const labelsChanged = applyLookupLabels() || priorLabelsChanged;
    if (catalogChanged || labelsChanged) {
      lastPaintFingerprint.list = "";
      lastPaintFingerprint.detail = "";
    }
    if (labelsChanged) saveLocalData();
    safeStorageWrite(localStorage, 'foodlog-lookup-catalog-v1', JSON.stringify(state.lookupCatalog));
  }
  for (const [label, result] of [['locations', locationsResult], ['cuisines', cuisinesResult], ['playlists', playlistsResult]]) {
    if (result.error) console.warn(`${label} load failed`, result.error.message);
  }

  const locationNames = locationsResult.error ? state.lookupLocations : (locationsResult.data ?? []).map((row) => row.name);
  const cuisineNames = cuisinesResult.error ? state.lookupCuisines : (cuisinesResult.data ?? []).map((row) => row.name);
  const playlistNames = playlistsResult.error ? state.lookupPlaylists : (playlistsResult.data ?? []).map((row) => row.name);

  state.lookupLocations = [...new Set([...locationNames, ...uniqueValues("location")])].sort((a, b) =>
    a.localeCompare(b)
  );
  state.lookupCuisines = [...new Set([...cuisineNames, ...uniqueValues("cuisine")])].sort((a, b) =>
    a.localeCompare(b)
  );
  state.lookupPlaylists = [...new Set([...playlistNames, ...dataPlaylistNames()])].sort((a, b) =>
    a.localeCompare(b)
  );
  if (!playlistsResult.error) {
    state.playlistCatalogReady = true;
    safeStorageWrite(localStorage, CLOUD_PLAYLIST_CACHE_KEY, JSON.stringify(state.lookupPlaylists));
  }
  if (before !== JSON.stringify([state.lookupLocations, state.lookupCuisines, state.lookupPlaylists, state.lookupCatalog])) {
    lastPaintFingerprint.filters = '';
    render();
  }
}

async function registerLookupValues(location, cuisine, playlists = []) {
  recordRecentCaptureChoice("location", location);
  recordRecentCaptureChoice("cuisine", cuisine);
  if (!client || !state.canEdit) return;

  const tasks = [];
  if (location?.trim()) {
    tasks.push(client.from("locations").upsert({ name: location.trim() }, { onConflict: "name" }));
  }
  if (cuisine?.trim()) {
    tasks.push(client.from("cuisines").upsert({ name: cuisine.trim() }, { onConflict: "name" }));
  }
  const playlistNames = (Array.isArray(playlists) ? playlists : [playlists])
    .map((name) => String(name ?? "").trim())
    .filter(Boolean);
  for (const name of playlistNames) {
    tasks.push(client.from("playlists").upsert({ name }, { onConflict: "name" }));
  }
  if (tasks.length) await Promise.all(tasks);
  await loadLookups();
}

function normalizeUrl(value) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function ratingWidth(rating) {
  return `${Math.max(0, Math.min(Number(rating) || 0, 5)) * 20}%`;
}

// Identity used to attribute a rating. In cloud mode this is the signed-in user;
// in local-only mode (no Supabase) we fall back to a single local identity.
function currentRaterIdentity() {
  const email = editorEmail();
  if (email) return { email, name: editorDisplayName() || emailLocalPart(email) };
  return { email: "you", name: "You" };
}

function restaurantRatings(restaurant) {
  return activeRecords(Array.isArray(restaurant?.ratings) ? restaurant.ratings : []);
}

// Average of everyone's individual ratings, or null when nobody has rated yet.
function averageRating(restaurant) {
  const ratings = restaurantRatings(restaurant);
  if (!ratings.length) return null;
  const sum = ratings.reduce((total, entry) => total + Number(entry.rating || 0), 0);
  return sum / ratings.length;
}

function formatRating(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "";
  const num = Number(value);
  return Number.isInteger(num) ? String(num) : num.toFixed(1);
}

// The current user's own rating for a restaurant, or null if they haven't rated it.
function myRatingFor(restaurant) {
  const mine = myRestaurantRatingEntry(restaurant);
  return mine ? Number(mine.rating) : null;
}

function myRestaurantRatingEntry(restaurant) {
  const { email } = currentRaterIdentity();
  return restaurantRatings(restaurant).find(
    (entry) => entry.email.toLowerCase() === email.toLowerCase()
  ) ?? null;
}

function dishRatings(dish) {
  return activeRecords(Array.isArray(dish?.ratings) ? dish.ratings : []);
}

function averageDishRating(dish) {
  const ratings = dishRatings(dish);
  if (!ratings.length) return null;
  const sum = ratings.reduce((total, entry) => total + Number(entry.rating || 0), 0);
  return sum / ratings.length;
}

function myDishRatingFor(dish) {
  const mine = myDishReviewEntry(dish);
  return mine ? Number(mine.rating) : null;
}

function myDishReviewFor(dish) {
  return myDishReviewEntry(dish)?.notes ?? "";
}

function formatUpdatedTime(value) {
  const timestamp = Number(value);
  const date = new Date(Number.isFinite(timestamp) ? timestamp : value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

function formatReviewDate(value) {
  const timestamp = Number(value);
  const date = new Date(Number.isFinite(timestamp) ? timestamp : value);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  if (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  ) {
    return "Today";
  }
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(date);
}

function reviewTimestampMarkup(value) {
  const timestamp = Number(value);
  const date = new Date(Number.isFinite(timestamp) ? timestamp : value);
  const label = formatReviewDate(value);
  if (Number.isNaN(date.getTime()) || !label) return "";
  return `<time class="review-updated-time" datetime="${escapeHtml(date.toISOString())}">${escapeHtml(label)}</time>`;
}

function myDishReviewEntry(dish) {
  const { email } = currentRaterIdentity();
  return dishRatings(dish).find((entry) => entry.email.toLowerCase() === email.toLowerCase()) ?? null;
}

function isWantToGoVisible() {
  return state.canEdit || !canUseSupabase;
}

function isAccessPending() {
  return canUseSupabase && (!state.authResolved || (Boolean(state.session) && !state.accessResolved));
}

function isWantToGo(restaurant) {
  return restaurant?.wantToGo === true;
}

function wantToGoMarkHtml() {
  return `<span class="want-to-go-mark" role="img" aria-label="Saved" title="Saved"><svg viewBox="0 0 24 24" focusable="false" aria-hidden="true"><path fill="currentColor" d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2z"/></svg></span>`;
}

function ratingLabelFor(entry) {
  const resolved = resolveUpdatedByLabel(entry.name || entry.email);
  return resolved || entry.name || emailLocalPart(entry.email) || "Someone";
}

// ----- Interactive star pickers (restaurant, dish editor, and direct dish review) -----
// Tap or slide on the track; snaps to half stars (0.5–5). Restaurant allows "none".
let restaurantStarPicker = null;
let dishStarPicker = null;
let dishReviewStarPicker = null;
let restaurantRatingStarPicker = null;

function paintStarsFill(fillEl, value) {
  if (!fillEl) return;
  const pct = value === null ? 0 : Math.max(0, Math.min(value, 5)) * 20;
  fillEl.style.width = `${pct}%`;
}

function pickerCurrentValue(picker) {
  const raw = picker.input?.value;
  if (picker.allowNone && (raw === "none" || raw === "" || raw == null)) return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

function ratingFromPointerEvent(track, event) {
  if (!track) return null;
  const rect = track.getBoundingClientRect();
  if (rect.width <= 0) return null;
  const x = Math.max(0, Math.min(event.clientX - rect.left, rect.width));
  const step = Math.max(1, Math.min(10, Math.ceil((x / rect.width) * 10)));
  return step * 0.5;
}

function pickerReadoutText(picker, value) {
  if (value === null) return picker.allowNone ? "No rating" : `${formatRating(picker.fallbackValue)} / 5`;
  return `${formatRating(value)} / 5`;
}

function setPickerValue(picker, value) {
  if (!picker?.input) return;
  const normalized =
    value === null || value === undefined || value === "none"
      ? picker.allowNone
        ? null
        : picker.fallbackValue
      : Number(value);
  picker.input.value = normalized === null ? "none" : String(normalized);
  paintStarsFill(picker.fillEl, normalized);
  if (picker.readout) picker.readout.textContent = pickerReadoutText(picker, normalized);
  if (picker.clearButton) picker.clearButton.hidden = normalized === null;
  if (picker.track) {
    picker.track.setAttribute("aria-valuenow", normalized === null ? "0" : String(normalized));
    picker.track.setAttribute(
      "aria-valuetext",
      normalized === null ? "No rating" : `${formatRating(normalized)} out of 5`
    );
  }
  picker.onChange?.(normalized);
}

function previewPickerFromPointer(picker, event) {
  const value = ratingFromPointerEvent(picker.track, event);
  if (value === null) return;
  paintStarsFill(picker.fillEl, value);
  if (picker.readout) picker.readout.textContent = `${formatRating(value)} / 5`;
  if (picker.dragging && picker.lastTickValue !== value) {
    picker.lastTickValue = value;
    animateStarTick(picker.fillEl, picker.readout, value);
    triggerHaptic(value >= 5 ? "light" : "selection", { event });
  }
}

function endPickerDrag(picker, event, cancelled = false) {
  const { track } = picker;
  if (!track) return;
  if (picker.pointerId !== null && picker.pointerId !== undefined && event?.pointerId !== undefined && event.pointerId !== picker.pointerId) {
    return;
  }
  const wasDragging = picker.dragging;
  const activePointerId = picker.pointerId ?? event?.pointerId;
  picker.dragging = false;
  picker.pointerId = null;
  picker.lastTickValue = null;
  track.classList.remove("is-dragging");
  try {
    if (activePointerId !== undefined && activePointerId !== null && track.hasPointerCapture?.(activePointerId)) {
      track.releasePointerCapture(activePointerId);
    }
  } catch {
    // Capture may already have been released by the browser.
  }
  if (!wasDragging) return;
  if (cancelled) {
    setPickerValue(picker, pickerCurrentValue(picker));
    return;
  }
  const value = ratingFromPointerEvent(track, event);
  if (value !== null) setPickerValue(picker, value);
  else setPickerValue(picker, pickerCurrentValue(picker));
}

function wireStarPicker(picker) {
  const { track } = picker;
  if (!track || track.dataset.starInputReady === "1") return;
  track.dataset.starInputReady = "1";
  picker.fillEl = track.querySelector(".stars-fill");
  picker.pointerId = null;

  track.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || event.isPrimary === false || picker.dragging) return;
    event.preventDefault();
    picker.dragging = true;
    picker.pointerId = event.pointerId;
    track.classList.add("is-dragging");
    try {
      track.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic or touch-handoff pointers may reject capture.
    }
    previewPickerFromPointer(picker, event);
  });

  track.addEventListener("pointermove", (event) => {
    if (picker.dragging) {
      if (event.pointerId !== picker.pointerId) return;
      previewPickerFromPointer(picker, event);
      return;
    }
    if (event.pointerType === "touch") return;
    previewPickerFromPointer(picker, event);
  });

  track.addEventListener("pointerup", (event) => endPickerDrag(picker, event, false));
  track.addEventListener("pointercancel", (event) => endPickerDrag(picker, event, true));
  track.addEventListener("lostpointercapture", (event) => {
    if (picker.dragging && event.pointerId === picker.pointerId) endPickerDrag(picker, event, true);
  });
  track.addEventListener("pointerleave", () => {
    if (picker.dragging) return;
    setPickerValue(picker, pickerCurrentValue(picker));
  });

  track.addEventListener("keydown", (event) => {
    const current = pickerCurrentValue(picker) ?? 0;
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      setPickerValue(picker, Math.min(5, current + 0.5));
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      const next = current - 0.5;
      if (picker.allowNone && next < 0.5) setPickerValue(picker, null);
      else setPickerValue(picker, Math.max(0.5, next));
    } else if (event.key === "Home" || event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      setPickerValue(picker, picker.allowNone ? null : 0.5);
    } else if (event.key === "End") {
      event.preventDefault();
      setPickerValue(picker, 5);
    }
  });

  picker.clearButton?.addEventListener("click", () => setPickerValue(picker, null));
}

function buildStarInputs() {
  restaurantStarPicker = {
    track: els.ratingStarsRow,
    input: els.ratingInput,
    readout: els.ratingReadout,
    clearButton: els.ratingClear,
    allowNone: true,
    fallbackValue: 4,
    dragging: false,
    fillEl: null,
    onChange(value) {
      els.restaurantReviewSummary.textContent = value === null ? "Optional" : `${formatRating(value)} / 5`;
      if (value !== null && restaurantInvalidField === els.ratingStarsRow) {
        clearFormValidation(els.restaurantForm, els.restaurantErrorSummary);
      }
    }
  };
  dishStarPicker = {
    track: els.dishRatingStarsRow,
    input: els.dishRatingInput,
    readout: els.dishRatingReadout,
    clearButton: els.dishRatingClear,
    allowNone: true,
    fallbackValue: 4,
    dragging: false,
    fillEl: null
  };
  dishReviewStarPicker = {
    track: els.dishReviewStarsRow,
    input: els.dishReviewRatingInput,
    readout: els.dishReviewRatingReadout,
    clearButton: els.dishReviewRatingClear,
    allowNone: true,
    fallbackValue: 4,
    dragging: false,
    fillEl: null,
    onChange: () => saveDishReviewDraft()
  };
  restaurantRatingStarPicker = {
    track: els.restaurantRatingStarsRow,
    input: els.restaurantRatingInput,
    readout: els.restaurantRatingReadout,
    clearButton: els.restaurantRatingClear,
    allowNone: true,
    fallbackValue: 4,
    dragging: false,
    fillEl: null
  };
  wireStarPicker(restaurantStarPicker);
  wireStarPicker(dishStarPicker);
  wireStarPicker(dishReviewStarPicker);
  wireStarPicker(restaurantRatingStarPicker);
}

function setRatingValue(value) {
  setPickerValue(restaurantStarPicker, value);
}

function setDishRatingValue(value) {
  setPickerValue(dishStarPicker, value);
}

function setDishReviewRatingValue(value) {
  setPickerValue(dishReviewStarPicker, value);
}

function setRestaurantRatingValue(value) {
  setPickerValue(restaurantRatingStarPicker, value);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

const PILL_ICONS = {
  location:
    '<svg class="pill-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a5 5 0 0 0-5 5c0 4.1 5 11 5 11s5-6.9 5-11a5 5 0 0 0-5-5zm0 7.25A2.25 2.25 0 1 1 12 4.5a2.25 2.25 0 0 1 0 4.75z"/></svg>',
  cuisine:
    '<svg class="pill-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M11 9V2H9v7H7V2H5v7c0 2.21 1.79 4 4 4v9h2v-9c2.21 0 4-1.79 4-4zm9 0V2h-2v7h-2V2h-2v7c0 2.21 1.79 4 4 4v9h2v-9c2.21 0 4-1.79 4-4z"/></svg>',
  dishes:
    '<svg class="pill-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2v7zm10 0h-2V2h-2v7h-2V2h-2v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C21.34 12.84 23 11.12 23 9V2h-2v7z"/></svg>',
  playlist:
    '<svg class="pill-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 5l6-3 6 3-6 3zM2 8l6 3 6-3M2 11l6 3 6-3"/></svg>',
  person:
    '<svg class="pill-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8V22h19.2v-2.8c0-3.2-6.4-4.8-9.6-4.8z"/></svg>'
};

function visitStatusMarkup(restaurant) {
  const status = restaurantVisitStatus(restaurant);
  if (status === "been") {
    return `<span class="visit-status visit-status--been"><span class="visit-status-icon" aria-hidden="true">✓</span>Visited</span>`;
  }
  return `<span class="visit-status visit-status--want">Not visited</span>`;
}

function metaPill(kind, text) {
  const label = String(text ?? "").trim();
  if (!label) return "";
  const icon = PILL_ICONS[kind] ?? "";
  return `<span class="pill ${kind}"><span class="pill-inner">${icon}<span class="pill-label">${escapeHtml(label)}</span></span></span>`;
}

function restaurantPricePill(value) {
  return metaPill("price", restaurantPriceLabel(value));
}

function configureRestaurantPriceBands() {
  for (const band of RESTAURANT_PRICE_BANDS) {
    const radio = els.restaurantForm.querySelector(`input[name="restaurantPrice"][value="${band.value}"]`);
    const label = radio.closest("label");
    label.querySelector("strong").textContent = band.name;
    label.querySelector("small").textContent = band.range;
    const option = [...els.priceFilter.options].find((entry) => entry.value === band.value);
    option.textContent = restaurantPriceLabel(band.value);
  }
}

function splitPeople(value) {
  return parsePeopleList(value);
}

function readPlaceFromUrl() {
  const id = new URL(window.location.href).searchParams.get("place");
  return id || null;
}

function waitingForLinkedPlace() {
  return initialPlacePending && state.selectedId === initialUrlPlace && readPlaceFromUrl() === initialUrlPlace;
}

function browseUrl(snapshot = currentBrowseSnapshot()) {
  const includePlace = snapshot.mobileDetailOpen || snapshot.desktopDetailOpen
    || (window.innerWidth > 980 && state.desktopLayout === "split");
  return writeBrowseQuery(window.location.href, browseQueryValues({
    search: els.searchInput.value,
    location: els.locationFilter.value,
    cuisine: els.cuisineFilter.value,
    price: els.priceFilter.value,
    rating: els.ratingFilter.value,
    playlist: state.playlistFilter,
    visit: state.visitFilter,
    wantToGo: state.wantToGoFilter,
    fastFood: state.fastFoodFilter,
    sort: state.sort,
    section: snapshot.section,
    view: snapshot.activeSurface,
    place: includePlace ? snapshot.selectedId ?? "" : ""
  }));
}

function currentBrowseFilterKey({ includeSort = true } = {}) {
  return paintFingerprint([
    state.section,
    els.searchInput.value, els.locationFilter.value, els.cuisineFilter.value,
    els.priceFilter.value, els.ratingFilter.value, state.playlistFilter,
    state.visitFilter, state.wantToGoFilter, state.fastFoodFilter, state.needsDetailsFilter, includeSort ? state.sort : ""
  ]);
}

function currentBrowseSnapshot() {
  const snapshot = browseSnapshot(state, { listScrollY: mobileListScrollY });
  snapshot.desktopDetailOpen &&= window.innerWidth > 980 && state.desktopLayout === "grid" && state.activeSurface === "places";
  return snapshot;
}

function snapshotFromLocation() {
  const params = new URL(window.location.href).searchParams;
  const section = normalizeJournalSection(params.get("section"));
  const view = params.get("view");
  const place = params.get("place");
  return browseSnapshot({
    selectedId: place || state.selectedId,
    section,
    activeSurface: section === "dine_in" && view === "map" ? "map" : "places",
    mobileDetailOpen: Boolean(place) && window.innerWidth <= 980,
    desktopDetailOpen: Boolean(place) && window.innerWidth > 980 && state.desktopLayout === "grid" && view !== "map"
  }, { listScrollY: mobileListScrollY });
}

function preservedBrowseHistoryState() {
  return window.history.state?.foodlog ? window.history.state : currentBrowseSnapshot();
}

function writeBrowseHistory({ push = false } = {}) {
  if (applyingHistory || historyClosingDetail || hasOAuthParams()) return;
  const snapshot = currentBrowseSnapshot();
  const entry = window.history.state;
  const previous = entry?.foodlog ? entry : snapshotFromLocation();
  const url = browseUrl(snapshot);
  const shouldPush = shouldPushBrowseSnapshot(previous, snapshot, { push });
  if ((snapshot.mobileDetailOpen || snapshot.desktopDetailOpen) && entry?.foodlog
    && (shouldPush ? (!(entry.mobileDetailOpen || entry.desktopDetailOpen) || entry.openedFromBrowse) : entry.openedFromBrowse)) {
    snapshot.openedFromBrowse = true;
  }
  window.history[shouldPush ? "pushState" : "replaceState"](snapshot, document.title, url);
}

function updatePlaceUrl(id) {
  state.selectedId = id || state.selectedId;
  writeBrowseHistory({ push: Boolean(state.mobileDetailOpen) });
}

function updateBrowseUrl() {
  writeBrowseHistory({ push: false });
}

function closePlaceViewOverlays() {
  if (dishMatches.open) dishMatches.close();
  const gallery = document.querySelector("#sharedGallery");
  if (gallery.open) gallery.close("navigation");
  if (els.dishReviewsSheet?.open) closeDishReviewsSheet({ restoreFocus: false });
  if (els.dishActionSheet?.open) closeDishActionSheet({ restoreFocus: false });
  if (els.placeActionSheet?.open) {
    placeActionReturnFocus = null;
    closePlaceActionSheet();
  }
  closeOwnReviewActions({ restoreFocus: false });
  document.querySelector("#dishLikesPopover:popover-open")?.hidePopover();
}

function focusSelectedBrowseRow() {
  els.restaurantList.querySelector(`[data-id="${CSS.escape(state.selectedId ?? "")}"]`)?.focus({ preventScroll: true });
}

function restoreBrowsePosition(focus) {
  if (Math.abs(window.scrollY - mobileListScrollY) > 0.5) {
    restoringBrowseScroll = true;
    markProgrammaticBrowseScroll(200);
    cancelAnimationFrame(restoringBrowseScrollFrame);
    window.scrollTo({ top: mobileListScrollY, behavior: "auto" });
    restoringBrowseScrollFrame = requestAnimationFrame(() => {
      restoringBrowseScroll = false;
    });
  }
  focus?.();
}

function applyBrowseSnapshot(snapshot, { transition = false, focus } = {}) {
  if (!snapshot) return;
  const resumingDetail = state.mobileDetailOpen && snapshot.mobileDetailOpen && isDetailSwipeSettling();
  detailNavigation.begin();
  clearDetailSwipeGesture();
  const wasMobileDetailOpen = state.mobileDetailOpen;
  const wasDesktopDetailOpen = state.desktopDetailOpen;
  const narrow = window.innerWidth <= 980;
  const nextSection = normalizeJournalSection(snapshot.section);
  const placeIsOpen = snapshot.mobileDetailOpen || (snapshot.desktopDetailOpen ?? Boolean(readPlaceFromUrl()));
  const desktopDetailOpen = !narrow && state.desktopLayout === "grid"
    && snapshot.activeSurface === "places" && Boolean(placeIsOpen);
  if ((wasMobileDetailOpen && !snapshot.mobileDetailOpen)
    || (wasDesktopDetailOpen && !desktopDetailOpen)
    || (snapshot.selectedId && snapshot.selectedId !== state.selectedId)
    || snapshot.activeSurface !== state.activeSurface
    || nextSection !== state.section) {
    closePlaceViewOverlays();
  }
  state.section = nextSection;
  state.selectedId = snapshot.selectedId ?? state.selectedId;
  state.activeSurface = nextSection === "dine_in" && snapshot.activeSurface === "map" ? "map" : "places";
  if (nextSection === "dine_in") state.dineInSurface = state.activeSurface;
  state.panelView = state.activeSurface === "map" ? "map" : "list";
  state.mobileDetailOpen = narrow && Boolean(placeIsOpen);
  state.desktopDetailOpen = desktopDetailOpen;
  if (state.mobileDetailOpen) {
    pendingRestaurantOpen = null;
    detailRecentlyClosedUntil = 0;
    setDetailCloseCommitted(false);
  }
  const openingMobileDetail = (!wasMobileDetailOpen || resumingDetail) && state.mobileDetailOpen && window.innerWidth <= 980;
  if (openingMobileDetail) queueDetailOpenAnimation({ fromCurrent: resumingDetail });
  const intent = detailNavigation.current();
  if (typeof snapshot.listScrollY === "number") mobileListScrollY = snapshot.listScrollY;
  syncPrimaryNavUI();
  void paintWithTransition(detailNavigation.guard(intent, () => {
    applyingHistory = true;
    try { render(); }
    finally { applyingHistory = false; }
    if (openingMobileDetail) {
      requestAnimationFrame(detailNavigation.guard(intent, () => {
        window.scrollTo({ top: mobileListScrollY, behavior: "auto" });
        restoreDetailViewState(state.selectedId);
        playDetailOpenAnimation();
        els.detailPanel.focus({ preventScroll: true });
      }));
    } else if (!state.mobileDetailOpen && !state.desktopDetailOpen) {
      if (narrow) {
        if (resumePendingRestaurantOpen()) return;
        requestAnimationFrame(detailNavigation.guard(intent, () => restoreBrowsePosition(focus ?? focusSelectedBrowseRow)));
      } else if (focus || wasDesktopDetailOpen) {
        requestAnimationFrame(detailNavigation.guard(intent, focus ?? focusDesktopBrowse));
      }
    }
  }), { transition: transition && !openingMobileDetail });
}

function getShareUrl(restaurantId) {
  const url = new URL(window.location.href);
  const place = restaurantById(restaurantId);
  if (place && restaurantIsOrderIn(place)) url.searchParams.set("section", "order-in");
  else url.searchParams.delete("section");
  url.searchParams.set("place", restaurantId);
  return url.toString();
}

function bindBackdropDismiss(dialog, onDismiss) {
  if (!dialog) return;
  let startedOnBackdrop = false;
  dialog.addEventListener("pointerdown", (event) => {
    startedOnBackdrop = event.target === dialog;
  });
  dialog.addEventListener("click", (event) => {
    const shouldDismiss = startedOnBackdrop && event.target === dialog;
    startedOnBackdrop = false;
    if (shouldDismiss) onDismiss();
  });
  dialog.addEventListener("close", () => {
    startedOnBackdrop = false;
  });
}

function dismissToastNow() {
  if (!els.toast) return;
  clearTimeout(toastTimer);
  clearTimeout(toastCleanupTimer);
  els.toast.onfocusin = null;
  els.toast.onfocusout = null;
  els.toast.classList.remove("is-open");
  toastCleanupTimer = setTimeout(() => {
    els.toast.hidden = true;
    toastCleanupTimer = null;
  }, 220);
}

function showToast(message, action = null) {
  if (!els.toast) return;
  clearTimeout(toastTimer);
  clearTimeout(toastCleanupTimer);
  els.toast.classList.remove("is-toast-dragging");
  els.toast.style.removeProperty("transform");
  els.toast.style.removeProperty("opacity");
  els.toast.onfocusin = null;
  els.toast.onfocusout = null;
  els.toast.textContent = message;
  let remainingMs = action ? 10000 : 2800;
  let timerStartedAt = 0;
  const scheduleToastDismiss = (delay) => {
    clearTimeout(toastTimer);
    timerStartedAt = performance.now();
    toastTimer = setTimeout(() => {
      els.toast.classList.remove("is-open");
      toastCleanupTimer = setTimeout(() => {
        els.toast.hidden = true;
        toastCleanupTimer = null;
      }, 250);
    }, Math.max(0, delay));
  };
  if (action) {
    let undoStarted = false;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'toast-undo';
    button.textContent = 'Undo';
    button.addEventListener('click', async () => {
      undoStarted = true;
      els.toast.onfocusout = null;
      clearTimeout(toastTimer);
      button.disabled = true;
      try { await action(); }
      catch (error) { showToast(`Could not undo: ${error.message}`); }
    });
    els.toast.append(button);
    els.toast.onfocusin = () => {
      if (timerStartedAt) {
        remainingMs = Math.max(1000, remainingMs - (performance.now() - timerStartedAt));
        timerStartedAt = 0;
      }
      clearTimeout(toastTimer);
    };
    els.toast.onfocusout = event => {
      if (undoStarted) return;
      if (!els.toast.contains(event.relatedTarget)) scheduleToastDismiss(remainingMs);
    };
  }
  els.toast.hidden = false;
  void els.toast.offsetWidth;
  els.toast.classList.add("is-open");
  scheduleToastDismiss(remainingMs);
}

const confirmDialogEl = document.querySelector("#confirmDialog");
let activeConfirmResolve = null;
let activeConfirmOpener = null;

function finishConfirmDialog(confirmed) {
  const resolve = activeConfirmResolve;
  const opener = activeConfirmOpener;
  activeConfirmResolve = null;
  activeConfirmOpener = null;
  if (confirmDialogEl?.open) confirmDialogEl.close();
  if (opener?.isConnected) afterDialogFocusRestore(() => opener.focus({ preventScroll: true }));
  resolve?.(Boolean(confirmed));
}

if (confirmDialogEl) {
  bindBackdropDismiss(confirmDialogEl, () => finishConfirmDialog(false));
  bindSheetSwipe(confirmDialogEl, {
    handleSelector: ".sheet-handle, .modal-header",
    surfaceSelector: ".modal-card",
    enabled: () => window.innerWidth <= 680,
    onDismiss: () => finishConfirmDialog(false)
  });
  confirmDialogEl.addEventListener("cancel", (event) => {
    event.preventDefault();
    finishConfirmDialog(false);
  });
  document.querySelector("#closeConfirmDialog")?.addEventListener("click", () => finishConfirmDialog(false));
  document.querySelector("#confirmDialogCancel")?.addEventListener("click", () => finishConfirmDialog(false));
  document.querySelector("#confirmDialogConfirm")?.addEventListener("click", () => finishConfirmDialog(true));
}

function confirmAction({ title = "Confirm action", message = "", confirmLabel = "Confirm", cancelLabel = "Cancel", danger = true } = {}) {
  if (!confirmDialogEl) return Promise.resolve(false);
  if (activeConfirmResolve) finishConfirmDialog(false);
  activeConfirmOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const titleEl = document.querySelector("#confirmDialogTitle");
  const msgEl = document.querySelector("#confirmDialogMessage");
  const cancelBtn = document.querySelector("#confirmDialogCancel");
  const confirmBtn = document.querySelector("#confirmDialogConfirm");
  if (titleEl) titleEl.textContent = title;
  if (msgEl) msgEl.textContent = message;
  if (cancelBtn) cancelBtn.textContent = cancelLabel;
  if (confirmBtn) {
    confirmBtn.textContent = confirmLabel;
    confirmBtn.className = danger ? "danger-action" : "primary-action";
  }
  confirmDialogEl.showModal();
  return new Promise((resolve) => {
    activeConfirmResolve = resolve;
  });
}

function saveFilterPrefs() {
  // Only a deliberate browse action can unpin desktop detail. Catalog/data
  // refreshes may alter available filters, but cannot choose another place.
  if (currentBrowseFilterKey() !== lastPaintFingerprint.browseQuery) browseSelectionChanged = true;
  localStorage.setItem(
    FILTER_PREFS_KEY,
    JSON.stringify({
      search: els.searchInput.value,
      location: els.locationFilter.value,
      cuisine: els.cuisineFilter.value,
      price: els.priceFilter.value,
      rating: els.ratingFilter.value,
      playlist: state.playlistFilter,
      visit: state.visitFilter,
      wantToGo: state.wantToGoFilter,
      fastFood: state.fastFoodFilter,
      needsDetails: state.needsDetailsFilter,
      sort: state.sort,
      section: state.section,
      view: state.dineInSurface === "map" ? "map" : "list"
    })
  );
  updateBrowseUrl();
}

function loadFilterPrefs() {
  try {
    const raw = localStorage.getItem(FILTER_PREFS_KEY);
    const prefs = raw ? JSON.parse(raw) : {};
    const params = new URL(window.location.href).searchParams;
    if (params.has("section")) prefs.section = params.get("section");
    if (params.has("q")) prefs.search = params.get("q");
    if (params.has("location")) prefs.location = params.get("location");
    if (params.has("cuisine")) prefs.cuisine = params.get("cuisine");
    if (params.has("price")) prefs.price = params.get("price");
    if (params.has("rating")) prefs.rating = params.get("rating");
    if (params.has("playlist")) prefs.playlist = params.get("playlist");
    if (params.has("visit")) prefs.visit = params.get("visit");
    if (params.has("wantgo")) prefs.wantToGo = params.get("wantgo") === "1";
    if (params.has("fastfood")) prefs.fastFood = params.get("fastfood") === "1";
    if (params.has("sort")) prefs.sort = params.get("sort");
    state.section = normalizeJournalSection(prefs.section);
    const requestedSurface = params.has("view") ? params.get("view") : "";
    if (requestedSurface === "map" || requestedSurface === "places") {
      state.dineInSurface = requestedSurface;
      state.activeSurface = state.section === "dine_in" ? requestedSurface : "places";
    }
    if (prefs.search != null) els.searchInput.value = prefs.search;
    syncSearchClearButton();
    for (const [select, value] of [[els.locationFilter, prefs.location], [els.cuisineFilter, prefs.cuisine]]) {
      if (!value) continue;
      // Selects discard values before cloud/catalog options exist. Represent the
      // requested value now, so cold boot and later aliases preserve the filter.
      if (![...select.options].some(option => option.value === value)) select.add(new Option(value, value));
      select.value = value;
    }
    if (prefs.price) els.priceFilter.value = prefs.price;
    if (prefs.rating != null) els.ratingFilter.value = prefs.rating;
    if (prefs.playlist) state.playlistFilter = prefs.playlist;
    if (prefs.visit === "want" || prefs.visit === "been") state.visitFilter = prefs.visit;
    if (prefs.wantToGo === true) state.wantToGoFilter = true;
    if (prefs.fastFood === true) state.fastFoodFilter = true;
    if (els.fastFoodFilter) els.fastFoodFilter.checked = state.fastFoodFilter;
    if (prefs.needsDetails === true) state.needsDetailsFilter = true;
    if (els.needsDetailsFilter) els.needsDetailsFilter.checked = state.needsDetailsFilter;
    if (prefs.sort) state.sort = prefs.sort;
    if (requestedSurface) {
      state.panelView = state.activeSurface === "map" ? "map" : "list";
    } else if (prefs.view === "map" || prefs.view === "list") {
      state.dineInSurface = prefs.view === "map" ? "map" : "places";
      state.activeSurface = state.section === "dine_in" && prefs.view === "map" ? "map" : "places";
      state.panelView = state.activeSurface === "map" ? "map" : "list";
    }
    if (initialUrlPlace) {
      const linked = restaurantById(initialUrlPlace);
      if (linked) {
        state.section = restaurantSection(linked);
        if (state.section === "order_in") {
          state.activeSurface = "places";
          state.panelView = "list";
        }
      }
    }
    if (els.sortFilter) els.sortFilter.value = state.sort;
    document.querySelectorAll("[data-sort]").forEach((button) => {
      button.classList.toggle("active", button.dataset.sort === state.sort);
    });
    document.querySelectorAll("[data-view]").forEach((button) => {
      button.classList.toggle("active", button.dataset.view === state.panelView);
    });
  } catch {
    // Ignore corrupt prefs.
  }
}

// Count active (non-default) Filter Sheet filters for the Search Filter button badge.
// Primary on-screen switchers (Dine in/Order in, All/Not visited/Visited, Feed/Saved) stay self-evident without lighting up the sheet badge.
function activeFilterCount() {
  let count = state.playlistFilter === "all" ? 0 : 1;
  if (state.section !== "order_in" && els.locationFilter && els.locationFilter.value && els.locationFilter.value !== "all") count += 1;
  if (els.cuisineFilter && els.cuisineFilter.value && els.cuisineFilter.value !== "all") count += 1;
  if (els.priceFilter && els.priceFilter.value && els.priceFilter.value !== "all") count += 1;
  if (els.ratingFilter && els.ratingFilter.value && els.ratingFilter.value !== "0") count += 1;
  if (state.section === "order_in" && state.fastFoodFilter) count += 1;
  if (state.needsDetailsFilter) count += 1;
  return count;
}

function syncFilterBar() {
  const isOrderInSection = state.section === "order_in";
  if (els.sortFilter && els.sortFilter.value !== state.sort) els.sortFilter.value = state.sort;
  filterBar?.sync();
  const locationChip = els.filterBar?.querySelector('[data-filter-chip="location"]');
  if (locationChip) locationChip.hidden = isOrderInSection;
  if (els.locationFilterField) els.locationFilterField.hidden = isOrderInSection;
  if (els.fastFoodChipButton) {
    els.fastFoodChipButton.hidden = !isOrderInSection;
    els.fastFoodChipButton.classList.toggle("is-set", isOrderInSection && state.fastFoodFilter);
    els.fastFoodChipButton.setAttribute("aria-pressed", String(isOrderInSection && state.fastFoodFilter));
  }
  if (els.fastFoodFilterRow) els.fastFoodFilterRow.hidden = !isOrderInSection;
  if (els.fastFoodFilter) els.fastFoodFilter.checked = Boolean(state.fastFoodFilter);
  if (els.needsDetailsFilterHint) {
    els.needsDetailsFilterHint.textContent = isOrderInSection
      ? "Missing cuisine, ordering method, or cover photo"
      : "Missing cuisine or cover photo";
  }
  if (els.mobileSortLabel && els.sortFilter) {
    const sortText = els.sortFilter.selectedOptions[0]?.textContent?.trim() || "Recent";
    els.mobileSortLabel.textContent = sortText;
    els.mobileSortButton?.setAttribute("aria-label", `Sort: ${sortText}`);
  }
  syncPrimaryNavUI();
}

function updateFilterBadge() {
  if (!els.filterBadge) return;
  const count = activeFilterCount();
  const active = count > 0;
  els.filterBadge.textContent = String(count);
  els.filterBadge.hidden = false;
  els.filterBadge.classList.toggle("is-unavailable", !active);
  els.filterBadge.setAttribute("aria-hidden", active ? "false" : "true");
}

function getKnownPlaylists() {
  return mergedLookupOptions("playlist");
}

// A searchable checkbox list keeps multiple selections explicit and stable under taps.
function renderPlaylistPicker(container, selected, hiddenInput) {
  const selectedSet = new Set((selected ?? []).filter(Boolean));
  const existingNames = getKnownPlaylists();
  const known = new Set([...existingNames, ...selectedSet]);
  const pending = new Set([...selectedSet].filter(name => !existingNames.includes(name)));
  container.innerHTML = `<label class="playlist-search"><span>Search playlists</span><input type="search" placeholder="Find or create a playlist" autocomplete="off" maxlength="80" aria-describedby="restaurantPlaylistHelp" /></label><div class="playlist-selection-summary"><p role="status" aria-live="polite"></p><button type="button" class="text-action">Clear selection</button></div><div class="playlist-choice-list" role="group" aria-label="Available playlists"></div><p class="field-help playlist-empty" hidden></p><button type="button" class="secondary-action playlist-create-choice" hidden></button><p class="field-help playlist-picker-error" role="alert" hidden></p>`;
  const search = container.querySelector('input');
  const list = container.querySelector('.playlist-choice-list');
  const summary = container.querySelector('[role="status"]');
  const clear = container.querySelector('.text-action');
  const empty = container.querySelector('.playlist-empty');
  const add = container.querySelector('.playlist-create-choice');
  const error = container.querySelector('.playlist-picker-error');
  const rows = new Map();
  const sync = () => {
    state.restaurantFormPlaylists = [...selectedSet];
    hiddenInput.value = state.restaurantFormPlaylists.join(', ');
    summary.textContent = selectedSet.size ? `${selectedSet.size} selected: ${[...selectedSet].join(', ')}` : 'No playlist selected';
    clear.hidden = !selectedSet.size;
    const trigger = document.querySelector("#openRestaurantPlaylists");
    const [first] = selectedSet;
    const label = selectedSet.size > 1 ? `${first} +${selectedSet.size - 1}` : first;
    trigger.textContent = label ?? "Choose playlists";
    trigger.toggleAttribute("data-has-choice", Boolean(first));
    trigger.setAttribute("aria-label", label ? `${label}, change playlists` : "Choose playlists");
    hiddenInput.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const appendChoice = name => {
    const row = document.createElement('label');
    row.className = 'playlist-choice';
    const input = document.createElement('input');
    input.type = 'checkbox'; input.checked = selectedSet.has(name);
    const text = document.createElement('span');
    text.textContent = name;
    row.append(input, text);
    if (pending.has(name)) {
      const hint = document.createElement('small');
      hint.textContent = 'New · saved with restaurant'; row.append(hint);
    }
    input.addEventListener('change', () => {
      if (input.checked) selectedSet.add(name); else selectedSet.delete(name);
      sync();
    });
    rows.set(name, row); list.append(row);
  };
  [...known].sort((a,b) => a.localeCompare(b)).forEach(appendChoice);
  const filter = () => {
    const query = playlistNameKey(search.value);
    let count = 0;
    rows.forEach((row,name) => { row.hidden = !playlistNameKey(name).includes(query); if (!row.hidden) count++; });
    const exact = [...known].some(name => playlistNameKey(name) === query);
    empty.hidden = Boolean(count);
    empty.textContent = known.size ? 'No matching playlists. Try another name or add a new playlist below.' : 'No playlists yet. Enter a name above to create your first.';
    add.hidden = !query || exact;
    add.textContent = `Add “${search.value.trim().replace(/\s+/gu, ' ')}” as a new playlist`;
    error.hidden = true;
  };
  search.addEventListener('input', filter);
  search.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const exact = [...known].find(name => playlistNameKey(name) === playlistNameKey(search.value));
    if (exact) { selectedSet.add(exact); rows.get(exact).querySelector('input').checked = true; sync(); }
    else if (!add.hidden) add.focus();
  });
  clear.addEventListener('click', () => {
    selectedSet.clear(); rows.forEach(row => { row.querySelector('input').checked = false; });
    sync();
    const nextFocus = container.closest("#captureChoiceSheet")
      ? list.querySelector(".playlist-choice:not([hidden]) input") ?? document.querySelector("#finishCaptureChoiceSheet")
      : search;
    nextFocus.focus({ preventScroll: true });
  });
  add.addEventListener('click', () => {
    const name = search.value.trim().replace(/\s+/gu, ' ');
    const key = playlistNameKey(name);
    const exact = [...known].find(value => playlistNameKey(value) === key);
    if (exact) { selectedSet.add(exact); rows.get(exact).querySelector('input').checked = true; }
    else {
      const message = name.length > 80 ? 'Use 80 characters or fewer.'
        : ['all', '__none__', 'all places', 'unsorted'].includes(key) ? 'That name is used by the playlist filters. Choose another name.'
        : state.localTrash.some(row => row.type === 'playlist' && playlistNameKey(row.name) === key) ? 'That playlist is in Trash. Restore it in Settings or choose another name.' : '';
      if (message || !key) { error.textContent = message || 'Enter a playlist name.'; error.hidden = false; return; }
      known.add(name); pending.add(name); selectedSet.add(name); appendChoice(name);
    }
    search.value = ''; filter(); sync();
    (container.closest("#captureChoiceSheet") ? rows.get(exact ?? name)?.querySelector("input") : search)?.focus({ preventScroll: true });
  });
  filter(); sync();
}

function toMillis(value) {
  if (!value) return Date.now();
  if (typeof value === "number") return value;
  return new Date(value).getTime();
}

function compressImage(file, maxDimension = ORIGINAL_MAX_DIMENSION, quality = ORIGINAL_QUALITY) {
  return compressStoredImage(file, maxDimension, quality);
}

function activeSectionRestaurants(section = state.section) {
  const target = normalizeJournalSection(section);
  return activeRecords(state.data).filter((restaurant) => restaurantSection(restaurant) === target);
}

function currentRestaurant() {
  if (waitingForLinkedPlace()) return restaurantById(state.selectedId);
  const pinned = isDetailSelectionPinned() && restaurantById(state.selectedId);
  if (pinned) return pinned;
  if (isEditablePlaylist(state.playlistFilter) && playlistPlaceCount(state.playlistFilter) === 0) return null;
  const sectionPlaces = activeSectionRestaurants();
  if (!sectionPlaces.length) return null;
  return restaurantById(state.selectedId) ?? sectionPlaces[0] ?? null;
}

function isDetailSelectionPinned(narrowLayout = lastLayoutWidth <= 980) {
  return state.mobileDetailOpen || (!narrowLayout && state.desktopDetailOpen) || (!narrowLayout && !browseSelectionChanged
    && (lastPaintFingerprint.browseQuery !== undefined || readPlaceFromUrl() === state.selectedId));
}

function restaurantById(id) {
  return state.data.find(restaurant => restaurant.id === id && isActiveRecord(restaurant)) ?? null;
}

function restaurantToRow(restaurant) {
  const row = {
    name: restaurant.name,
    location: restaurant.location,
    cuisine: restaurant.cuisine,
    playlists: restaurant.playlists ?? [],
    // Keep the legacy single column in sync (first playlist) for older cached clients.
    playlist: (restaurant.playlists ?? [])[0] ?? "",
    price: restaurant.price,
    maps: restaurant.maps,
    notes: restaurant.notes,
    visited: restaurant.visited ?? [],
    updated_at: new Date().toISOString()
  };
  if (restaurant.additionalLocations !== undefined) row.additional_locations = restaurant.additionalLocations;
  if (state.orderInReady !== false) {
    if (restaurant.journalSection !== undefined) row.journal_section = normalizeJournalSection(restaurant.journalSection);
    if (restaurant.isFastFood !== undefined) row.is_fast_food = Boolean(restaurant.isFastFood);
    if (restaurant.orderChannels !== undefined) row.order_channels = normalizeOrderChannels(restaurant.orderChannels);
    if (restaurant.orderedBy !== undefined) row.ordered_by = restaurantOrderedBy(restaurant);
  }
  const by = editorDisplayName();
  if (by) row.updated_by = by;
  return row;
}

// Upsert or clear the signed-in user's own rating for a restaurant.
// value is a number (0.5–5) to set, or null/"none" to remove their rating.
async function saveMyRatingRemote(restaurantId, value, notes = "") {
  if (!client) return;
  const { email, name } = currentRaterIdentity();
  if (!email) return;

  if (value === null || value === undefined || value === "none" || value === "") {
    const { error } = await client
      .from("restaurant_ratings")
      .update({ deleted_at: new Date().toISOString(), deleted_by: email })
      .eq("restaurant_id", restaurantId)
      .eq("rater_email", email)
      .is("deleted_at", null);
    if (error) throw error;
    return;
  }

  const { error } = await client
    .from("restaurant_ratings")
    .upsert(
      {
        restaurant_id: restaurantId,
        rater_email: email,
        rater_name: name,
        rating: Number(value),
        notes: String(notes ?? "").trim(),
        deleted_at: null,
        deleted_by: null
      },
      { onConflict: "restaurant_id,rater_email" }
    );
  if (error) throw error;
}

// Owner-only: remove any user's rating for a restaurant (moderation).
async function removeRating(email) {
  const restaurant = currentRestaurant();
  const target = String(email ?? "").toLowerCase();
  if (!restaurant || !target || !isSuperuser()) return;

  const entry = restaurantRatings(restaurant).find((item) => item.email.toLowerCase() === target);
  const label = entry ? ratingLabelFor(entry) : target;
  if (!(await confirmAction({
    title: "Remove rating",
    message: `Remove ${label}'s rating for ${restaurant.name}?`,
    confirmLabel: "Remove rating"
  }))) return;

  try {
    if (state.remoteReady) {
      const { error } = await client
        .from("restaurant_ratings")
        .update({ deleted_at: new Date().toISOString(), deleted_by: editorEmail() })
        .eq("restaurant_id", restaurant.id)
        .eq("rater_email", target)
        .is("deleted_at", null);
      if (error) throw error;
      await loadRemoteData();
    } else {
      restaurant.ratings = (restaurant.ratings ?? []).map((item) =>
        item.email.toLowerCase() === target
          ? trashRecord(item, currentRaterIdentity().email)
          : item
      );
      recordLocalActivity("trash", "restaurant_rating", `${restaurant.id}:${target}`);
      saveLocalData();
      render();
    }
  } catch (error) {
    showToast(`Could not remove rating: ${error.message}`);
  }
}

async function saveMyDishRatingRemote(dishId, rating, notes = "") {
  if (!client) return;
  const { email, name } = currentRaterIdentity();
  if (!email) return;

  if (rating === null || rating === undefined || rating === "none" || rating === "") {
    const { error } = await client
      .from("dish_ratings")
      .update({ deleted_at: new Date().toISOString(), deleted_by: email })
      .eq("dish_id", dishId)
      .eq("rater_email", email)
      .is("deleted_at", null);
    if (error) throw error;
    return;
  }

  const { error } = await client
    .from("dish_ratings")
    .upsert(
      {
        dish_id: dishId,
        rater_email: email,
        rater_name: name,
        rating: Number(rating),
        notes: String(notes ?? "").trim(),
        deleted_at: null,
        deleted_by: null
      },
      { onConflict: "dish_id,rater_email" }
    );
  if (error) throw error;
}

async function removeDishRating(dishId, email) {
  const restaurant = currentRestaurant();
  const target = String(email ?? "").toLowerCase();
  const dish = restaurant?.dishes.find((item) => item.id === dishId);
  if (!dish || !target || !isSuperuser()) return;

  const entry = dishRatings(dish).find((item) => item.email.toLowerCase() === target);
  const label = entry ? ratingLabelFor(entry) : target;
  if (!(await confirmAction({
    title: "Remove review",
    message: `Remove ${label}'s review for ${dish.name}?`,
    confirmLabel: "Remove review"
  }))) return;

  try {
    if (state.remoteReady) {
      const { error } = await client
        .from("dish_ratings")
        .update({ deleted_at: new Date().toISOString(), deleted_by: editorEmail() })
        .eq("dish_id", dishId)
        .eq("rater_email", target)
        .is("deleted_at", null);
      if (error) throw error;
      closeDishReviewsSheet();
      await loadRemoteData();
    } else {
      dish.ratings = (dish.ratings ?? []).map((item) =>
        item.email.toLowerCase() === target
          ? trashRecord(item, currentRaterIdentity().email)
          : item
      );
      recordLocalActivity("trash", "dish_rating", `${dishId}:${target}`);
      closeDishReviewsSheet();
      saveLocalData();
      render();
    }
  } catch (error) {
    showToast(`Could not remove review: ${error.message}`);
  }
}

function applyMyDishRatingLocal(dish, rating, notes = "") {
  const { email, name } = currentRaterIdentity();
  const allRatings = Array.isArray(dish.ratings) ? dish.ratings : [];
  const existing = allRatings.find((entry) => entry.email.toLowerCase() === email.toLowerCase());
  const others = allRatings.filter((entry) => entry.email.toLowerCase() !== email.toLowerCase());
  if (rating === null || rating === undefined || rating === "none" || rating === "") {
    dish.ratings = existing ? [...others, trashRecord(existing, email)] : others;
  } else {
    dish.ratings = [
      ...others,
      {
        ...restoreRecord(existing ?? {}),
        email,
        name,
        rating: Number(rating),
        notes: String(notes ?? "").trim(),
        updatedAt: Date.now()
      }
    ].sort((a, b) => b.rating - a.rating);
  }
  const restaurant = state.data.find((entry) => (entry.dishes ?? []).some((item) => item.id === dish.id));
  if (restaurant) restaurant.updatedAt = Date.now();
}

// Local-only mode equivalent: mutate the in-memory ratings array.
function applyMyRatingLocal(restaurant, value, notes) {
  const { email, name } = currentRaterIdentity();
  const allRatings = Array.isArray(restaurant.ratings) ? restaurant.ratings : [];
  const existing = allRatings.find((entry) => entry.email.toLowerCase() === email.toLowerCase());
  const others = allRatings.filter(
    (entry) => entry.email.toLowerCase() !== email.toLowerCase()
  );
  if (value === null || value === undefined || value === "none" || value === "") {
    restaurant.ratings = existing ? [...others, trashRecord(existing, email)] : others;
  } else {
    const reviewNotes = notes === undefined ? existing?.notes ?? "" : String(notes ?? "").trim();
    restaurant.ratings = [...others, { ...restoreRecord(existing ?? {}), email, name, rating: Number(value), notes: reviewNotes, updatedAt: Date.now() }].sort(
      (a, b) => b.rating - a.rating
    );
  }
  restaurant.updatedAt = Date.now();
}

async function saveWantToGoRemote(restaurantId, want) {
  if (!client) return;
  const email = editorEmail();
  if (!email) return;

  if (!want) {
    const { error } = await client
      .from("restaurant_want_to_go")
      .delete()
      .eq("restaurant_id", restaurantId)
      .eq("user_email", email);
    if (error) throw error;
    return;
  }

  const { error } = await client
    .from("restaurant_want_to_go")
    .upsert({ restaurant_id: restaurantId, user_email: email }, { onConflict: "restaurant_id,user_email" });
  if (error) throw error;
}

function applyWantToGoLocal(restaurant, want) {
  localDataRevision += 1;
  const wasSaved = Boolean(restaurant.wantToGo);
  restaurant.wantToGo = Boolean(want);
  const currentCount = Number(restaurant.wantToGoCount ?? (wasSaved ? 1 : 0));
  restaurant.wantToGoCount = Math.max(0, currentCount + (want && !wasSaved ? 1 : !want && wasSaved ? -1 : 0));
}

async function setWantToGo(restaurantId, want, { animate = true, event = null } = {}) {
  const restaurant = restaurantById(restaurantId);
  if (!restaurant || !isWantToGoVisible()) return;
  const owner = state.session?.user?.id;
  const key = `bookmark:${owner}:${restaurantId}`;
  if (state.submitting.has(key)) return;
  const escapedId = CSS.escape(restaurant.id);
  const controls = document.querySelectorAll(`.detail-bookmark-action[data-restaurant-id="${escapedId}"], [data-action="card-toggle-want"][data-restaurant-id="${escapedId}"]`);
  state.submitting.add(key);
  try {
    if (canUseSupabase) {
      if (!state.remoteReady || restaurant.pendingSync || !navigator.onLine) {
        triggerHaptic("warning", { event });
        showToast("Bookmark unchanged. Reconnect and refresh the log to try again.");
        return;
      }
      if (animate) triggerHaptic("light", { event });
      controls.forEach(button => button.setAttribute("aria-busy", "true"));
      await saveWantToGoRemote(restaurant.id, want);
      if (state.session?.user?.id !== owner) return;
    } else if (animate) {
      triggerHaptic("light", { event });
    }
    const current = restaurantById(restaurantId);
    if (!current) return;
    const previous = { wantToGo: current.wantToGo, wantToGoCount: current.wantToGoCount };
    applyWantToGoLocal(current, want);
    if (!saveLocalData() && !canUseSupabase) {
      Object.assign(current, previous);
      throw new Error("Free some device storage and retry.");
    }
    render();
    if (want) {
      controls.forEach(button => animateBookmarkPop(button.querySelector("svg"), { animate }));
      animateCountBump(els.mobileDockSavedCount, { animate, direction: 1 });
    } else if (els.mobileDockSavedCount && !els.mobileDockSavedCount.hidden) {
      animateCountBump(els.mobileDockSavedCount, { animate, direction: -1 });
    }
    showToast(
      want ? "Added to Saved" : "Removed from Saved",
      want ? null : () => setWantToGo(restaurantId, true)
    );
    if (canUseSupabase) void loadRemoteData();
  } catch (error) {
    if (state.session?.user?.id === owner) {
      triggerHaptic("warning");
      showToast(`Bookmark was not updated: ${error.message}`);
    }
  } finally {
    controls.forEach(button => button.removeAttribute("aria-busy"));
    state.submitting.delete(key);
  }
}

async function markRestaurantBeen(restaurantId) {
  if (!requireEditor()) return;
  const restaurant = restaurantById(restaurantId);
  if (!restaurant || restaurantVisitStatus(restaurant) === "been") return;
  if (state.submitting.has("mark-been")) return;

  const isOrderIn = restaurantIsOrderIn(restaurant);
  const { name } = currentRaterIdentity();
  const previousUpdatedAt = restaurant.updatedAt;
  const previousList = isOrderIn ? [...restaurantOrderedBy(restaurant)] : [...(restaurant.visited ?? [])];
  const nextList = [...previousList];
  const alreadyNamed = nextList.some((entry) => String(entry).toLowerCase() === String(name).toLowerCase());
  if (name && !alreadyNamed) nextList.push(name);
  if (!nextList.length) nextList.push(isOrderIn ? "Ordered" : "Visited");
  if (isOrderIn) restaurant.orderedBy = nextList;
  else restaurant.visited = nextList;
  restaurant.updatedAt = Date.now();

  state.submitting.add("mark-been");
  try {
    if (state.remoteReady && canUseSupabase) {
      if (isOrderIn) {
        const { data, error } = await client.rpc("record_restaurant_order", {
          p_restaurant_id: restaurant.id,
          p_actor_name: name || ""
        });
        if (error) {
          if (["PGRST202", "42883"].includes(error.code) && canManageRestaurant(restaurant)) {
            await saveRestaurantRemote(restaurantToRow(restaurant), restaurant.id, myRatingFor(restaurant));
          } else {
            throw error;
          }
        } else if (Array.isArray(data)) {
          restaurant.orderedBy = data;
        }
      } else {
        await saveRestaurantRemote(restaurantToRow(restaurant), restaurant.id, myRatingFor(restaurant));
      }
    } else if (canUseSupabase || !saveLocalData()) {
      throw new Error(canUseSupabase ? "Reconnect and refresh the log to try again." : "Free some device storage and retry.");
    }
    if (state.visitFilter === "want") state.visitFilter = "all";
    saveFilterPrefs();
    render();
    showToast(isOrderIn ? `Marked ${restaurant.name} as ordered.` : `Marked ${restaurant.name} as visited.`);
    if (state.remoteReady && canUseSupabase) void loadRemoteData();
  } catch (error) {
    restaurant.updatedAt = previousUpdatedAt;
    if (isOrderIn) restaurant.orderedBy = previousList;
    else restaurant.visited = previousList;
    showToast(`Could not mark as ${isOrderIn ? "ordered" : "visited"}: ${error.message}`);
  } finally {
    state.submitting.delete("mark-been");
  }
}

async function toggleWantToGo(restaurantId, options = {}) {
  const id = restaurantId ?? currentRestaurant()?.id;
  const restaurant = restaurantById(id);
  if (!restaurant) return;
  await setWantToGo(id, !isWantToGo(restaurant), options);
}

function closePlaceActionSheet() {
  placeActionRestaurantId = null;
  els.placeActionSheet?.close();
  const returnTarget = placeActionReturnFocus;
  placeActionReturnFocus = null;
  cancelAnimationFrame(placeActionFocusFrame);
  placeActionFocusFrame = requestAnimationFrame(() => {
    if (els.placeActionSheet?.open || !returnTarget?.isConnected) return;
    const active = document.activeElement;
    if (!active || active === document.body || els.placeActionSheet?.contains(active)) {
      returnTarget.focus?.({ preventScroll: true });
    }
  });
}

function setActionHeading(title, name, photo) {
  if (!title) return;
  title.textContent = name;
  title.dir = "auto";
  const header = title.parentElement;
  header.querySelector(".action-menu-photo")?.remove();
  const src = displayPhotoSrc(photo);
  if (!src) return;
  const image = new Image(44, 44);
  image.className = "action-menu-photo";
  image.alt = "";
  image.onerror = () => image.remove();
  image.src = src;
  header.prepend(image);
}

function openPlaceActionMenu(restaurantId, opener = document.activeElement) {
  const restaurant = restaurantById(restaurantId);
  if (!restaurant) return;

  placeActionRestaurantId = restaurantId;
  placeActionReturnFocus = opener;
  setActionHeading(els.placeActionTitle, restaurant.name, restaurantPrimaryMedia(restaurant));
  const marked = isWantToGo(restaurant);
  if (els.placeActionWantToGo) {
    const headerHasBookmark = opener instanceof Element && Boolean(els.detailPanel?.contains(opener));
    els.placeActionWantToGo.hidden = !isWantToGoVisible() || headerHasBookmark;
    els.placeActionWantToGo.classList.toggle("is-active", marked);
    els.placeActionWantToGoLabel.textContent = marked ? "Unsave" : "Save";
    els.placeActionWantToGo.setAttribute("aria-pressed", String(marked));
    els.placeActionWantToGo.setAttribute("aria-label", marked ? "Remove from Saved" : "Add to Saved");
  }
  const canEditPlace = canManageRestaurant(restaurant);
  const canMarkStatus = restaurantIsOrderIn(restaurant) ? (state.canEdit || !canUseSupabase) : canEditPlace;
  if (els.placeActionMarkBeen) {
    els.placeActionMarkBeen.hidden = !canMarkStatus || restaurantVisitStatus(restaurant) !== "want";
    const markLabel = els.placeActionMarkBeen.querySelector("span");
    if (markLabel) markLabel.textContent = restaurantIsOrderIn(restaurant) ? "Mark as ordered" : "Mark as visited";
  }
  if (els.placeActionEdit) els.placeActionEdit.hidden = !canEditPlace;
  if (els.placeActionAddCover) {
    const canAddPhotos = (state.canEdit || !canUseSupabase) && restaurant.id === currentRestaurant()?.id;
    els.placeActionAddCover.hidden = !canAddPhotos;
    const hasCover = Boolean(restaurantPrimaryMedia(restaurant));
    const labelSpan = els.placeActionAddCover.querySelector("span");
    if (labelSpan) labelSpan.textContent = hasCover ? "Add place photo" : "Add cover photo";
  }
  if (els.placeActionUpdatedBy) {
    if (restaurant.updatedBy) {
      els.placeActionUpdatedBy.textContent = `Last updated by ${resolveUpdatedByLabel(restaurant.updatedBy)}`;
      els.placeActionUpdatedBy.hidden = false;
    } else {
      els.placeActionUpdatedBy.textContent = "";
      els.placeActionUpdatedBy.hidden = true;
    }
  }
  // WebKit can leave focus on the detail panel after a pointer click.
  // Give the native dialog the actual invoker to restore when it closes.
  if (!els.placeActionSheet?.open && opener?.isConnected && opener !== document.body) {
    opener.focus?.({ preventScroll: true });
  }
  openAnchoredMenuDialog(els.placeActionSheet, opener, 300);
  cancelAnimationFrame(placeActionFocusFrame);
  placeActionFocusFrame = requestAnimationFrame(() => {
    if (els.placeActionSheet?.open) {
      els.placeActionSheet.querySelector(".place-action-item:not([hidden])")?.focus();
    }
  });
  navigator.vibrate?.(12);
}

// Each opening owns its viewport listeners and any queued placement work.
const anchoredMenuPositioning = new WeakMap();

function openAnchoredMenuDialog(dialog, opener, maxWidth) {
  if (!dialog) return;
  anchoredMenuPositioning.get(dialog)?.abort();
  const positioning = new AbortController();
  const { signal } = positioning;
  anchoredMenuPositioning.set(dialog, positioning);
  let frame = 0;
  signal.addEventListener("abort", () => cancelAnimationFrame(frame), { once: true });

  const place = () => {
    const viewport = window.visualViewport;
    const viewportWidth = viewport?.width ?? window.innerWidth;
    const viewportHeight = viewport?.height ?? window.innerHeight;
    const viewportLeft = viewport?.offsetLeft ?? 0;
    const viewportTop = viewport?.offsetTop ?? 0;
    const width = Math.max(0, Math.floor(Math.min(maxWidth, viewportWidth - 24)));
    const maxHeight = Math.max(0, Math.floor(viewportHeight - 24));
    dialog.style.setProperty("--place-menu-width", `${width}px`);
    dialog.style.setProperty("--place-menu-max-height", `${maxHeight}px`);
    // Entry motion can scale the dialog; measure its settled layout size.
    const height = dialog.open ? dialog.offsetHeight : Math.min(280, maxHeight);
    const anchor = opener instanceof Element && opener !== document.body && opener.isConnected && opener.getClientRects().length
      ? opener.getBoundingClientRect()
      : null;
    const { left, top, placement } = anchor
      ? anchorPosition({ anchor, width, height, viewportWidth, viewportHeight, viewportLeft, viewportTop })
      : {
          left: Math.round(viewportLeft + (viewportWidth - width) / 2),
          top: Math.round(viewportTop + (viewportHeight - height) / 2),
          placement: "below"
        };
    dialog.style.setProperty("--place-menu-left", `${left}px`);
    dialog.style.setProperty("--place-menu-top", `${top}px`);
    dialog.dataset.placement = placement;
    applyMenuTransformOrigin(dialog, {
      anchor,
      menuLeft: left,
      menuTop: top,
      menuWidth: width,
      menuHeight: height,
      placement
    });
  };
  const schedule = () => {
    if (frame || !dialog.open) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (dialog.open) place();
    });
  };
  window.addEventListener("resize", schedule, { signal });
  window.visualViewport?.addEventListener("resize", schedule, { signal });
  window.visualViewport?.addEventListener("scroll", schedule, { signal });
  dialog.addEventListener("beforetoggle", (event) => {
    if (event.newState === "closed") positioning.abort();
  }, { signal });
  dialog.addEventListener("close", () => {
    if (!dialog.open) positioning.abort();
  }, { signal });

  place();
  if (!dialog.open) dialog.showModal();
  place();
}

function copyTextFallback(text) {
  const input = document.createElement("textarea");
  input.value = text;
  input.setAttribute("readonly", "");
  input.style.position = "fixed";
  input.style.top = "-9999px";
  input.style.opacity = "0";
  document.body.appendChild(input);
  input.focus({ preventScroll: true });
  input.select();
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  input.remove();
  // Removing a focused textarea does not fire focusout; resync floating chrome immediately.
  syncFloatingChromeBlocker();
  return copied;
}

function copyShareLink(url) {
  const onCopied = () => showToast("Link copied");
  const onFailed = () => {
    if (copyTextFallback(url)) onCopied();
    else showToast("Couldn't copy link");
  };
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(url).then(onCopied, onFailed);
  } else {
    onFailed();
  }
}

function sharePlace(restaurantId) {
  const restaurant = restaurantById(restaurantId);
  if (!restaurant) return;
  const url = getShareUrl(restaurant.id);
  const isCoarsePointer = window.matchMedia?.("(pointer: coarse)")?.matches ?? false;
  if (isCoarsePointer && typeof navigator.share === "function") {
    navigator.share({
      title: restaurant.name || "Savour",
      text: restaurant.name ? `${restaurant.name} on Savour` : "Savour place",
      url
    }).catch((error) => {
      if (error?.name === "AbortError") return;
      copyShareLink(url);
    });
    return;
  }
  copyShareLink(url);
}

function clearRestaurantLongPress() {
  clearTimeout(restaurantLongPressTimer);
  restaurantLongPressTimer = null;
  restaurantLongPressOrigin = null;
  document.querySelectorAll(".restaurant-row.is-holding").forEach((row) => row.classList.remove("is-holding"));
}

function startRestaurantLongPress(row, event) {
  // A new physical gesture must never inherit an unconsumed click from a hold
  // whose pointer was cancelled when the action dialog opened.
  suppressedRestaurantRow = null;
  clearRestaurantLongPress();
  if (event.isPrimary === false || !isWantToGoVisible()) return;
  const origin = { x: event.clientX, y: event.clientY, row, pointerId: event.pointerId };
  restaurantLongPressOrigin = origin;
  row.classList.add("is-holding");
  restaurantLongPressTimer = setTimeout(() => {
    if (restaurantLongPressOrigin !== origin || !row.isConnected) return;
    suppressedRestaurantRow = row;
    openPlaceActionMenu(row.dataset.id, row);
    clearRestaurantLongPress();
  }, RESTAURANT_LONG_PRESS_MS);
}

function moveCancelsRestaurantLongPress(event) {
  if (!restaurantLongPressOrigin) return false;
  const dx = event.clientX - restaurantLongPressOrigin.x;
  const dy = event.clientY - restaurantLongPressOrigin.y;
  return Math.hypot(dx, dy) > RESTAURANT_LONG_PRESS_MOVE_PX;
}

function dishById(dishId, restaurant = currentRestaurant()) {
  return activeRecords(restaurant?.dishes ?? []).find((item) => item.id === dishId) ?? null;
}

function liveDishControl(dishId, action, fallback = null) {
  if (fallback?.isConnected && fallback.getClientRects().length) return fallback;
  if (!dishId) return null;
  if (els.dishReviewsSheet?.open && dishReviewsDishId === dishId) {
    const inSheet = els.dishReviewsSheet.querySelector(`[data-action="${action}"][data-dish-id="${CSS.escape(dishId)}"]`);
    if (inSheet) return inSheet;
  }
  return els.detailPanel?.querySelector(`[data-action="${action}"][data-dish-id="${CSS.escape(dishId)}"]`) ?? null;
}

function afterDialogFocusRestore(focus) {
  requestAnimationFrame(() => requestAnimationFrame(focus));
}

function closeDishActionSheet({ restoreFocus = true } = {}) {
  cancelAnimationFrame(dishActionFocusFrame);
  dishActionFocusFrame = 0;
  const dishId = dishActionDishId;
  const returnTarget = dishActionReturnFocus;
  dishActionDishId = null;
  dishActionReturnFocus = null;
  els.dishActionSheet?.close();
  if (!restoreFocus) return;
  afterDialogFocusRestore(() => {
    if (document.querySelector("dialog[open]")) return;
    const target = liveDishControl(dishId, "open-dish-actions", returnTarget) ?? els.detailPanel?.querySelector('[data-action="add-dish"]');
    target?.focus?.({ preventScroll: true });
  });
}

function openDishActionMenu(dishId, opener = document.activeElement) {
  const dish = dishById(dishId);
  if (!dish || !canManageDish(dish)) return;
  dishActionDishId = dishId;
  dishActionReturnFocus = opener;
  setActionHeading(els.dishActionTitle, dish.name, galleryPhotos(dish)[0]);
  // Give WebKit's native dialog the actual invoker to restore on close.
  if (!els.dishActionSheet?.open && opener?.isConnected && opener !== document.body) {
    opener.focus?.({ preventScroll: true });
  }
  openAnchoredMenuDialog(els.dishActionSheet, opener, 300);
  cancelAnimationFrame(dishActionFocusFrame);
  dishActionFocusFrame = requestAnimationFrame(() => {
    dishActionFocusFrame = 0;
    if (els.dishActionSheet?.open) {
      els.dishActionSheet.querySelector(".place-action-item:not([hidden])")?.focus();
    }
  });
  navigator.vibrate?.(12);
}

const reviewFilters = new Map();
const expandedReviewKeys = new Set();
const expandedGoodToKnow = new Set();

function getReviewFilter(scopeKey) {
  return reviewFilters.get(scopeKey) ?? "all";
}

function syncReviewFilterButtons(container, filter, { immediate = false } = {}) {
  for (const button of container.querySelectorAll('.review-filter-pill')) {
    const selected = button.dataset.reviewFilter === filter;
    button.classList.toggle('is-active', selected);
    if (button.getAttribute('aria-pressed') !== String(selected)) button.setAttribute('aria-pressed', String(selected));
  }
  const track = container.querySelector('.review-filter-pills');
  if (track) {
    const slot = container === els.dishReviewsBody || container === els.dishReviewsSheet
      ? "dishReviewsFilter"
      : "restaurantReviewsFilter";
    syncSegmentedSlot(slot, track, {
      itemSelector: ".review-filter-pill",
      variant: "strong"
    }, { immediate });
  }
}

function changeReviewFilter(target, container, update) {
  const { reviewScope: scope, reviewFilter: filter } = target.dataset;
  if (!scope || !filter || getReviewFilter(scope) === filter) return;
  const restoreFocus = target === document.activeElement;
  reviewFilters.set(scope, filter);
  syncReviewFilterButtons(container, filter);
  update();
  if (restoreFocus && !target.isConnected) {
    container.querySelector('.review-filter-pill[aria-pressed="true"]')?.focus({ preventScroll: true });
  }
}

function reviewDistributionCounts(ratings) {
  const counts = [0, 0, 0, 0, 0]; // 5★ down to 1★
  for (const entry of ratings) {
    const idx = Math.max(0, Math.min(4, 5 - Math.round(Number(entry.rating) || 0)));
    counts[idx] += 1;
  }
  return counts;
}

function renderRatingSnapshotMarkup({ avg, ratings, writtenCount, scopeKey, includeHighest = false, compact = false }) {
  if (ratings.length < 3 || avg === null) return "";
  const histogramThreshold = compact ? 6 : 5;
  const pills = [
    ["all", `All ${ratings.length}`],
    ["written", `Written ${writtenCount}`],
    ["recent", "Recent"],
    ...(includeHighest ? [["highest", "Highest"]] : [])
  ].map(([key, label]) => `<button type="button" class="review-filter-pill" data-action="set-review-filter" data-review-scope="${escapeHtml(scopeKey)}" data-review-filter="${key}" aria-pressed="false">${label}</button>`).join("");

  if (ratings.length < histogramThreshold) {
    const compactSummary = compact
      ? ""
      : `<div class="rating-snapshot-compact">
          <span class="rating-snapshot-sub">${ratings.length} ratings · ${writtenCount} written</span>
        </div>`;
    return `${compactSummary}<div class="review-filter-pills" role="group" aria-label="Filter reviews">${pills}</div>`;
  }

  const counts = reviewDistributionCounts(ratings);
  const bars = [5, 4, 3, 2, 1].map((star, idx) => {
    const c = counts[idx];
    const pct = ratings.length ? Math.round((c / ratings.length) * 100) : 0;
    return `<div class="rating-dist-row">
      <span class="rating-dist-star">${star}</span>
      <span class="rating-dist-track" aria-hidden="true"><span class="rating-dist-fill" style="width:${pct}%"></span></span>
      <span class="rating-dist-count">${c}</span>
    </div>`;
  }).join("");

  return `
    <div class="rating-snapshot-card">
      <div class="rating-snapshot-left">
        <strong class="reviews-overview-number">${formatRating(avg)}</strong>
        ${starsMarkup(avg)}
        <span class="rating-snapshot-sub">${ratings.length} ratings · ${writtenCount} written</span>
      </div>
      <div class="rating-snapshot-bars" aria-label="Rating breakdown">${bars}</div>
    </div>
    <div class="review-filter-pills" role="group" aria-label="Filter reviews">${pills}</div>
  `;
}

let restaurantReviewsId = null;
let restaurantReviewsSummaryMarkup = "";

function paintReviewList(list, markup) {
  if (list._reviewMarkup === markup) return;
  const active = document.activeElement;
  const focused = list.contains(active);
  const key = focused ? active.dataset.reviewKey : null;
  list.innerHTML = markup;
  list._reviewMarkup = markup;
  if (focused) {
    const toggle = key && list.querySelector(`[data-review-key="${CSS.escape(key)}"]`);
    (toggle || list).focus({ preventScroll: true });
  }
}

function renderRestaurantReviewsSheet() {
  const restaurant = restaurantById(restaurantReviewsId);
  if (!restaurant || restaurant.id !== currentRestaurant()?.id) { closeRestaurantReviewsSheet(); return; }
  const ratings = restaurantRatings(restaurant);
  const avg = averageRating(restaurant);
  const writtenCount = ratings.filter(entry => entry.notes?.trim()).length;
  const canReview = state.canEdit || !canUseSupabase;
  const mine = myRestaurantRatingEntry(restaurant);

  if (els.restaurantReviewsOverview && els.restaurantReviewsSummary) {
    // Only render standalone summary banner when >= 3 ratings; < 3 already shows ★ in Place Header.
    els.restaurantReviewsOverview.hidden = ratings.length < 3;
    const scopeKey = `restaurant:${restaurant.id}`;
    const markup = renderRatingSnapshotMarkup({ avg, ratings, writtenCount, scopeKey, includeHighest: true });
    const summary = els.restaurantReviewsSummary;
    if (markup !== restaurantReviewsSummaryMarkup) {
      const active = document.activeElement;
      const filter = summary.contains(active) ? active.dataset.reviewFilter : null;
      summary.innerHTML = markup;
      restaurantReviewsSummaryMarkup = markup;
      if (filter) {
        const replacement = summary.querySelector(`[data-review-filter="${CSS.escape(filter)}"]`) ?? els.restaurantReviewsBody;
        replacement.focus({ preventScroll: true });
      }
      syncReviewFilterButtons(summary, getReviewFilter(scopeKey), { immediate: true });
    } else {
      syncReviewFilterButtons(summary, getReviewFilter(scopeKey));
    }
  }

  const write = document.querySelector("#restaurantReviewsWriteButton");
  if (write) {
    // Floating #detailFab is the single primary write/edit action on Place Detail Reviews.
    write.hidden = true;
  }

  paintReviewList(els.restaurantReviewsBody, renderRatingsBreakdown(restaurant));
  document.querySelector("#restaurantReviewsPlace").textContent = restaurant.name;
}
function restaurantReviewsActive() { return currentDetailSection() === 'reviews'; }
function photoLibraryActive() { return currentDetailSection() === 'photos'; }
function openRestaurantReviewsSheet(opener = document.activeElement, animate = true) {
  selectDetailSection('reviews', {opener, animate});
}
function closeRestaurantReviewsSheet() { selectDetailSection('dishes'); }

function syncDishSheetScrollState() {
  const card = els.dishReviewsCard;
  const body = els.dishReviewsBody;
  const mini = els.dishSheetMiniHeader;
  const miniClose = els.closeDishMiniHeader;
  const topActions = card?.querySelector(".dish-sheet-header-actions");
  if (!els.dishReviewsSheet?.open || !card || !body) return;
  const top = body.scrollTop;
  const scrolled = top > 220;
  // Growing the sheet can clamp scrollTop below the expansion threshold.
  const expanded = top > (card.classList.contains("is-dish-sheet-expanded") ? 32 : 220);
  card.classList.toggle("is-dish-sheet-expanded", expanded);
  if (card.classList.contains("is-dish-sheet-scrolled") === scrolled) return;
  card.classList.toggle("is-dish-sheet-scrolled", scrolled);
  if (mini) {
    mini.setAttribute("aria-hidden", String(!scrolled));
    mini.classList.toggle("is-visible", scrolled);
  }
  if (miniClose) {
    miniClose.tabIndex = scrolled ? 0 : -1;
  }
  if (topActions) {
    const focusInsideTop = scrolled && topActions.contains(document.activeElement);
    topActions.inert = scrolled;
    topActions.setAttribute("aria-hidden", String(scrolled));
    if (focusInsideTop) miniClose?.focus({ preventScroll: true });
  }
}

function closeDishReviewsSheet({restoreFocus = true} = {}) {
  if (!els.dishReviewsSheet?.open) return;
  const dishId = dishReviewsDishId;
  const target = dishReviewsReturnFocus;
  dishReviewsDishId = null;
  dishReviewsReturnFocus = null;
  els.dishReviewsSheet.close();
  afterOverlayExit(els.dishReviewsSheet, () => {
    els.dishReviewsCard?.classList.remove("is-dish-sheet-scrolled", "is-dish-sheet-expanded");
    els.dishSheetMiniHeader?.classList.remove("is-visible");
    els.dishSheetMiniHeader?.setAttribute("aria-hidden", "true");
    if (els.closeDishMiniHeader) els.closeDishMiniHeader.tabIndex = -1;
    const topActions = els.dishReviewsCard?.querySelector(".dish-sheet-header-actions");
    if (topActions) {
      topActions.inert = false;
      topActions.setAttribute("aria-hidden", "false");
    }
  });
  if (!restoreFocus) return;
  afterDialogFocusRestore(() => {
    if (!els.dishReviewsSheet.open) liveDishControl(dishId, "open-dish-reviews", target)?.focus({ preventScroll: true });
  });
}

const dishPhotoPositions = new Map();
const dishVerdictSeq = new Map();
let skipDishSheetRebuildForId = null;

function dishPhotoContributorName(photo) {
  const name = String(photo?.contributorName ?? "").trim();
  if (!name || name === "Contributor unknown") return "";
  return name;
}

function restoreDishDetailPhotoPosition(dishId) {
  const track = els.dishReviewsBody?.querySelector(".dish-photo-track");
  const width = track?.clientWidth ?? 0;
  if (!width) return;
  const saved = dishPhotoPositions.get(dishId) ?? 0;
  const index = Math.max(0, Math.min(track.children.length - 1, saved));
  if (Math.abs(track.scrollLeft - index * width) > 1) track.scrollLeft = index * width;
  syncDishCarouselPosition(track, index);
  syncDishDetailPhotoMeta(track, index);
}

function syncDishDetailPhotoMeta(track, index) {
  if (!dishReviewsDishId) return;
  dishPhotoPositions.set(dishReviewsDishId, index);
  const carousel = track.closest(".dish-detail-carousel");
  const chip = carousel?.querySelector("[data-dish-photo-chip]");
  const contributor = track.children[index]?.dataset.photoContributor ?? "";
  if (chip) {
    const caption = contributor ? `Photo · ${contributor}` : "";
    if (chip.textContent !== caption) chip.textContent = caption;
    chip.hidden = !contributor;
  }
  carousel?.querySelectorAll(".dish-photo-dot").forEach((dot, i) => dot.classList.toggle("is-active", i === index));
}

function renderDishDetailSheet(dish) {
  if (!dish || !els.dishReviewsSheet) return;
  const photos = galleryPhotos(dish);
  const ratings = dishRatings(dish);
  const avg = averageDishRating(dish);
  const count = ratings.length;
  const writtenCount = ratings.filter((entry) => entry.notes?.trim()).length;
  const canReview = state.canEdit || !canUseSupabase;
  const canOpenMore = canManageDish(dish);
  const hasPhotos = photos.length > 0;
  const myReview = myDishReviewEntry(dish);

  els.dishReviewsCard?.classList.toggle("has-dish-photo", hasPhotos);

  if (els.dishMiniTitle) els.dishMiniTitle.textContent = dish.name;
  if (els.dishMiniRating) {
    if (avg !== null) {
      els.dishMiniRating.textContent = `★ ${formatRating(avg)} (${count})`;
      els.dishMiniRating.hidden = false;
    } else {
      els.dishMiniRating.textContent = "";
      els.dishMiniRating.hidden = true;
    }
  }

  if (els.dishDetailMoreButton) {
    els.dishDetailMoreButton.hidden = !canOpenMore;
    els.dishDetailMoreButton.dataset.dishId = dish.id;
    els.dishDetailMoreButton.setAttribute("aria-label", `More actions for ${dish.name}`);
  }

  const photoCarousel = hasPhotos
    ? `<div class="dish-carousel dish-detail-carousel" role="group" aria-label="${escapeHtml(dish.name)} photos">
        <div class="dish-photo-track">${photos.map((photo, index) => {
          const contributor = dishPhotoContributorName(photo);
          return `<button class="dish-gallery-cover" type="button" data-sheet-swipe data-action="dish-gallery" data-dish-id="${dish.id}" data-photo-id="${escapeHtml(photo.id)}" data-photo-contributor="${escapeHtml(contributor)}" aria-label="View photo ${index + 1} of ${photos.length} of ${escapeHtml(dish.name)}"><img class="dish-photo" src="${escapeHtml(displayPhotoSrc(photo, "thumb"))}"${photoSrcSet(photo) ? ` srcset="${escapeHtml(photoSrcSet(photo))}" sizes="(max-width: 980px) calc(100vw - 32px), 520px"` : ""} alt="${escapeHtml(dish.name)}" loading="lazy" decoding="async" width="640" height="480" /></button>`;
        }).join("")}</div>
        <span class="dish-photo-contributor-chip" data-dish-photo-chip hidden></span>
        ${photos.length > 1 ? `<div class="dish-photo-dots" aria-hidden="true">${photos.map(() => '<span class="dish-photo-dot"></span>').join("")}</div>
        <div class="dish-photo-pagination"><button type="button" data-action="dish-photo-prev" aria-label="Previous dish photo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg></button><span data-photo-position>1 / ${photos.length}</span><button type="button" data-action="dish-photo-next" aria-label="Next dish photo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m10 6 6 6-6 6"/></svg></button></div>` : ""}
      </div>`
    : "";

  const scorePill = avg !== null
    ? `<span class="dish-sheet-score-pill"><span class="rating-pill-star" aria-hidden="true">★</span><strong>${formatRating(avg)}</strong><span class="dish-score-count">(${count})</span></span>`
    : `<span class="dish-sheet-score-pill dish-sheet-score-pill--empty">No ratings</span>`;
  const currentVerdict = normalizeDishVerdict(dish.verdict);
  const verdictRowMarkup = canOpenMore
    ? `<div class="dish-sheet-verdict-section">
        <span class="dish-sheet-verdict-label" id="dishSheetVerdictLabel">Dish tag</span>
        <div class="dish-sheet-verdict-bar" role="group" aria-labelledby="dishSheetVerdictLabel">
          ${DISH_VERDICTS.map((item) => `<button type="button" class="verdict-choice verdict-choice--${item.value}${currentVerdict === item.value ? " is-selected" : ""}" data-action="quick-dish-verdict" data-dish-id="${dish.id}" data-verdict="${item.value}" aria-pressed="${currentVerdict === item.value}">${escapeHtml(item.label)}</button>`).join("")}
        </div>
      </div>`
    : currentVerdict
      ? `<div class="dish-sheet-verdict-readonly">${renderDishVerdictBadge(currentVerdict)}</div>`
      : "";

  const scopeKey = `dish:${dish.id}`;
  const snapshotMarkup = renderRatingSnapshotMarkup({
    avg,
    ratings,
    writtenCount,
    scopeKey,
    compact: true
  });
  const likesMarkup = renderDishLikes(dish);
  const reviewsMarkup = renderDishRatingsFullList(dish);
  const body = els.dishReviewsBody;
  if (body) {
    const sameDish = body.dataset.renderedDishId === dish.id;
    const previousTrack = body.querySelector(".dish-photo-track");
    const width = sameDish ? previousTrack?.clientWidth ?? 0 : 0;
    if (width) dishPhotoPositions.set(dish.id, Math.round(previousTrack.scrollLeft / width));
    const prevScroll = sameDish ? body.scrollTop : 0;
    const active = sameDish && body.contains(document.activeElement) ? document.activeElement : null;
    body.dataset.renderedDishId = dish.id;
    reconcileDetailMarkup(body, `
      ${photoCarousel}
      <div class="dish-sheet-identity">
        <div class="dish-sheet-title-row">
          <h2 id="dishReviewsTitle">${escapeHtml(dish.name)}</h2>
          ${scorePill}
        </div>
        ${verdictRowMarkup}
      </div>
      ${likesMarkup ? `<div class="dish-detail-likes-wrap">${likesMarkup}</div>` : ""}
      ${snapshotMarkup ? `<div class="dish-sheet-snapshot-wrap">${snapshotMarkup}</div>` : ""}
      <div class="dish-detail-reviews-wrap" tabindex="-1">
        ${reviewsMarkup}
      </div>
    `);
    syncReviewFilterButtons(body, getReviewFilter(scopeKey));
    syncSegmentedSlot("dishSheetVerdict", body.querySelector(".dish-sheet-verdict-bar"), {
      itemSelector: ".verdict-choice",
      variant: "tonal"
    }, { immediate: !sameDish });
    syncSegmentedSlot("dishReviewsFilter", body.querySelector(".review-filter-pills"), {
      itemSelector: ".review-filter-pill",
      variant: "strong"
    }, { immediate: !sameDish });
    mountDishCarousels(body);
    if (body.querySelector(".dish-photo-track") !== previousTrack || !sameDish) restoreDishDetailPhotoPosition(dish.id);
    if (body.scrollTop !== prevScroll) body.scrollTop = prevScroll;
    if (active && !active.isConnected) {
      const { action, photoId, reviewKey, reviewFilter, reviewEmail, verdict } = active.dataset;
      const replacement = action && [...body.querySelectorAll("[data-action]")].find(control =>
        control.dataset.action === action && control.dataset.photoId === photoId
        && control.dataset.reviewKey === reviewKey && control.dataset.reviewFilter === reviewFilter
        && control.dataset.reviewEmail === reviewEmail && control.dataset.verdict === verdict);
      (replacement || body.querySelector(".dish-detail-reviews-wrap"))?.focus({ preventScroll: true });
    }
    syncDishSheetScrollState();
  }

  if (els.dishReviewsWriteButton) {
    els.dishReviewsWriteButton.hidden = !canReview;
    els.dishReviewsWriteButton.textContent = !myReview
      ? "Rate dish"
      : (myReview.notes?.trim() ? "Edit review" : "Add a note");
    els.dishReviewsWriteButton.classList.toggle("is-tonal-review", Boolean(myReview));
  }
  if (els.dishDetailSecondaryActions) {
    reconcileDetailMarkup(els.dishDetailSecondaryActions, canReview
      ? `${renderDishLikeAction(dish, { compactCount: true })}<button class="secondary-action compact dish-detail-cmd" type="button" data-action="contribute-dish-photos" data-dish-id="${dish.id}" aria-haspopup="dialog" aria-controls="photoContributionModal" aria-label="Add photos"><span>Add photo</span></button>`
      : "");
  }
  if (els.dishDetailFooter) {
    els.dishDetailFooter.hidden = !canReview;
  }
}

function updateDishReviewList(dish) {
  const body = els.dishReviewsBody;
  const list = body.querySelector(".dish-detail-reviews-wrap");
  if (!list) return;
  const top = body.scrollTop;
  // Give shorter results enough room to keep the filters at their current position.
  const minHeight = top + body.clientHeight - (body.scrollHeight - list.offsetHeight);
  list.style.minHeight = `${Math.max(0, minHeight)}px`;
  paintReviewList(list, renderDishRatingsFullList(dish));
  body.scrollTop = top;
  syncDishSheetScrollState();
}

function openDishReviewsSheet(dishId, opener = document.activeElement) {
  const dish = dishById(dishId);
  if (!dish) return;

  prepareOverlayOpen(els.dishReviewsSheet);
  const isDifferentDish = dishReviewsDishId !== dishId;
  dishReviewsDishId = dishId;
  dishReviewsReturnFocus = opener;
  renderDishDetailSheet(dish);
  if (!els.dishReviewsSheet?.open) {
    if (isDifferentDish && els.dishReviewsBody) els.dishReviewsBody.scrollTop = 0;
    els.dishReviewsSheet?.showModal();
    syncSegmentedSlot("dishSheetVerdict", els.dishReviewsBody?.querySelector(".dish-sheet-verdict-bar"), {
      itemSelector: ".verdict-choice",
      variant: "tonal"
    }, { immediate: true });
    syncSegmentedSlot("dishReviewsFilter", els.dishReviewsBody?.querySelector(".review-filter-pills"), {
      itemSelector: ".review-filter-pill",
      variant: "strong"
    }, { immediate: true });
    restoreDishDetailPhotoPosition(dish.id);
    syncDishSheetScrollState();
    navigator.vibrate?.(12);
  }
}

function restaurantReviewDraftKey() {
  return restaurantRatingRestaurantId ? `foodlog-restaurant-review-draft-v1:${currentRaterIdentity().email.toLowerCase()}:${restaurantRatingRestaurantId}` : '';
}

function saveRestaurantReviewDraft() {
  if (!els.restaurantRatingModal.open) return;
  const result = safeStorageWrite(sessionStorage, restaurantReviewDraftKey(), JSON.stringify({
    rating: els.restaurantRatingInput.value === 'none' ? null : Number(els.restaurantRatingInput.value),
    notes: els.restaurantRatingNotesInput.value,
    savedAt: new Date().toISOString(), sourceUpdatedAt: restaurantReviewBaseVersion
  }));
  showDraftStatus(document.querySelector('#restaurantReviewDraftStatus'), result.ok ? 'Draft saved in this tab' : 'Draft could not be saved',
    result.ok ? 'It stays here until you save or discard it.' : 'Keep this window open and copy your writing before leaving.');
  document.querySelector('#discardRestaurantReviewDraft').hidden = !result.ok;
}

function clearRestaurantReviewDraft() {
  const key = restaurantReviewDraftKey();
  if (key) sessionStorage.removeItem(key);
  dirtyForms.delete(els.restaurantRatingForm);
  hideDraftStatus(document.querySelector('#restaurantReviewDraftStatus'));
  document.querySelector('#discardRestaurantReviewDraft').hidden = true;
}

function closeRestaurantRatingModal({ returnToAddButton = false, swipeOffset = 0, saved = false } = {}) {
  if (!els.restaurantRatingModal?.open || (!saved && state.submitting.has("restaurant-rating"))) return false;
  const returningToAddButton = canReturnFabSheet(els.restaurantRatingModal, {
    returnToTrigger: returnToAddButton,
    phoneLayout: phoneChoiceLayout.matches,
    reducedMotion: prefersReducedMotion()
  });
  if (swipeOffset && !returningToAddButton) return false;
  if (dirtyForms.has(els.restaurantRatingForm)) saveRestaurantReviewDraft();
  restaurantRatingRestaurantId = null;
  dirtyForms.delete(els.restaurantRatingForm);
  if (returningToAddButton) {
    prepareFabSheetClose(els.restaurantRatingModal, { swipeOffset });
  }
  els.restaurantRatingModal.close();
  afterOverlayExit(els.restaurantRatingModal, () => {
    clearFabSheetMotion(els.restaurantRatingModal);
    els.restaurantRatingForm.reset();
    clearFormValidation(els.restaurantRatingForm, els.restaurantRatingErrorSummary);
    setFormPending(els.restaurantRatingForm, false, "");
  });
  if (restaurantReviewsActive()) {
    afterDialogFocusRestore(() => {
      if (els.restaurantRatingModal.open || !restaurantReviewsActive() || document.querySelector("dialog[open]")) return;
      const target = (!els.detailFab?.hidden ? els.detailFab : null)
        ?? els.restaurantReviewsBody?.querySelector('[data-own-review] [data-action="review-actions"]')
        ?? els.restaurantReviewsBody?.querySelector('[data-action="write-restaurant-rating"]');
      target?.focus({ preventScroll: true });
    });
  }
  return true;
}

function openRestaurantRatingModal(restaurantId = currentRestaurant()?.id, { addButton = null } = {}) {
  if (!requireEditor()) return;
  const restaurant = restaurantById(restaurantId);
  if (!restaurant) return;

  prepareOverlayOpen(els.restaurantRatingModal);
  const addButtonBounds = addButton?.getBoundingClientRect();
  clearFabSheetMotion(els.restaurantRatingModal);
  const mine = myRestaurantRatingEntry(restaurant);
  const identity = currentRaterIdentity();
  restaurantRatingRestaurantId = restaurant.id;
  els.restaurantRatingEyebrow.textContent = restaurant.name;
  const isOrderIn = restaurantIsOrderIn(restaurant);
  els.restaurantRatingTitle.textContent = mine ? "Edit your review" : isOrderIn ? "Log order & review" : "Add your review";
  els.restaurantRatingIdentity.textContent = `Reviewing as ${identity.name}. This stays separate from everyone else’s.`;
  setRestaurantRatingValue(mine ? Number(mine.rating) : null);
  els.restaurantRatingNotesInput.value = mine?.notes ?? "";
  restaurantReviewBaseVersion = mine?.updatedAt ?? null;
  const draft = parseDishReviewDraft(sessionStorage.getItem(restaurantReviewDraftKey()));
  if (draft) {
    restaurantReviewBaseVersion = draft.sourceUpdatedAt;
    setRestaurantRatingValue(draft.rating);
    els.restaurantRatingNotesInput.value = draft.notes;
    const changed = String(draft.sourceUpdatedAt) !== String(mine?.updatedAt ?? null);
    showDraftStatus(document.querySelector('#restaurantReviewDraftStatus'), 'Draft restored from this tab',
      changed ? 'The saved review changed. Copy your draft or discard it to load the latest review.' : 'Your unsaved rating and notes are back in the form.');
    document.querySelector('#discardRestaurantReviewDraft').hidden = false;
  } else {
    hideDraftStatus(document.querySelector('#restaurantReviewDraftStatus'));
    document.querySelector('#discardRestaurantReviewDraft').hidden = true;
  }
  els.trashMyRestaurantRating.hidden = !mine;
  clearFormValidation(els.restaurantRatingForm, els.restaurantRatingErrorSummary);
  setFormPending(els.restaurantRatingForm, false, "");
  if (!els.restaurantRatingModal.open) {
    els.restaurantRatingModal.showModal();
    startFabSheetOpen(els.restaurantRatingModal, addButtonBounds, addButton);
  }
  requestAnimationFrame(() => {
    if (els.restaurantRatingModal.open && restaurantRatingRestaurantId === restaurant.id) els.restaurantRatingStarsRow?.focus({ preventScroll: true });
  });
}

async function saveRestaurantRating(event) {
  event.preventDefault();
  clearFormValidation(els.restaurantRatingForm, els.restaurantRatingErrorSummary);
  const restaurant = restaurantById(restaurantRatingRestaurantId);
  if (!restaurant) {
    els.restaurantRatingErrorSummary.innerHTML = "<strong>Could not find this restaurant</strong><p>Close this window, reopen the place, and try again.</p>";
    els.restaurantRatingErrorSummary.hidden = false;
    return;
  }

  const ratingValue = els.restaurantRatingInput.value === "none"
    ? null
    : Number(els.restaurantRatingInput.value);
  if (ratingValue === null) {
    els.restaurantRatingErrorSummary.innerHTML = "<strong>Choose a rating</strong><p>Select at least half a star before saving your rating.</p>";
    els.restaurantRatingErrorSummary.hidden = false;
    els.restaurantRatingErrorSummary.focus();
    return;
  }

  const existing = myRestaurantRatingEntry(restaurant);
  if (String(existing?.updatedAt ?? null) !== String(restaurantReviewBaseVersion)) {
    els.restaurantRatingErrorSummary.innerHTML = '<strong>The saved review changed</strong><p>Your draft is kept. Copy it or discard the draft to load the latest review before saving.</p>';
    els.restaurantRatingErrorSummary.hidden = false;
    els.restaurantRatingErrorSummary.focus();
    return;
  }
  const notes = els.restaurantRatingNotesInput.value.trim();
  const isOrderIn = restaurantIsOrderIn(restaurant);
  try {
    await withSubmission("restaurant-rating", els.restaurantRatingForm, async () => {
      const { email, name } = currentRaterIdentity();
      let updatedOrderedBy = null;
      if (isOrderIn) {
        const currentOrdered = restaurantOrderedBy(restaurant);
        const alreadyOrdered = currentOrdered.some((entry) => entry.toLowerCase() === String(name).toLowerCase());
        if (!alreadyOrdered) {
          updatedOrderedBy = [...currentOrdered, name || "Ordered"];
        }
      }
      if (state.remoteReady) {
        await saveMyRatingRemote(restaurant.id, ratingValue, notes);
        if (updatedOrderedBy && state.orderInReady !== false) {
          try {
            const { data, error } = await client.rpc("record_restaurant_order", {
              p_restaurant_id: restaurant.id,
              p_actor_name: name || ""
            });
            if (!error && Array.isArray(data)) {
              updatedOrderedBy = data;
            } else if (error && ["PGRST202", "42883"].includes(error.code) && canManageRestaurant(restaurant)) {
              await client.from("restaurants").update({ ordered_by: updatedOrderedBy }).eq("id", restaurant.id).is("deleted_at", null);
            }
          } catch {
            // Rating already saved; order attribution will retry on next action if restricted.
          }
        }
        await loadRemoteData();
        const cachedRestaurant = restaurantById(restaurant.id) ?? restaurant;
        if (updatedOrderedBy) cachedRestaurant.orderedBy = updatedOrderedBy;
        applyMyRatingLocal(cachedRestaurant, ratingValue, notes);
        saveLocalData();
        render();
      } else {
        if (updatedOrderedBy) restaurant.orderedBy = updatedOrderedBy;
        applyMyRatingLocal(restaurant, ratingValue, notes);
        recordLocalActivity(existing ? "edit" : "create", "restaurant_rating", `${restaurant.id}:${email}`);
        saveLocalData();
        render();
      }
      clearRestaurantReviewDraft();
      closeRestaurantRatingModal({ saved: true });
      showToast(existing ? "Your review was updated" : isOrderIn ? "Order and review saved" : "Your review was added");
    });
  } catch (error) {
    console.error("Restaurant rating save failed", error);
    els.restaurantRatingErrorSummary.innerHTML = `<strong>Could not save your rating</strong><p>${escapeHtml(error.message)}</p>`;
    els.restaurantRatingErrorSummary.hidden = false;
    els.restaurantRatingErrorSummary.focus();
  }
}

async function trashMyRestaurantRating() {
  const id = restaurantRatingRestaurantId;
  try {
    await withSubmission('restaurant-rating', els.restaurantRatingForm, async () => {
      await trashOwnReview({ type: 'restaurant', id, email: currentRaterIdentity().email });

      clearRestaurantReviewDraft();
      closeRestaurantRatingModal({ saved: true });
    });
  } catch (error) {
    els.restaurantRatingErrorSummary.textContent = `Could not move your review to Trash: ${error.message}`;
    els.restaurantRatingErrorSummary.hidden = false;
    els.restaurantRatingErrorSummary.focus();
  }
}

function ownReviewRecord(context, active = true) {
  if (!context || context.email.toLowerCase() !== currentRaterIdentity().email.toLowerCase() || (canUseSupabase && !state.canEdit)) return null;
  const parent = context.type === 'dish'
    ? dishById(context.id, context.restaurantId ? restaurantById(context.restaurantId) : currentRestaurant())
    : restaurantById(context.id);
  if (!parent || parent.deletedAt) return null;
  const record = (parent.ratings ?? []).find(entry => entry.email.toLowerCase() === context.email.toLowerCase());
  return record && (!active || !record.deletedAt) ? { parent, record } : null;
}

async function trashOwnReview(context) {
  if (!requireEditor()) throw new Error('Editing access is required.');
  const found = ownReviewRecord(context);
  if (!found) throw new Error('This review is no longer available.');
  if (canUseSupabase && !state.remoteReady) throw new Error('Reconnect to Cloud before moving a review to Trash.');
  const deletedAt = new Date().toISOString();
  const undo = { ...context, deletedAt };
  if (state.remoteReady) await updateOwnReviewTrash(client, undo);
  Object.assign(found.record, trashRecord(found.record, context.email, deletedAt));
  found.parent.updatedAt = Date.now();
  if (!state.remoteReady) recordLocalActivity('trash', context.type === 'dish' ? 'dish_rating' : 'restaurant_rating', `${context.id}:${context.email}`);
  saveLocalData();
  render();
  showToast('Your review was moved to Trash', () => undoOwnReview(undo));
  // A failed refresh must not hide the successful operation or its recovery action.
  if (state.remoteReady) void loadRemoteData().catch(() => {});
}

async function undoOwnReview(context) {
  if (!requireEditor()) throw new Error('Editing access is required.');
  if (context.email.toLowerCase() !== currentRaterIdentity().email.toLowerCase()) throw new Error('Sign in as the review author to undo.');
  if (canUseSupabase && !state.remoteReady) throw new Error('Reconnect to Cloud.');
  const found = ownReviewRecord(context, false);
  if (state.remoteReady) {
    await updateOwnReviewTrash(client, context, true);
    await loadRemoteData();
  } else {
    if (!found || found.record.deletedAt !== context.deletedAt) throw new Error('This review changed; its newer version was kept.');
    Object.assign(found.record, restoreRecord(found.record));
    found.parent.updatedAt = Date.now();
    recordLocalActivity('restore', context.type === 'dish' ? 'dish_rating' : 'restaurant_rating', `${context.id}:${context.email}`);
    saveLocalData();
    render();
  }
  showToast('Your review was restored');
}

function reviewActionsButton(type, id, email, { moderation = false, label = "" } = {}) {
  const ariaLabel = moderation
    ? `Actions for ${escapeHtml(label || email)}'s review`
    : "Actions for your review";
  const moderationAttrs = moderation
    ? ` data-review-moderation="true" data-review-author="${escapeHtml(label || email)}"`
    : "";
  return `<button class="review-more-action" type="button" data-action="review-actions" data-review-type="${type}" data-review-id="${escapeHtml(id)}" data-review-email="${escapeHtml(email)}"${moderationAttrs} aria-label="${ariaLabel}" aria-haspopup="dialog" aria-controls="reviewActionSheet"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button>`;
}

function moderationReviewRecord(context) {
  if (!context || !isSuperuser()) return null;
  const parent = context.type === 'dish'
    ? dishById(context.id, context.restaurantId ? restaurantById(context.restaurantId) : currentRestaurant())
    : restaurantById(context.id);
  if (!parent || parent.deletedAt) return null;
  const record = (parent.ratings ?? []).find(entry => entry.email.toLowerCase() === context.email.toLowerCase() && !entry.deletedAt);
  return record ? { parent, record } : null;
}

function openOwnReviewActions(target) {
  const moderation = target.dataset.reviewModeration === "true";
  const context = {
    type: target.dataset.reviewType, id: target.dataset.reviewId, email: target.dataset.reviewEmail,
    restaurantId: currentRestaurant()?.id,
    moderation,
    author: target.dataset.reviewAuthor || ""
  };
  const found = moderation ? moderationReviewRecord(context) : ownReviewRecord(context);
  if (!found) return;
  const sheet = document.querySelector('#reviewActionSheet');
  const editButton = document.querySelector('#editOwnReview');
  const trashButton = document.querySelector('#trashOwnReview');
  reviewActionContext = { ...context, opener: target.closest('[data-own-review]')?.querySelector('.review-more-action') ?? target };
  const authorLabel = context.author || ratingLabelFor(found.record);
  document.querySelector('#reviewActionTitle').textContent = moderation
    ? `${authorLabel}'s review · ${found.parent.name}`
    : `Your review · ${found.parent.name}`;
  if (editButton) editButton.hidden = moderation;
  if (!sheet?.open && reviewActionContext.opener?.isConnected && reviewActionContext.opener !== document.body) {
    reviewActionContext.opener.focus?.({ preventScroll: true });
  }
  openAnchoredMenuDialog(sheet, reviewActionContext.opener, 300);
  (moderation ? trashButton : editButton)?.focus();
}

function closeOwnReviewActions({ restoreFocus = true } = {}) {
  const context = reviewActionContext;
  document.querySelector('#reviewActionSheet').close();
  reviewActionContext = null;
  if (!restoreFocus) return context;
  afterDialogFocusRestore(() => {
    if (document.querySelector("dialog[open]")) return;
    const target = context?.opener?.isConnected
      ? context.opener
      : restaurantReviewsActive() && context?.type === 'restaurant'
        ? (!els.detailFab?.hidden ? els.detailFab : els.restaurantReviewsBody?.querySelector('[data-action="write-restaurant-rating"]'))
        : context?.type === 'dish'
          ? liveDishControl(context.id, 'open-dish-reviews')
          : els.detailPanel.querySelector('[data-action="write-restaurant-rating"]');
    target?.focus({ preventScroll: true });
  });
  return context;
}

function currentDishReviewDraftKey() {
  if (!dishReviewDishId) return "";
  return dishReviewDraftKey(dishReviewDishId, currentRaterIdentity().email);
}

function showDraftStatus(element, title, detail = "") {
  if (!element) return;
  const heading = document.createElement("strong");
  heading.textContent = title;
  element.replaceChildren(heading);
  if (detail) {
    const description = document.createElement("span");
    description.textContent = detail;
    element.append(description);
  }
  element.hidden = false;
  const notice = element.closest(".draft-notice");
  if (notice) notice.hidden = false;
}

function hideDraftStatus(element) {
  if (!element) return;
  element.hidden = true;
  element.textContent = "";
  const notice = element.closest(".draft-notice");
  if (notice) notice.hidden = true;
}

function readDishReviewDraft() {
  const key = currentDishReviewDraftKey();
  return key ? parseDishReviewDraft(sessionStorage.getItem(key)) : null;
}

function saveDishReviewDraft() {
  if (!els.dishReviewModal?.open || !dishReviewDishId) return;
  const dish = dishById(dishReviewDishId, restaurantById(dishReviewReturnContext?.restaurantId));
  const key = currentDishReviewDraftKey();
  if (!key) return;
  const payload = {
    rating: els.dishReviewRatingInput.value === "none" ? null : Number(els.dishReviewRatingInput.value),
    notes: els.dishReviewNotesInput.value,
    savedAt: new Date().toISOString(),
    sourceUpdatedAt: myDishReviewEntry(dish)?.updatedAt ?? null
  };
  const stored = safeStorageWrite(sessionStorage, key, JSON.stringify(payload));
  showDraftStatus(
    els.dishReviewDraftStatus,
    stored.ok ? "Draft saved in this tab" : "Draft could not be saved",
    stored.ok ? "It stays here until you save or discard it." : "Keep this window open and copy your writing before leaving."
  );
  els.discardDishReviewDraft.hidden = !stored.ok;
}

function clearDishReviewDraft() {
  const key = currentDishReviewDraftKey();
  if (key) sessionStorage.removeItem(key);
  hideDraftStatus(els.dishReviewDraftStatus);
  if (els.discardDishReviewDraft) els.discardDishReviewDraft.hidden = true;
}

let dishReviewReturnContext = null;
function closeDishReviewModal({ saved = false } = {}) {
  if (!els.dishReviewModal?.open || (!saved && state.submitting.has('dish-review'))) return;
  const closingDishId = dishReviewDishId;
  const returnContext = dishReviewReturnContext;
  dishReviewReturnContext = null;
  dishReviewDishId = null;
  dirtyForms.delete(els.dishReviewForm);
  els.dishReviewModal.close();
  afterOverlayExit(els.dishReviewModal, () => {
    els.dishReviewForm.reset();
    clearFormValidation(els.dishReviewForm, els.dishReviewErrorSummary);
    setFormPending(els.dishReviewForm, false, "");
    hideDraftStatus(els.dishReviewDraftStatus);
  });
  afterDialogFocusRestore(() => {
    if (els.dishReviewModal?.open) return;
    const opener = typeof returnContext?.opener === "function" ? returnContext.opener() : returnContext?.opener;
    liveDishControl(closingDishId, returnContext?.fromReviews ? 'open-dish-reviews' : 'write-dish-review',
      returnContext?.fromReviews ? null : opener)?.focus({ preventScroll: true });
  });
}

function openDishReviewModal(dishId, opener = document.activeElement) {
  if (!requireEditor()) return;
  const restaurant = currentRestaurant();
  const dish = dishById(dishId, restaurant);
  if (!dish) return;

  prepareOverlayOpen(els.dishReviewModal);
  const mine = myDishReviewEntry(dish);
  const identity = currentRaterIdentity();
  dishReviewReturnContext = { opener, fromReviews: Boolean(els.dishReviewsSheet?.open), restaurantId: restaurant.id };
  dishReviewDishId = dishId;
  if (els.dishReviewsSheet?.open) closeDishReviewsSheet({restoreFocus:false});
  if (els.dishReviewEyebrow) els.dishReviewEyebrow.textContent = dish.name;
  if (els.dishReviewTitle) els.dishReviewTitle.textContent = mine ? "Edit your review" : "Add your review";
  if (els.dishReviewIdentity) {
    els.dishReviewIdentity.textContent = `Posting as ${identity.name}. Your rating stays separate from everyone else’s.`;
  }
  setDishReviewRatingValue(mine ? Number(mine.rating) : null);
  if (els.dishReviewNotesInput) els.dishReviewNotesInput.value = mine?.notes ?? "";
  if (els.trashMyDishReview) els.trashMyDishReview.hidden = !mine;
  const draft = readDishReviewDraft();
  if (draft) {
    setDishReviewRatingValue(draft.rating);
    els.dishReviewNotesInput.value = draft.notes;
    showDraftStatus(
      els.dishReviewDraftStatus,
      "Draft restored from this tab",
      "Your unsaved rating and notes are back in the form."
    );
    els.discardDishReviewDraft.hidden = false;
  } else {
    hideDraftStatus(els.dishReviewDraftStatus);
    els.discardDishReviewDraft.hidden = true;
  }
  clearFormValidation(els.dishReviewForm, els.dishReviewErrorSummary);
  setFormPending(els.dishReviewForm, false, "");
  els.dishReviewModal?.showModal();
  requestAnimationFrame(() => {
    if (els.dishReviewModal.open && dishReviewDishId === dishId) els.dishReviewStarsRow?.focus({ preventScroll: true });
  });
}

async function saveDishReview(event) {
  event.preventDefault();
  clearFormValidation(els.dishReviewForm, els.dishReviewErrorSummary);
  const restaurantId = dishReviewReturnContext?.restaurantId;
  const dish = dishById(dishReviewDishId, restaurantById(restaurantId));
  if (!dish) {
    els.dishReviewErrorSummary.innerHTML = "<strong>Could not find this dish</strong><p>Close this window, reopen the dish, and try again.</p>";
    els.dishReviewErrorSummary.hidden = false;
    return;
  }

  const ratingValue = els.dishReviewRatingInput.value === "none"
    ? null
    : Number(els.dishReviewRatingInput.value);
  if (ratingValue === null) {
    els.dishReviewErrorSummary.innerHTML = "<strong>Choose a rating</strong><p>Select at least half a star before saving your review.</p>";
    els.dishReviewErrorSummary.hidden = false;
    els.dishReviewErrorSummary.focus();
    return;
  }

  const notes = els.dishReviewNotesInput.value.trim();
  const existing = myDishReviewEntry(dish);
  try {
    await withSubmission("dish-review", els.dishReviewForm, async () => {
      if (state.remoteReady) {
        await saveMyDishRatingRemote(dish.id, ratingValue, notes);
        await loadRemoteData();
        const cachedDish = dishById(dish.id, restaurantById(restaurantId)) ?? dish;
        applyMyDishRatingLocal(cachedDish, ratingValue, notes);
        saveLocalData();
        render();
      } else {
        applyMyDishRatingLocal(dish, ratingValue, notes);
        const { email } = currentRaterIdentity();
        recordLocalActivity(existing ? "edit" : "create", "dish_rating", `${dish.id}:${email}`, { dishId: dish.id });
        saveLocalData();
        render();
      }
      clearDishReviewDraft();
      closeDishReviewModal({ saved: true });
      showToast(existing ? "Your review was updated" : "Your review was added");
    });
  } catch (error) {
    console.error("Dish review save failed", error);
    els.dishReviewErrorSummary.innerHTML = `<strong>Could not save your review</strong><p>${escapeHtml(error.message)}</p>`;
    els.dishReviewErrorSummary.hidden = false;
    els.dishReviewErrorSummary.focus();
  }
}

async function trashMyDishReview() {
  try {
    await withSubmission('dish-review', els.dishReviewForm, async () => {
      await trashOwnReview({
        type: 'dish', id: dishReviewDishId, email: currentRaterIdentity().email,
        restaurantId: dishReviewReturnContext?.restaurantId
      });
      clearDishReviewDraft();
      closeDishReviewModal({ saved: true });
    });
  } catch (error) {
    els.dishReviewErrorSummary.textContent = `Could not move your review to Trash: ${error.message}`;
    els.dishReviewErrorSummary.hidden = false;
    els.dishReviewErrorSummary.focus();
  }
}

function clearDishLongPress() {
  clearTimeout(dishLongPressTimer);
  dishLongPressTimer = null;
  dishLongPressOrigin = null;
  document.querySelectorAll(".dish-card.is-holding").forEach((card) => card.classList.remove("is-holding"));
}

function startDishLongPress(card, event) {
  if (!card.dataset.hasActions || event.isPrimary === false) return;
  const review = event.target.closest("[data-action='open-dish-reviews']");
  if (event.target.closest("[data-action]") && !review) return;
  clearDishLongPress();
  const origin = { x: event.clientX, y: event.clientY, card, pointerId: event.pointerId };
  dishLongPressOrigin = origin;
  card.classList.add("is-holding");
  dishLongPressTimer = setTimeout(() => {
    if (dishLongPressOrigin !== origin || !card.isConnected) return;
    if (review) openDishReviewsSheet(card.dataset.dishId, review);
    else openDishActionMenu(card.dataset.dishId, card.querySelector(".dish-more-action") ?? card);
    clearDishLongPress();
  }, RESTAURANT_LONG_PRESS_MS);
}

function moveCancelsDishLongPress(event) {
  if (!dishLongPressOrigin) return false;
  const dx = event.clientX - dishLongPressOrigin.x;
  const dy = event.clientY - dishLongPressOrigin.y;
  return Math.hypot(dx, dy) > RESTAURANT_LONG_PRESS_MOVE_PX;
}

let activeOpeningCover = null;
let detailSwipeSettleCleanup = null;
let detailSwipePaintFrame = 0;

function clearOpeningCover() {
  const current = activeOpeningCover;
  activeOpeningCover = null;
  if (!current) return;
  try { current.animation?.cancel(); } catch { /* Ignore already finished animation. */ }
  current.el?.remove();
}

function clearDetailSwipeTimers() {
  window.clearTimeout(detailSwipeSettleTimer);
  window.clearTimeout(detailSwipeClickTimer);
  detailSwipeSettleTimer = 0;
  detailSwipeClickTimer = 0;
  if (detailSwipeSettleCleanup) {
    detailSwipeSettleCleanup();
    detailSwipeSettleCleanup = null;
  }
  if (detailSwipePaintFrame) {
    cancelAnimationFrame(detailSwipePaintFrame);
    detailSwipePaintFrame = 0;
  }
}

function setDetailSwipeDuration(ms) {
  const value = ms ? `${Math.round(ms)}ms` : "";
  [els.detailPanel, els.listHeader, els.listPanel, els.detailUnderlayScrim].forEach((node) => {
    if (!node) return;
    if (value) node.style.transitionDuration = value;
    else node.style.removeProperty("transition-duration");
  });
}

function waitForDetailSwipeSettle(intent, durationMs, onDone) {
  clearDetailSwipeTimers();
  let finished = false;
  const complete = () => {
    if (finished) return;
    finished = true;
    clearDetailSwipeTimers();
    if (!detailNavigation.isCurrent(intent) || detailSwipeGesture) return;
    onDone();
  };
  const onTransitionEnd = (event) => {
    if (event.target === els.detailPanel && event.propertyName === "transform") {
      complete();
    }
  };
  els.detailPanel.addEventListener("transitionend", onTransitionEnd);
  detailSwipeSettleCleanup = () => {
    els.detailPanel.removeEventListener("transitionend", onTransitionEnd);
  };
  detailSwipeSettleTimer = window.setTimeout(complete, Math.max(40, Math.round(durationMs) + 45));
}

function captureDetailViewState(restaurantId) {
  return detailViews.capture(restaurantId);
}

function restoreDetailViewState(restaurantId, options) {
  detailViews.restore(restaurantId, options);
  syncDetailFabScrollOrigin();
}

function flushPendingDetailRender() {
  if (pendingDetailRender && !detailSwipeGesture && !detailCarouselTouchActive && !isDetailSwipeSettling()) render();
}

function clearDetailSwipeGesture({ settleScrub = true } = {}) {
  const gesture = detailSwipeGesture;
  detailSwipeGesture = null;
  if (!gesture) return null;
  if (gesture.sectionSwipe) {
    gesture.sectionPanel?.style.removeProperty("transform");
    gesture.sectionPanel?.style.removeProperty("opacity");
    gesture.photoBody?.style.removeProperty("transform");
    gesture.photoBody?.style.removeProperty("opacity");
    if (settleScrub) {
      if (gesture.scrubbedPhotoPill) segmentedPills.photoLibrary?.scrub(null, { settle: true });
      if (gesture.scrubbedTabIndicator) {
        animateTabIndicator(els.detailPanel.querySelector(".detail-tab-indicator"), DETAIL_SECTIONS.indexOf(gesture.section));
      }
    }
  }
  try {
    if (els.detailPanel.hasPointerCapture(gesture.pointerId)) {
      els.detailPanel.releasePointerCapture(gesture.pointerId);
    }
  } catch {
    // The browser may have already released this pointer.
  }
  return gesture;
}

function settleMobileDetailClosed(onComplete, { historyCommitted = false } = {}) {
  if (!state.mobileDetailOpen || window.innerWidth > 980 || prefersReducedMotion()) {
    onComplete();
    return;
  }

  clearDetailSwipeGesture();
  clearOpeningCover();
  const intent = detailNavigation.begin();
  const currentX = readDetailTranslateX();
  const targetX = detailOffscreenX(lastLayoutWidth);
  const settleMs = detailSwipeSettleDuration(targetX - currentX, 0, { maxMs: DETAIL_SWIPE_SETTLE_MS });
  clearDetailSwipeTimers();
  setDetailSwipeSettling(false);
  setDetailSwipeDragging(true, { gesture: false });
  applyDetailSwipeProgress(currentX);
  void els.detailPanel.offsetWidth;
  setDetailSwipeDragging(false);
  setDetailSwipeDuration(settleMs);
  setDetailSwipeSettling(true);
  setDetailCloseCommitted(true);
  historyClosingDetail = historyCommitted;
  applyDetailSwipeProgress(targetX);
  waitForDetailSwipeSettle(intent, settleMs, onComplete);
}

function isDetailSwipeSettling() {
  return document.documentElement.classList.contains("is-detail-swipe-settling");
}

function readDetailTranslateX() {
  const computed = getComputedStyle(els.detailPanel).transform;
  if (!computed || computed === "none") return 0;
  try {
    return new DOMMatrixReadOnly(computed).m41;
  } catch {
    return 0;
  }
}

function resetDetailSwipeStyles({ invalidate = true } = {}) {
  const wasClosing = detailCloseCommitted;
  clearDetailSwipeGesture();
  clearOpeningCover();
  if (invalidate) detailNavigation.invalidate();
  pendingDetailOpenAnimation = false;
  pendingDetailOpenX = null;
  clearDetailSwipeTimers();
  setDetailSwipeDuration(0);
  suppressDetailPanelClick = false;
  setDetailCloseCommitted(false);
  if (wasClosing && !state.mobileDetailOpen) {
    detailRecentlyClosedUntil = performance.now() + DETAIL_POST_CLOSE_TAP_WINDOW_MS;
  }
  detailCarouselTouchActive = false;
  els.detailPanel.classList.remove("is-swipe-dragging", "is-swipe-settling");
  els.listLayout?.classList.remove("is-swipe-dragging", "is-swipe-settling");
  document.documentElement.classList.remove("is-detail-swipe-dragging", "is-detail-swipe-settling", "is-detail-preparing");
  els.detailPanel.style.removeProperty("transform");
  [els.listHeader, els.listPanel, els.detailUnderlayScrim].forEach((node) => {
    if (!node) return;
    node.style.removeProperty("transform");
    node.style.removeProperty("opacity");
  });
}

function applyDetailSwipeProgress(deltaX) {
  const progress = detailSwipeProgress(deltaX, lastLayoutWidth);
  const underlay = detailUnderlayPresentation(progress);
  els.detailPanel.style.transform = `translate3d(${deltaX}px, 0, 0)`;
  const underlayTransform = `translate3d(${underlay.xPercent}%, 0, 0)`;
  [els.listHeader, els.listPanel].forEach((node) => {
    if (!node) return;
    node.style.transform = underlayTransform;
    node.style.opacity = String(underlay.opacity);
  });
  if (els.detailUnderlayScrim) els.detailUnderlayScrim.style.opacity = String(underlay.scrimOpacity);
}

function setDetailSwipeDragging(active, { gesture = true } = {}) {
  // A tap needs a stationary starting frame, without changing text selection
  // across every restaurant and dish as a real pointer drag does.
  document.documentElement.classList.toggle("is-detail-preparing", active && !gesture);
  els.detailPanel.classList.toggle("is-swipe-dragging", active && gesture);
  els.listLayout?.classList.toggle("is-swipe-dragging", active && gesture);
  document.documentElement.classList.toggle("is-detail-swipe-dragging", active && gesture);
}

function setDetailSwipeSettling(active) {
  els.detailPanel.classList.toggle("is-swipe-settling", active);
  els.listLayout?.classList.toggle("is-swipe-settling", active);
  document.documentElement.classList.toggle("is-detail-swipe-settling", active);
}

function setDetailCloseCommitted(active) {
  detailCloseCommitted = active;
  if (active) handledClosingTap = null;
  if (!active) historyClosingDetail = false;
  document.documentElement.classList.toggle("is-detail-closing", active);
  if (active) setMobileDetailUnderlay(true);
}

function setMobileDetailUnderlay(active, desktopCovered = false) {
  [els.listHeader, els.listPanel, els.guestAccess, document.querySelector(".top-rail")].forEach((node) => {
    if (!node) return;
    // Once dismissal commits, uncovered rows can accept the next gesture while
    // the outgoing drawer finishes. Its click is queued until history returns.
    const covered = desktopCovered || (active && !(node === els.listPanel && detailCloseCommitted));
    node.toggleAttribute("inert", covered);
    if (covered) node.setAttribute("aria-hidden", "true");
    else node.removeAttribute("aria-hidden");
  });
  if (els.detailUnderlayScrim) {
    els.detailUnderlayScrim.hidden = !active;
    els.detailUnderlayScrim.setAttribute("aria-hidden", "true");
  }
  if (!active || detailSwipeGesture || isDetailSwipeSettling()) return;
  if (pendingDetailOpenAnimation) {
    applyDetailSwipeProgress(pendingDetailOpenX ?? detailOffscreenX(lastLayoutWidth));
    return;
  }
  if (!els.detailPanel.style.transform) applyDetailSwipeProgress(0);
}

function queueDetailOpenAnimation({ fromCurrent = false } = {}) {
  const currentX = fromCurrent ? readDetailTranslateX() : null;
  detailNavigation.begin();
  detailCarouselTouchActive = false;
  pendingDetailOpenAnimation = window.innerWidth <= 980 && !prefersReducedMotion();
  pendingDetailOpenX = currentX;
  if (!pendingDetailOpenAnimation) return;
  setDetailSwipeDragging(true, { gesture: false });
  if (currentX !== null) applyDetailSwipeProgress(currentX);
}

function playDetailOpenAnimation({ onStart } = {}) {
  const shouldPlay = pendingDetailOpenAnimation;
  const initialX = pendingDetailOpenX ?? detailOffscreenX(lastLayoutWidth);
  pendingDetailOpenAnimation = false;
  pendingDetailOpenX = null;
  suppressDetailPanelClick = false;
  if (!state.mobileDetailOpen || window.innerWidth > 980) {
    setDetailSwipeDragging(false);
    return;
  }
  if (!shouldPlay || prefersReducedMotion()) {
    setDetailSwipeDragging(false);
    setDetailSwipeSettling(false);
    setDetailSwipeDuration(0);
    applyDetailSwipeProgress(0);
    return;
  }

  const intent = detailNavigation.current();
  const settleMs = detailSwipeSettleDuration(initialX, 0, { maxMs: DETAIL_SWIPE_SETTLE_MS });
  if (!document.documentElement.classList.contains("is-detail-preparing")) {
    applyDetailSwipeProgress(initialX);
    setDetailSwipeDragging(true, { gesture: false });
  }
  void els.detailPanel.offsetWidth;
  if (!detailNavigation.isCurrent(intent) || !state.mobileDetailOpen || detailSwipeGesture) return;
  setDetailSwipeDragging(false);
  setDetailSwipeDuration(settleMs);
  setDetailSwipeSettling(true);
  onStart?.(settleMs);
  applyDetailSwipeProgress(0);
  waitForDetailSwipeSettle(intent, settleMs, () => {
    setDetailSwipeSettling(false);
    setDetailSwipeDuration(0);
    flushPendingDetailRender();
  });
}

function closeMobileDetail({ focus = focusSelectedBrowseRow, transition = true } = {}) {
  if (!state.mobileDetailOpen) return;
  detailNavigation.begin();
  suppressDetailPanelClick = false;
  if (transition && window.innerWidth <= 980 && !prefersReducedMotion()) {
    settleMobileDetailClosed(() => closeMobileDetail({ focus, transition: false }));
    return;
  }
  clearDetailSwipeGesture();
  clearDetailSwipeTimers();
  const canGoBack = window.history.length > 1
    && window.history.state?.foodlog
    && (window.history.state.mobileDetailOpen || window.history.state.desktopDetailOpen)
    && window.history.state.openedFromBrowse;
  if (canGoBack && !applyingHistory) {
    setDetailCloseCommitted(true);
    pendingPopstateNavigation = { transition, focus };
    window.history.back();
    return;
  }
  closePlaceViewOverlays();
  state.mobileDetailOpen = false;
  updatePlaceUrl(null);
  const intent = detailNavigation.current();
  void paintWithTransition(detailNavigation.guard(intent, () => {
    render();
    if (resumePendingRestaurantOpen()) return;
    requestAnimationFrame(detailNavigation.guard(intent, () => restoreBrowsePosition(focus)));
  }), { transition });
}

function startDetailSwipe(event) {
  if (
    detailSwipeGesture
    || historyClosingDetail
    || detailCloseCommitted
    || !state.mobileDetailOpen
    || window.innerWidth > 980
    || event.button !== 0
    || event.isPrimary === false
  ) {
    return;
  }

  suppressDetailPanelClick = false;
  if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
  const target = event.target;
  const isBackEdge = event.clientX <= DETAIL_BACK_EDGE_PX;
  if (target.closest("input, select, textarea, [contenteditable]")) return;
  if (!isBackEdge && target.closest("summary, .dish-carousel, .dish-photo-track, [data-segmented-pill]")) return;
  const interrupting = isDetailSwipeSettling();
  // The left edge always belongs to Back, even over an own-review card or segmented filter pill.
  const canSwipeBack = isBackEdge
    || (!target.closest("button, a") && !target.closest("[data-own-review]"));
  const sectionPanel = !interrupting && event.clientX > DETAIL_BACK_EDGE_PX
    && target.closest('[role="tabpanel"], .detail-section-nav')
    ? els.detailPanel.querySelector('[role="tabpanel"]:not([hidden])')
    : null;
  if (!sectionPanel && !canSwipeBack) return;

  const originX = interrupting ? readDetailTranslateX() : 0;
  detailNavigation.begin();
  clearDetailSwipeTimers();
  setDetailCloseCommitted(false);
  pendingRestaurantOpen = null;
  if (interrupting) {
    setDetailSwipeSettling(false);
    setDetailSwipeDragging(true);
    applyDetailSwipeProgress(originX);
    try {
      els.detailPanel.setPointerCapture(event.pointerId);
    } catch {
      // Some browsers manage touch capture themselves; the gesture can continue without it.
    }
  }
  // Interrupting a committed close restores the covered, inert underlay.
  if (interrupting) setMobileDetailUnderlay(true);

  detailSwipeGesture = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    originX,
    axis: interrupting ? "horizontal" : null,
    canSwipeBack,
    sectionPanel,
    section: currentDetailSection(),
    photoLibrarySwipe: Boolean(sectionPanel?.id === "detail-photos-panel" && target.closest("#photoLibrary")),
    photoFilter: photoLibrary.filter,
    photoBody: photoLibrary.body,
    photoOffset: 0,
    photoOpacity: 1,
    sectionOffset: 0,
    sectionOpacity: 1,
    scrubbedPhotoPill: false,
    scrubbedTabIndicator: false,
    sectionMotion: Boolean(sectionPanel) && !prefersReducedMotion(),
    deltaX: originX,
    samples: [{ x: originX, time: performance.now() }]
  };
}

function adjacentDetailSection(section, deltaX) {
  return DETAIL_SECTIONS[DETAIL_SECTIONS.indexOf(section) - Math.sign(deltaX)];
}

function adjacentPhotoLibraryFilter(filter, deltaX) {
  return PHOTO_LIBRARY_FILTERS[PHOTO_LIBRARY_FILTERS.indexOf(filter) - Math.sign(deltaX)];
}

function moveDetailSwipe(event) {
  const gesture = detailSwipeGesture;
  if (!gesture || event.pointerId !== gesture.pointerId) return;

  const rawX = event.clientX - gesture.startX;
  const rawY = event.clientY - gesture.startY;
  if (!gesture.axis) {
    if (Math.hypot(rawX, rawY) < DETAIL_SWIPE_AXIS_PX) return;
    gesture.axis = Math.abs(rawX) > Math.abs(rawY) * 1.15 ? "horizontal" : "vertical";
    if (gesture.axis === "vertical") return;
    // A right swipe on Dishes can still go back where the drawer could already grab.
    gesture.sectionSwipe = gesture.sectionPanel && (rawX < 0 || gesture.section !== "dishes" || !gesture.canSwipeBack);
    clearDishLongPress();
    suppressDetailPanelClick = true;
    if (gesture.sectionSwipe) detailSectionAnimation?.cancel();
    else setDetailSwipeDragging(true);
    try {
      els.detailPanel.setPointerCapture(event.pointerId);
    } catch {
      // Some browsers manage touch capture themselves; the gesture can continue without it.
    }
  }

  if (gesture.axis !== "horizontal") return;
  const proposed = gesture.originX + rawX;
  gesture.deltaX = gesture.sectionSwipe || proposed >= 0 ? proposed : Math.max(-10, proposed * 0.08);
  gesture.samples.push({ x: gesture.deltaX, time: performance.now() });
  if (gesture.samples.length > 8) gesture.samples.shift();
  if (gesture.sectionSwipe) {
    if (gesture.sectionMotion) {
      const nextPhotoFilter = gesture.photoLibrarySwipe ? adjacentPhotoLibraryFilter(gesture.photoFilter, rawX) : null;
      if (nextPhotoFilter && gesture.photoBody?.isConnected) {
        if (gesture.scrubbedTabIndicator) {
          animateTabIndicator(els.detailPanel.querySelector(".detail-tab-indicator"), DETAIL_SECTIONS.indexOf(gesture.section));
          gesture.scrubbedTabIndicator = false;
        }
        gesture.sectionOffset = 0;
        gesture.sectionOpacity = 1;
        gesture.sectionPanel.style.removeProperty("transform");
        gesture.sectionPanel.style.removeProperty("opacity");
        const mapped = mapSwipeContentOffset(rawX, { hasAdjacent: true });
        gesture.photoOffset = mapped.offset;
        gesture.photoOpacity = mapped.opacity;
        gesture.photoBody.style.transform = `translateX(${mapped.offset.toFixed(2)}px)`;
        gesture.photoBody.style.opacity = String(mapped.opacity);
        segmentedPills.photoLibrary?.scrub(-mapped.progress);
        gesture.scrubbedPhotoPill = true;
      } else {
        if (gesture.scrubbedPhotoPill) {
          segmentedPills.photoLibrary?.scrub(null, { settle: true });
          gesture.scrubbedPhotoPill = false;
        }
        gesture.photoOffset = 0;
        gesture.photoOpacity = 1;
        gesture.photoBody?.style.removeProperty("transform");
        gesture.photoBody?.style.removeProperty("opacity");
        const hasAdjacent = Boolean(adjacentDetailSection(gesture.section, rawX));
        const mapped = mapSwipeContentOffset(rawX, { hasAdjacent });
        gesture.sectionOffset = mapped.offset;
        gesture.sectionOpacity = mapped.opacity;
        gesture.sectionPanel.style.transform = `translateX(${mapped.offset.toFixed(2)}px)`;
        gesture.sectionPanel.style.opacity = String(mapped.opacity);
        const indicator = els.detailPanel.querySelector(".detail-tab-indicator");
        const baseIndex = DETAIL_SECTIONS.indexOf(gesture.section);
        if (indicator && baseIndex >= 0) {
          scrubTabIndicator(indicator, baseIndex - mapped.progress);
          gesture.scrubbedTabIndicator = true;
        }
      }
    }
  } else {
    if (!detailSwipePaintFrame) {
      detailSwipePaintFrame = requestAnimationFrame(() => {
        detailSwipePaintFrame = 0;
        if (detailSwipeGesture && !detailSwipeGesture.sectionSwipe && detailSwipeGesture.axis === "horizontal") {
          applyDetailSwipeProgress(detailSwipeGesture.deltaX);
        }
      });
    }
  }
  if (event.cancelable) event.preventDefault();
}

function finishDetailSwipe(event, cancelled = false) {
  if (!detailSwipeGesture || event.pointerId !== detailSwipeGesture.pointerId) return;

  const gesture = clearDetailSwipeGesture({ settleScrub: false });
  const intent = detailNavigation.current();
  if (gesture.axis !== "horizontal") {
    resetDetailSwipeStyles();
    if (state.mobileDetailOpen) applyDetailSwipeProgress(0);
    flushPendingDetailRender();
    return;
  }

  const releaseTime = performance.now();
  gesture.samples.push({ x: gesture.deltaX, time: releaseTime });
  const velocity = recentSwipeVelocity(gesture.samples, releaseTime);
  if (gesture.sectionSwipe) {
    detailSwipeClickTimer = window.setTimeout(detailNavigation.guard(intent, () => {
      suppressDetailPanelClick = false;
    }), 80);
    const distance = Math.abs(gesture.deltaX);
    const direction = -Math.sign(gesture.deltaX);
    const meetsThreshold = distance >= 64 || (distance >= 32 && velocity * -direction >= DETAIL_SWIPE_VELOCITY_PX_MS);
    const nextPhotoFilter = gesture.photoLibrarySwipe ? adjacentPhotoLibraryFilter(gesture.photoFilter, gesture.deltaX) : null;
    if (nextPhotoFilter) {
      const shouldSwitchFilter = !cancelled && photoLibraryActive() && gesture.photoBody?.isConnected
        && photoLibrary.filter === gesture.photoFilter && meetsThreshold;
      if (shouldSwitchFilter) {
        segmentedPills.photoLibrary?.scrub(null);
        selectPhotoLibraryFilter(nextPhotoFilter, { swipeDirection: direction, velocity: Math.abs(velocity) });
      } else {
        if (gesture.scrubbedPhotoPill) segmentedPills.photoLibrary?.scrub(null, { settle: true });
        if (gesture.photoOffset && gesture.photoBody?.isConnected) {
          animateDetailSection(gesture.photoBody, `translateX(${gesture.photoOffset.toFixed(2)}px)`, gesture.photoOpacity ?? 1, { rebound: true });
        }
      }
      flushPendingDetailRender();
      return;
    }
    if (gesture.scrubbedPhotoPill) segmentedPills.photoLibrary?.scrub(null, { settle: true });
    const next = adjacentDetailSection(gesture.section, gesture.deltaX);
    const shouldSwitch = !cancelled && next && gesture.sectionPanel.isConnected && gesture.section === currentDetailSection()
      && meetsThreshold;
    if (shouldSwitch) {
      const focused = document.activeElement;
      const restoreTabFocus = gesture.sectionPanel.contains(focused) || focused?.id === `detail-tab-${gesture.section}`;
      selectDetailSection(next, { preserveScroll: true, swipeDirection: direction, velocity: Math.abs(velocity) });
      if (restoreTabFocus) els.detailPanel.querySelector(`#detail-tab-${next}`)?.focus({ preventScroll: true });
    } else {
      if (gesture.scrubbedTabIndicator) {
        animateTabIndicator(els.detailPanel.querySelector(".detail-tab-indicator"), DETAIL_SECTIONS.indexOf(gesture.section));
      }
      if (gesture.sectionOffset && gesture.sectionPanel.isConnected && !gesture.sectionPanel.hidden) {
        animateDetailSection(gesture.sectionPanel, `translateX(${gesture.sectionOffset.toFixed(2)}px)`, gesture.sectionOpacity ?? 1, { rebound: true });
      }
    }
    flushPendingDetailRender();
    return;
  }

  if (detailSwipePaintFrame) {
    cancelAnimationFrame(detailSwipePaintFrame);
    detailSwipePaintFrame = 0;
  }
  const distanceThreshold = Math.min(140, Math.max(88, window.innerWidth * 0.26));
  const shouldClose = !cancelled
    && (gesture.deltaX >= distanceThreshold || (gesture.deltaX >= 32 && velocity >= DETAIL_SWIPE_VELOCITY_PX_MS));

  applyDetailSwipeProgress(gesture.deltaX);
  void els.detailPanel.offsetWidth;
  setDetailSwipeDragging(false);
  const targetX = shouldClose ? detailOffscreenX(lastLayoutWidth) : 0;
  const settleMs = detailSwipeSettleDuration(targetX - gesture.deltaX, velocity, { maxMs: DETAIL_SWIPE_SETTLE_MS + 15 });
  setDetailSwipeDuration(settleMs);
  setDetailSwipeSettling(true);

  if (shouldClose) {
    if (prefersReducedMotion()) {
      closeMobileDetail({ focus: null, transition: false });
      return;
    }
    setDetailCloseCommitted(true);
    applyDetailSwipeProgress(targetX);
    waitForDetailSwipeSettle(intent, settleMs, () => {
      closeMobileDetail({ focus: null, transition: false });
    });
  } else {
    applyDetailSwipeProgress(0);
    waitForDetailSwipeSettle(intent, settleMs, () => {
      resetDetailSwipeStyles();
      if (state.mobileDetailOpen) applyDetailSwipeProgress(0);
      flushPendingDetailRender();
    });
  }

  detailSwipeClickTimer = window.setTimeout(detailNavigation.guard(intent, () => {
    suppressDetailPanelClick = false;
  }), settleMs + 40);
}

function truncateText(value, maxLength = 72) {
  const text = String(value ?? "").trim();
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 1).trim()}…`;
}

function dishToRow(dish, restaurantId, photoPath = dish.photoPath ?? "") {
  const row = {
    restaurant_id: restaurantId,
    name: dish.name,
    rating: 0,
    liked_by: dish.likedBy ?? [],
    notes: "",
    photo_path: photoPath,
    updated_at: new Date().toISOString()
  };
  if (state.dishVerdictReady !== false && dish.verdict !== undefined) {
    row.verdict = normalizeDishVerdict(dish.verdict);
  }
  const by = editorDisplayName();
  if (by) row.updated_by = by;
  return row;
}

function mappedPhoto(photo, coverId = "") {
  return {
    id: photo.id,
    userId: photo.user_id ?? "",
    contributorName: photo.contributor_name || "Contributor unknown",
    photoPath: photo.photo_path ?? "",
    thumbPath: photo.thumb_path ?? "",
    photo: publicPhotoUrl(photo.photo_path),
    thumb: publicPhotoUrl(photo.thumb_path) || publicPhotoUrl(photo.photo_path),
    createdAt: toMillis(photo.created_at),
    isCover: photo.id === coverId
  };
}

function restaurantCollectionSelect(includeThumbs) {
  const restaurantPhotos = includeThumbs
    ? "restaurant_photos!restaurant_photos_restaurant_id_fkey(id,user_id,photo_path,thumb_path,created_at,deleted_at,contributor_name)"
    : "restaurant_photos!restaurant_photos_restaurant_id_fkey(id,user_id,photo_path,created_at,deleted_at,contributor_name)";
  const dishPhotos = includeThumbs
    ? "dish_photos!dish_photos_dish_id_fkey(id,user_id,photo_path,thumb_path,contributor_name,created_at)"
    : "dish_photos!dish_photos_dish_id_fkey(id,user_id,photo_path,contributor_name,created_at)";
  const dishThumb = includeThumbs ? ",thumb_path" : "";
  const dishVerdict = state.dishVerdictReady !== false ? ",verdict" : "";
  const branches = state.additionalLocationsReady !== false ? ",additional_locations" : "";
  const orderInFields = state.orderInReady !== false ? ",journal_section,is_fast_food,order_channels,ordered_by" : "";
  return `id,user_id,name,location,cuisine,${state.lookupRegistryReady ? "location_id,cuisine_id," : ""}playlist,playlists,price,rating,maps${branches}${orderInFields},notes,visited,cover_photo_id,updated_at,updated_by,deleted_at,restaurant_ratings(rater_email,rater_name,rating,notes,updated_at,deleted_at),${restaurantPhotos},dishes(id,user_id,name${dishVerdict},rating,liked_by,notes,photo_path${dishThumb},cover_photo_id,updated_at,updated_by,deleted_at,${dishPhotos},dish_photo_removals(dish_id,photo_path,user_id,deleted_at,deleted_by),dish_ratings(rater_email,rater_name,rating,notes,updated_at,deleted_at))`;
}

function publicPhotoUrl(path) {
  if (!client || !path) return "";
  return client.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

function abortableQuery(query, signal) {
  return signal && typeof query?.abortSignal === 'function' ? query.abortSignal(signal) : query;
}

async function thumbsAreReady() {
  if (!client) return false;
  if (state.thumbColumnsReady != null) return state.thumbColumnsReady;
  const { error } = await client.from("restaurant_photos").select("thumb_path").limit(1);
  state.thumbColumnsReady ??= !error;
  return state.thumbColumnsReady;
}

function parseRemoteRestaurants(data, myWantIds, wantTotals) {
  const locations = lookupCatalog("location");
  const cuisines = lookupCatalog("cuisine");
  return Promise.all(
    data.map(async (restaurant) => ({
      id: restaurant.id,
      userId: restaurant.user_id ?? "",
      name: restaurant.name,
      location: canonicalLookupValue(restaurant.location, locations),
      cuisine: canonicalLookupValue(restaurant.cuisine, cuisines),
      locationId: restaurant.location_id ?? exactLookupEntry(restaurant.location, locations)?.id ?? null,
      cuisineId: restaurant.cuisine_id ?? exactLookupEntry(restaurant.cuisine, cuisines)?.id ?? null,
      playlists:
        Array.isArray(restaurant.playlists) && restaurant.playlists.length
          ? restaurant.playlists.filter(Boolean)
          : restaurant.playlist
            ? [restaurant.playlist]
            : [],
      price: restaurant.price,
      wantToGo: myWantIds.has(restaurant.id),
      wantToGoCount: wantTotals.get(restaurant.id) ?? 0,
      ratings: (restaurant.restaurant_ratings ?? [])
        .filter((entry) => !entry.deleted_at)
        .map((entry) => ({
          email: (entry.rater_email ?? "").toLowerCase(),
          name: entry.rater_name ?? "",
          rating: Number(entry.rating),
          notes: entry.notes ?? "",
          updatedAt: toMillis(entry.updated_at)
        }))
        .sort((a, b) => b.rating - a.rating),
      maps: restaurant.maps ?? "",
      additionalLocations: canonicalAdditionalLocations(restaurant.additional_locations, locations),
      journalSection: normalizeJournalSection(restaurant.journal_section),
      isFastFood: Boolean(restaurant.is_fast_food),
      orderChannels: normalizeOrderChannels(restaurant.order_channels),
      orderedBy: restaurantOrderedBy(restaurant),
      notes: restaurant.notes ?? "",
      visited: restaurant.visited ?? [],
      updatedBy: restaurant.updated_by ?? "",
      updatedAt: toMillis(restaurant.updated_at),
      photos: (restaurant.restaurant_photos ?? [])
        .filter((photo) => !photo.deleted_at)
        .sort((a, b) => toMillis(b.created_at) - toMillis(a.created_at))
        .map((photo) => mappedPhoto(photo, restaurant.cover_photo_id)),
      dishes: (restaurant.dishes ?? [])
        .filter((dish) => !dish.deleted_at)
        .sort((a, b) => toMillis(b.updated_at) - toMillis(a.updated_at))
        .map((dish) => ({
          id: dish.id,
          userId: dish.user_id ?? "",
          name: dish.name,
          verdict: normalizeDishVerdict(dish.verdict),
          coverPhotoId: dish.cover_photo_id,
          photoRemovals: (dish.dish_photo_removals ?? []).map((row) => ({
            photoPath: row.photo_path,
            userId: row.user_id,
            deletedAt: row.deleted_at,
            deletedBy: row.deleted_by
          })),
          photos: (dish.dish_photos ?? []).map((photo) => mappedPhoto(photo, dish.cover_photo_id)),
          ratings: (dish.dish_ratings ?? [])
            .filter((entry) => !entry.deleted_at)
            .map((entry) => ({
              email: (entry.rater_email ?? "").toLowerCase(),
              name: entry.rater_name ?? "",
              rating: Number(entry.rating),
              notes: entry.notes ?? "",
              updatedAt: toMillis(entry.updated_at)
            }))
            .sort((a, b) => b.rating - a.rating),
          likedBy: dish.liked_by ?? [],
          likes: dish.accountLikes ?? [],
          photoPath: dish.photo_path ?? "",
          thumbPath: dish.thumb_path ?? "",
          photo: publicPhotoUrl(dish.photo_path),
          thumb: publicPhotoUrl(dish.thumb_path) || publicPhotoUrl(dish.photo_path),
          updatedBy: dish.updated_by ?? "",
          updatedAt: toMillis(dish.updated_at)
        }))
    }))
  );
}

function captureListAnchor() {
  const split = document.documentElement.classList.contains("desktop-split-view");
  const top = split ? els.listPanel.getBoundingClientRect().top : 0;
  const visible = [...els.restaurantList.querySelectorAll('.restaurant-row[data-id]')]
    .find((row) => row.getBoundingClientRect().bottom > top);
  return visible ? { id: visible.dataset.id, top: visible.getBoundingClientRect().top, pageScroll: window.scrollY } : null;
}

function restoreListAnchor(anchor) {
  if (!anchor) return;
  const row = [...els.restaurantList.querySelectorAll('.restaurant-row[data-id]')]
    .find((item) => item.dataset.id === anchor.id);
  if (!row) return;
  const movement = row.getBoundingClientRect().top - anchor.top;
  if (Math.abs(movement) < 1) return;
  if (document.documentElement.classList.contains("desktop-split-view")) {
    els.listPanel.scrollTop += movement;
  } else if (els.restaurantList.scrollHeight > els.restaurantList.clientHeight + 1) {
    els.restaurantList.scrollTop += movement;
  } else if (window.scrollY > 0 || anchor.pageScroll > 0) {
    window.scrollBy(0, movement);
  }
}

async function fetchRestaurantCollection(restaurantIds = null, signal = null) {
  // The collection read can confirm thumbnail support without a separate round trip.
  let includeThumbs = state.thumbColumnsReady !== false;
  const fetchCollection = () => {
    let query = client
      .from("restaurants")
      .select(restaurantCollectionSelect(includeThumbs))
      .is("deleted_at", null)
      .order("updated_at", { ascending: false });
    if (restaurantIds?.length) query = query.in("id", restaurantIds);
    return abortableQuery(query, signal);
  };
  let result = await fetchCollection();
  while (result.error && !signal?.aborted) {
    const { error } = result;
    if (includeThumbs && isMissingColumnError(error)) {
      includeThumbs = false;
      state.thumbColumnsReady = false;
    } else if (state.additionalLocationsReady !== false && isMissingColumnError(error, "additional_locations")) {
      state.additionalLocationsReady = false;
    } else if (state.orderInReady !== false && ["journal_section", "is_fast_food", "order_channels", "ordered_by"]
      .some(column => isMissingColumnError(error, column))) {
      state.orderInReady = false;
    } else if (state.dishVerdictReady !== false && isMissingColumnError(error, "verdict")) {
      state.dishVerdictReady = false;
    } else {
      break;
    }
    result = await fetchCollection();
  }
  if (!result.error && !signal?.aborted) {
    state.thumbColumnsReady = includeThumbs;
    if (state.additionalLocationsReady !== false) state.additionalLocationsReady = true;
    if (state.orderInReady !== false) state.orderInReady = true;
    if (state.dishVerdictReady !== false) state.dishVerdictReady = true;
  }
  // Keep known reactions while optional fresh Likes load after the collection paints.
  for (const place of result.data ?? []) for (const dish of place.dishes ?? []) {
    dish.accountLikes = activeDishLikes(dishById(dish.id));
  }
  return result;
}

async function refreshDishLikes(collection, generation, sessionId) {
  const dishes = (collection ?? []).flatMap(place => place.dishes ?? []);
  if (!dishes.length) return;
  const controller = new AbortController();
  optionalLikesController?.abort();
  optionalLikesController = controller;
  const before = new Map(dishes.map(dish => [dish.id, JSON.stringify(activeDishLikes(dishById(dish.id)))]));
  try {
    const result = await withTimeout(abortableQuery(client.from('dish_likes')
      .select('dish_id,user_id,display_name,liked_at').eq('liked', true).in('dish_id', dishes.map(dish => dish.id)), controller.signal),
    5000, 'Likes could not refresh.');
    if (result.error || controller.signal.aborted || generation !== remoteLoadGeneration || sessionId !== (state.session?.user?.id ?? '')) return;
    let changed = false;
    for (const remoteDish of dishes) {
      const dish = dishById(remoteDish.id);
      // Never overwrite a newer local reaction or one currently awaiting confirmation.
      if (!dish || state.submitting.has(`dish-like:${dish.id}`) || JSON.stringify(activeDishLikes(dish)) !== before.get(dish.id)) continue;
      const likes = (result.data ?? []).filter(like => like.dish_id === dish.id)
        .map(like => ({userId:like.user_id, name:like.display_name, likedAt:toMillis(like.liked_at)}));
      if (JSON.stringify(likes) !== before.get(dish.id)) { dish.likes = likes; changed = true; }
    }
    if (changed) { state.dataVersion += 1; saveLocalData(); render(); }
  } catch { /* Optional Likes failure retains the last known reactions. */ }
  finally { controller.abort(); if (optionalLikesController === controller) optionalLikesController = null; }
}

async function loadRemoteData(options = {}) {
  if (!client) return { ok: false, reason: "offline" };
  if (remoteLoadPromise) {
    remoteReloadQueued = mergeRefreshOptions(remoteReloadQueued, options);
    if (!remoteReloadPromise) remoteReloadPromise = new Promise((resolve) => { resolveRemoteReload = resolve; });
    return remoteReloadPromise;
  }

  remoteLoadPromise = (async () => {
    const loadGeneration = ++remoteLoadGeneration;
    optionalLikesController?.abort();
    const sessionId = state.session?.user?.id ?? "";
    const controller = new AbortController();
    remoteLoadInFlight = true;
    const { reason, restaurantIds = null, prefetched = null } = options;
    const isFirstLoad = state.data.length === 0;
    const partialIds = Array.isArray(restaurantIds) && restaurantIds.length ? [...new Set(restaurantIds)] : null;
    const activePrefetch = !partialIds ? prefetched : null;
    if (isFirstLoad) {
      state.loading = true;
      render();
    } else if (state.session) {
      setSync("Syncing…", "Fetching latest data from Cloud…");
    }

    try {

      const [restaurantsResult, myWantResult, wantTotalsResult] = await withTimeout(Promise.all([
        activePrefetch?.restaurantsPromise ?? fetchRestaurantCollection(partialIds, controller.signal),
        editorEmail()
          ? abortableQuery(client.from("restaurant_want_to_go").select("restaurant_id").eq("user_email", editorEmail()), controller.signal)
          : Promise.resolve({ data: [], error: null }),
        activePrefetch?.wantTotalsPromise ?? abortableQuery(client.rpc("get_want_to_go_totals"), controller.signal)
      ]), REMOTE_LOAD_TIMEOUT_MS, "Cloud refresh timed out. Your saved places are still available.");
      if (loadGeneration !== remoteLoadGeneration || sessionId !== (state.session?.user?.id ?? "")) {
        return { ok: false, reason: "stale" };
      }
      const { data, error } = restaurantsResult;
      const relatedError = myWantResult.error || wantTotalsResult.error;

      if (error || relatedError) {
        const message = (error || relatedError).message;
        state.syncError = message;
        setSync("Cloud error", message);
        state.loading = false;
        initialPlacePending = false;
        render();
        return { ok: false, reason: "query", error: message };
      }

      const myWantIds = new Set((myWantResult.data ?? []).map((entry) => entry.restaurant_id));
      const wantTotals = new Map(
        (wantTotalsResult.data ?? []).map((entry) => [entry.restaurant_id, Number(entry.want_to_go_count)])
      );
      const parsedData = await parseRemoteRestaurants(data, myWantIds, wantTotals);
      const listAnchor = reason === 'realtime' || reason === 'manual' ? captureListAnchor() : null;

      if (loadGeneration !== remoteLoadGeneration || sessionId !== (state.session?.user?.id ?? "")) {
        return { ok: false, reason: "stale" };
      }
      const beforeData = JSON.stringify(state.data);
      const affected = partialIds ? new Set([...partialIds, ...parsedData.map(row => row.id)]) : null;
      const localSnapshot = affected ? state.data.filter(row => affected.has(row.id)) : state.data;
      const merged = mergePendingRestaurants(localSnapshot, parsedData).restaurants;
      state.data = affected ? [...merged, ...state.data.filter(row => !affected.has(row.id))] : merged;
      const afterData = JSON.stringify(state.data);
      const dataChanged = afterData !== beforeData;
      if (dataChanged) {
        state.dataVersion += 1;
        saveLocalData(afterData);
      }

      const urlPlace = readPlaceFromUrl();
      if (urlPlace && state.data.some((item) => item.id === urlPlace)) {
        const linkedPlace = restaurantById(urlPlace);
        state.selectedId = urlPlace;
        if (linkedPlace) {
          state.section = restaurantSection(linkedPlace);
          if (state.section === "order_in") {
            state.activeSurface = "places";
            state.panelView = "list";
          }
          syncPrimaryNavUI();
        }
      } else if (!state.mobileDetailOpen && !state.desktopDetailOpen) {
        const sectionPlaces = activeSectionRestaurants();
        state.selectedId = sectionPlaces.some((item) => item.id === state.selectedId) ? state.selectedId : sectionPlaces[0]?.id ?? null;
      }
      state.loading = false;
      initialPlacePending = false;
      state.remoteReady = true;
      state.syncError = null;
      state.lastSyncedAt = Date.now();
      if (reason === "realtime" && dataChanged) showToast("Log updated");
      render();
      restoreListAnchor(listAnchor);
      void refreshDishLikes(data, loadGeneration, sessionId);
      void Promise.allSettled([
        withTimeout(loadLookups(), REMOTE_LOAD_TIMEOUT_MS),
        withTimeout(loadEditorProfiles(), REMOTE_LOAD_TIMEOUT_MS)
      ]).then((results) => {
        for (const result of results) if (result.status === "rejected") console.warn("Optional log details could not refresh", result.reason);
      });
      void resumeQueuedPhotoUploads();
      if (isSuperuser()) loadAdminData();
      return { ok: true, partial: Boolean(partialIds) };
    } catch (err) {
      controller.abort();
      activePrefetch?.controller?.abort();
      if (sessionId !== (state.session?.user?.id ?? "")) return { ok: false, reason: "stale" };
      state.syncError = err.message || "Network error";
      setSync("Sync failed", `${state.syncError} Tap sync panel to retry.`);
      state.loading = false;
      initialPlacePending = false;
      render();
      return { ok: false, reason: "exception", error: state.syncError };
    } finally {
      remoteLoadInFlight = false;
    }
  })().finally(() => {
    remoteLoadPromise = null;
    if (remoteReloadQueued) {
      const next = remoteReloadQueued;
      const resolveNext = resolveRemoteReload;
      remoteReloadQueued = null;
      remoteReloadPromise = null;
      resolveRemoteReload = null;
      void loadRemoteData(next).then(resolveNext);
    }
  });

  return remoteLoadPromise;
}

const remoteChangeQueue = createDebouncedIdRefresh((restaurantIds) => (
  loadRemoteData({
    reason: "realtime",
    restaurantIds: restaurantIds ?? undefined
  })
), { delay: 400 });

function queueRemoteLoad(reason = "realtime", payload = {}, table = "") {
  if (!client) return;
  if (reason !== "realtime") {
    remoteChangeQueue.requestAll();
    return;
  }
  const restaurantId = restaurantIdFromRealtimeChange(table, payload, state.data);
  remoteChangeQueue.enqueue(restaurantId);
}

async function uploadStorageObject(path, file) {
  const { error } = await client.storage.from(PHOTO_BUCKET).upload(path, file, {
    cacheControl: "31536000",
    upsert: false
  });
  if (error && !isDuplicateObjectError(error)) throw error;
  return path;
}

async function uploadPhotoWithThumb(file, pending, kind) {
  if (!client || !state.session || !file) return pending?.path ?? "";
  const reserved = reservedPhotoPath(state.session.user.id, pending?.id || crypto.randomUUID(), kind);
  if (!pending.path) pending.path = reserved.path;
  if (!pending.thumbPath) pending.thumbPath = reserved.thumbPath;
  const { original, thumb } = await preparePhotoVariants(file);
  await uploadStorageObject(pending.path, original);
  if (await thumbsAreReady()) {
    try {
      await uploadStorageObject(pending.thumbPath || siblingThumbPath(pending.path), thumb);
      pending.thumbPath = pending.thumbPath || siblingThumbPath(pending.path);
    } catch (error) {
      console.warn("Small photo copy could not upload", error.message);
      pending.thumbPath = "";
    }
  }
  return { path: pending.path, thumbPath: pending.thumbPath };
}

async function uploadDishPhoto(file, pendingOrPath = "") {
  if (pendingOrPath && typeof pendingOrPath === "object") {
    const uploaded = await uploadPhotoWithThumb(file, pendingOrPath, "dish");
    return uploaded;
  }
  const pending = { id: crypto.randomUUID(), path: pendingOrPath, thumbPath: siblingThumbPath(pendingOrPath) };
  const uploaded = await uploadPhotoWithThumb(file, pending, "dish");
  return typeof uploaded === "object" ? uploaded.path : uploaded;
}

async function uploadRestaurantPhoto(file, pendingOrPath = "") {
  if (pendingOrPath && typeof pendingOrPath === "object") {
    return uploadPhotoWithThumb(file, pendingOrPath, "restaurant");
  }
  const pending = { id: crypto.randomUUID(), path: pendingOrPath, thumbPath: siblingThumbPath(pendingOrPath) };
  const uploaded = await uploadPhotoWithThumb(file, pending, "restaurant");
  return typeof uploaded === "object" ? uploaded.path : uploaded;
}

async function saveRestaurantRemote(payload, existingId, ratingValue) {
  const { data, error } = await client.rpc("save_restaurant_with_rating", {
    p_restaurant: payload,
    p_rating: ratingValue,
    p_restaurant_id: existingId ?? null
  });
  if (error) throw error;
  return data;
}

function pendingOperations() {
  return readPendingOperations(localStorage, PENDING_OPERATIONS_KEY, editorEmail());
}

function queueReliableSave(operation) {
  if (!canUseSupabase || !editorEmail()) return null;
  try {
    if (operation.kind === 'dish-details') {
      const pendingDish = pendingOperations().find(item => item.kind === 'dish' && item.entityId === operation.entityId);
      if (pendingDish) operation = { ...pendingDish, payload: { ...pendingDish.payload, ...operation.payload } };
    }
    return upsertPendingOperation(localStorage, PENDING_OPERATIONS_KEY, {
      operationId: crypto.randomUUID(),
      actorEmail: editorEmail(),
      ...operation
    });
  } catch (error) {
    throw new Error(`This device could not preserve the pending save: ${error.message}`);
  }
}

async function executeReliableSave(operation) {
  if (operation.kind === 'dish-details') {
    let payload = operation.payload;
    let { data, error } = await withTimeout(client.from('dishes').update(payload)
      .eq('id', operation.entityId).eq('restaurant_id', operation.restaurantId).is('deleted_at', null).select('id').single(),
    15000, 'The details could not sync yet. Reconnect and retry.');
    if (error && payload?.verdict !== undefined && isMissingColumnError(error, 'verdict')) {
      state.dishVerdictReady = false;
      const { verdict: _ignored, ...fallbackPayload } = payload;
      const hasSubstantiveFields = Object.keys(fallbackPayload).some((key) => key !== 'updated_at' && key !== 'updated_by');
      if (hasSubstantiveFields) {
        ({ data, error } = await withTimeout(client.from('dishes').update(fallbackPayload)
          .eq('id', operation.entityId).eq('restaurant_id', operation.restaurantId).is('deleted_at', null).select('id').single(),
        15000, 'The details could not sync yet. Reconnect and retry.'));
      } else {
        throw Object.assign(new Error('Dish tags need the latest database update before saving online.'), {
          code: 'FOODLOG_VERDICT_COLUMN_MISSING'
        });
      }
    }
    if (error) throw error;
    return data.id;
  }
  if (operation.kind === "restaurant" && operation.payload.additional_locations !== undefined) {
    await requireAdditionalLocationsStorage();
  }
  if (
    operation.kind === "restaurant" && (
      operation.payload.journal_section === "order_in"
      || operation.payload.is_fast_food === true
      || (Array.isArray(operation.payload.order_channels) && operation.payload.order_channels.length > 0)
      || (Array.isArray(operation.payload.ordered_by) && operation.payload.ordered_by.length > 0)
    )
  ) {
    await requireOrderInStorage();
  }
  const functionName = operation.kind === "restaurant"
    ? "save_restaurant_reliably"
    : "save_dish_reliably";
  const parameters = operation.kind === "restaurant"
    ? {
        p_operation_id: operation.operationId,
        p_restaurant_id: operation.entityId,
        p_restaurant: operation.payload,
        p_rating: operation.rating,
        p_want_to_go: operation.wantToGo,
        p_create_if_missing: operation.create
      }
    : {
        p_operation_id: operation.operationId,
        p_restaurant_id: operation.restaurantId,
        p_dish_id: operation.entityId,
        p_dish: operation.payload,
        p_rating: operation.rating,
        p_review_notes: operation.reviewNotes,
        p_create_if_missing: operation.create
      };
  const { data, error } = await client.rpc(functionName, parameters);
  if (error) throw error;
  if (operation.kind === "restaurant" && operation.rating != null && operation.ratingNotes !== undefined) {
    try {
      await saveMyRatingRemote(data || operation.entityId, operation.rating, operation.ratingNotes);
    } catch (cause) {
      const reviewError = new Error(`The place was saved, but your review could not sync. ${cause.message || "Try again when connected."}`);
      reviewError.parentSaved = true;
      throw reviewError;
    }
  }
  return data;
}

async function requireAdditionalLocationsStorage() {
  if (state.additionalLocationsReady === true) return;
  const { error } = await client.from("restaurants").select("additional_locations").limit(1);
  if (error) {
    if (isMissingColumnError(error, "additional_locations")) {
      throw new Error("Shared location storage is unavailable. Your changes are still on this device. Try again later.");
    }
    throw error;
  }
  state.additionalLocationsReady = true;
}

async function requireOrderInStorage() {
  if (state.orderInReady === true) return;
  const { error } = await client.from("restaurants").select("journal_section,order_channels").limit(1);
  if (error) {
    if (
      isMissingColumnError(error, "journal_section")
      || isMissingColumnError(error, "order_channels")
    ) {
      state.orderInReady = false;
      throw new Error("Order in storage needs the latest database update before saving online. Your changes are still on this device.");
    }
    throw error;
  }
  state.orderInReady = true;
}

function acknowledgeReliableSave(operation) {
  try {
    removePendingOperation(localStorage, PENDING_OPERATIONS_KEY, operation.operationId);
  } catch (error) {
    console.warn("Cloud save succeeded, but its local acknowledgement could not be stored", error);
    state.cacheError = "Cloud save succeeded, but this device could not update its local sync record.";
  }
  if (operation.kind === "restaurant") {
    const restaurant = state.data.find((item) => item.id === operation.entityId);
    if (restaurant) {
      delete restaurant.pendingSync;
      delete restaurant.pendingSyncMode;
    }
  } else {
    const restaurant = state.data.find((item) => item.id === operation.restaurantId);
    const dish = restaurant?.dishes?.find((item) => item.id === operation.entityId);
    if (dish) delete dish.pendingSync;
  }
  saveLocalData();
}

let pendingSyncPromise = null;
async function syncPendingOperations() {
  if (pendingSyncPromise) return pendingSyncPromise;
  if (!client || !state.session || !state.canEdit || !navigator.onLine) return;
  const operations = pendingOperations();
  if (!operations.length) return;
  const owner = state.session.user.id;
  pendingSyncPromise = (async () => {
    let synced = 0;
    for (const operation of operations) {
      try {
        if (state.session?.user?.id !== owner || !state.canEdit) break;
        await executeReliableSave(operation);
        if (state.session?.user?.id !== owner) break;
        acknowledgeReliableSave(operation);
        synced += 1;
      } catch (error) {
        state.syncError = error.message || "Pending save could not sync.";
        setSync("Pending save needs attention", state.syncError);
        break;
      }
    }
    if (synced) {
      await loadRemoteData({ reason: "pending-save" });
      showToast(`${synced} pending ${synced === 1 ? "save" : "saves"} synced`);
    }
  })().finally(() => {
    pendingSyncPromise = null;
  });
  return pendingSyncPromise;
}

function placePhotoIssue(file) {
  if (!file.type?.startsWith("image/")) return "isn’t an image";
  if (file.size > 20 * 1024 * 1024) return "exceeds 20 MB";
  return "";
}

async function saveRestaurantPhotosRemote(restaurant, files) {
  if (files.some(placePhotoIssue)) throw new Error("Choose images up to 20 MB each.");
  const queue = files.map((file) => ({
      id: crypto.randomUUID(),
      file,
      preview: URL.createObjectURL(file),
      path: "",
      thumbPath: "",
      kind: "restaurant",
      restaurantId: restaurant.id
    }));
  return queueSavedPhotosInBackground(queue, restaurant);
}

function restaurantSearchText(restaurant) {
  const dishesLen = Array.isArray(restaurant.dishes) ? restaurant.dishes.length : 0;
  const cached = searchTextCache.get(restaurant);
  if (
    cached &&
    cached.dataVersion === state.dataVersion &&
    cached.localRev === localDataRevision &&
    cached.updatedAt === restaurant.updatedAt &&
    cached.dishesLen === dishesLen
  ) {
    return cached.text;
  }
  const dishes = activeRecords(Array.isArray(restaurant.dishes) ? restaurant.dishes : []);
  const dishText = dishes
    .map(
      (dish) =>
        `${dish.name} ${(dish.likedBy ?? []).join(" ")} ${dishRatings(dish)
          .map((entry) => `${entry.name} ${entry.notes}`)
          .join(" ")}`
    )
    .join(" ");
  const visitedText = (restaurant.visited ?? []).join(" ");
  const orderedText = restaurantOrderedBy(restaurant).join(" ");
  const channelText = restaurantOrderChannels(restaurant)
    .map((channel) => `${channel.label} ${channel.kind} ${channel.value}`)
    .join(" ");
  const fastFoodText = restaurantIsFastFood(restaurant) ? "fast food fastfood" : "";
  const playlistsValue = (restaurant.playlists ?? []).filter(Boolean);
  const locations = restaurantLocations(restaurant);
  const text =
    `${restaurant.name} ${locations.map(entry => entry.location).join(" ")} ${restaurant.cuisine} ${playlistsValue.join(" ")} ${restaurant.notes} ${visitedText} ${orderedText} ${channelText} ${fastFoodText} ${dishText}`.toLowerCase();
  searchTextCache.set(restaurant, {
    dataVersion: state.dataVersion,
    localRev: localDataRevision,
    updatedAt: restaurant.updatedAt,
    dishesLen,
    text
  });
  return text;
}

function restaurantMatchesSearch(restaurant, query) {
  if (!query) return true;
  return restaurantSearchText(restaurant).includes(query);
}

function crossSectionSearchMatches() {
  const query = els.searchInput.value.trim().toLowerCase();
  if (!query) return { otherSection: state.section === "order_in" ? "dine_in" : "order_in", count: 0 };
  const otherSection = state.section === "order_in" ? "dine_in" : "order_in";
  const count = filteredRestaurants(otherSection).length;
  return { otherSection, count };
}

function filteredRestaurants(section = state.section, { savedOnly = state.wantToGoFilter } = {}) {
  const query = els.searchInput.value.trim().toLowerCase();
  const isOrderInSection = section === "order_in";
  const location = isOrderInSection ? "all" : els.locationFilter.value;
  const cuisine = els.cuisineFilter.value;
  const price = els.priceFilter.value;
  const minRating = Number(els.ratingFilter.value);
  const playlist = state.playlistFilter ?? "all";

  const catalogs = { location: lookupCatalog("location"), cuisine: lookupCatalog("cuisine") };
  const filtered = activeSectionRestaurants(section).filter((restaurant) => {
    const playlistsValue = (restaurant.playlists ?? []).filter(Boolean);
    const locations = restaurantLocations(restaurant);
    const playlistMatch =
      playlist === "all" ||
      (playlist === "__none__" ? playlistsValue.length === 0 : playlistsValue.includes(playlist));
    const visitMatch = state.visitFilter === "all" || restaurantVisitStatus(restaurant) === state.visitFilter;
    const wantToGoMatch = !savedOnly || !isWantToGoVisible() || isWantToGo(restaurant);
    const fastFoodMatch = !isOrderInSection || !state.fastFoodFilter || restaurantIsFastFood(restaurant);
    const needsDetailsMatch = !state.needsDetailsFilter || restaurantNeedsDetails(restaurant) || !restaurantPrimaryMedia(restaurant);
    return (
      restaurantMatchesSearch(restaurant, query) &&
      playlistMatch &&
      visitMatch &&
      wantToGoMatch &&
      fastFoodMatch &&
      needsDetailsMatch &&
      (location === "all" || locations.some(entry => sameLookupValue(entry.location, location, catalogs.location))) &&
      (cuisine === "all" || sameLookupValue(restaurant.cuisine, cuisine, catalogs.cuisine)) &&
      (price === "all" || restaurant.price === price) &&
      // Unrated places only pass when no minimum is set ("Any rating").
      (minRating <= 0 || (averageRating(restaurant) ?? -1) >= minRating)
    );
  });

  return filtered.sort((a, b) => compareBrowseRestaurants(a, b, state.sort, averageRating));
}

function setPanelView(view) {
  const panelView = view === "map" ? "map" : "list";
  localStorage.setItem("plate-log-view-v1", panelView);
  setActiveSurface(panelView === "map" ? "map" : "places");
}

function loadLeafletAsset(tagName, attributes) {
  return withTimeout(new Promise((resolve, reject) => {
    const asset = document.createElement(tagName);
    Object.entries(attributes).forEach(([name, value]) => asset.setAttribute(name, value));
    asset.dataset.leafletAsset = "true";
    asset.addEventListener("load", resolve, { once: true });
    asset.addEventListener("error", () => reject(new Error("Map assets could not be loaded.")), { once: true });
    document.head.append(asset);
  }), 8000, "Map asset timed out.");
}

function ensureLeaflet() {
  if (leafletLoadPromise) return leafletLoadPromise;

  // A removed tag can leave its request in flight. Don't let Retry join it.
  const suffix = leafletAttempt ? `?retry=${leafletAttempt}` : "";
  leafletAttempt += 1;
  leafletLoadPromise = loadLeafletAsset("link", {
    rel: "stylesheet",
    href: LEAFLET_CSS_URL + suffix,
    integrity: LEAFLET_CSS_INTEGRITY,
    crossorigin: ""
  })
    // A timed-out script may finish late. Only reuse it after the CSS is ready.
    .then(() => window.L || loadLeafletAsset("script", {
      src: LEAFLET_JS_URL + suffix,
      integrity: LEAFLET_JS_INTEGRITY,
      crossorigin: ""
    }))
    .then(() => {
      if (!window.L) throw new Error("Map library did not initialize.");
      leafletReady = true;
      return window.L;
    })
    .catch((error) => {
      document.querySelectorAll('[data-leaflet-asset="true"]').forEach((asset) => asset.remove());
      leafletLoadPromise = null;
      throw error;
    });

  return leafletLoadPromise;
}

async function renderMapView() {
  if (!els.restaurantMap) return;

  if (!leafletReady) {
    els.restaurantMap.setAttribute("aria-busy", "true");
    if (els.mapHint) els.mapHint.textContent = "Loading the map…";
    if (els.retryMapButton) els.retryMapButton.hidden = true;
    try {
      await ensureLeaflet();
    } catch {
      els.restaurantMap.setAttribute("aria-busy", "false");
      if (els.mapHint) els.mapHint.textContent = "The map could not load. Check your connection, then try again.";
      if (els.retryMapButton) els.retryMapButton.hidden = false;
      return;
    }
  }

  if (els.mapPanel?.hidden) return;
  els.restaurantMap.setAttribute("aria-busy", "false");
  if (els.retryMapButton) els.retryMapButton.hidden = true;

  const visiblePlaces = filteredRestaurants();
  const location = els.locationFilter.value;
  const catalog = lookupCatalog("location");
  const branches = visiblePlaces.flatMap(restaurant =>
    restaurantLocations(restaurant).map((entry, index) => ({
      restaurant, entry, id: `${restaurant.id}:${index}`, coords: parseMapsCoordinates(entry.maps)
    })).filter(({ entry }) => location === "all" || sameLookupValue(entry.location, location, catalog))
  );
  const withCoords = branches.filter(item => item.coords);

  if (els.mapHint) {
    const hasMultipleBranches = branches.length > new Set(branches.map(item => item.restaurant.id)).size;
    const unpinnedLinkCount = branches.filter(item => item.entry.maps && !item.coords).length;
    els.mapHint.textContent = hasMultipleBranches
      ? `${withCoords.length} of ${branches.length} locations on map`
      : mapPinStatusHint({ placeCount: visiblePlaces.length, pinCount: withCoords.length, unpinnedLinkCount });
  }

  if (!mapInstance) {
    mapInstance = window.L.map(els.restaurantMap, { scrollWheelZoom: true }).setView([30.0444, 31.2357], 11);
    window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap"
    }).addTo(mapInstance);
  }

  mapMarkerById.forEach((marker, id) => {
    if (!withCoords.some(item => item.id === id)) {
      mapInstance.removeLayer(marker);
      mapMarkerById.delete(id);
    }
  });

  withCoords.forEach(({ restaurant, entry, coords, id }) => {
    let marker = mapMarkerById.get(id);
    if (!marker) {
      marker = window.L.marker([coords.lat, coords.lng], {
        title: restaurant.name,
        alt: restaurant.name,
        icon: window.L.divIcon({ className: "place-pin", iconSize: [44, 44], iconAnchor: [22, 40], popupAnchor: [0, -36], html: '<svg viewBox="0 0 32 40" width="32" height="40" aria-hidden="true"><path d="M16 39C16 39 30 25 30 15.500A14 14 0 0 0 2 15.500C2 25 16 39 16 39Z"/><circle cx="16" cy="15.500" r="5"/></svg>' })
      }).addTo(mapInstance);
      marker.on("click", () => {
        state.selectedId = restaurant.id;
        state.desktopDetailOpen = state.desktopLayout === "grid";
        setPanelView("list");
        if (window.innerWidth <= 980) {
          els.detailPanel?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
      mapMarkerById.set(id, marker);
    } else {
      marker.setLatLng([coords.lat, coords.lng]);
    }
    marker.bindPopup(`<strong>${escapeHtml(restaurant.name)}</strong><br>${escapeHtml(entry.location)}`);
  });

  const fitQuery = currentBrowseFilterKey({ includeSort: false });
  if (withCoords.length && fitQuery !== lastMapFitQuery) {
    lastMapFitQuery = fitQuery;
    const bounds = window.L.latLngBounds(withCoords.map((item) => [item.coords.lat, item.coords.lng]));
    mapInstance.fitBounds(bounds.pad(0.15));
  }

  setTimeout(() => mapInstance?.invalidateSize(), 100);
}

function playlistCounts(section = state.section, savedOnly = false) {
  const places = activeSectionRestaurants(section);
  const active = savedOnly ? places.filter(isWantToGo) : places;
  const counts = { all: active.length, __none__: 0 };
  for (const restaurant of active) {
    const names = (restaurant.playlists ?? []).filter(Boolean);
    if (!names.length) counts.__none__ += 1;
    else names.forEach((name) => (counts[name] = (counts[name] ?? 0) + 1));
  }
  return counts;
}

let lastCenteredPlaylist = null;
let lastCenteredVisit = null;

function scrollActivePlaylistChipIntoView(smooth = true) {
  const strip = els.playlistSwitcher;
  const active = strip?.querySelector(".playlist-chip.active");
  if (!strip || !active) return;
  // Scroll the strip horizontally only. Using element.scrollIntoView() here would also scroll
  // every ancestor (including the page), yanking the whole view to the top when the bar is
  // above the viewport. Setting scrollLeft keeps the page position untouched.
  if (window.innerWidth <= 980 && active.dataset.playlist === "all") {
    revealBrowseChip(els.visitFilter.querySelector(".active"), smooth);
  } else {
    revealBrowseChip(active, smooth);
  }
}

function revealBrowseChip(chip, smooth = false) {
  const mobile = window.innerWidth <= 980;
  const scroller = chip?.closest(mobile ? "#browseRail" : ".playlist-bar-scroll");
  if (!scroller || !chip.offsetWidth) return;
  const box = scroller.getBoundingClientRect();
  const start = mobile ? document.querySelector("#applyBrowseOrder").offsetWidth : 0;
  const end = mobile && els.createPlaylistButton.offsetWidth ? els.createPlaylistButton.offsetWidth + 4 : 0;
  const target = chip.getBoundingClientRect();
  const delta = target.left + target.width / 2 - (box.left + start + (box.width - start - end) / 2);
  scroller.scrollTo({ left: scroller.scrollLeft + delta, behavior: smooth && !prefersReducedMotion() ? "smooth" : "auto" });
}

function isEditablePlaylist(value) {
  return Boolean(value && value !== "all" && value !== "__none__");
}

function playlistPlaceCount(name, section = state.section) {
  return activeSectionRestaurants(section).filter((restaurant) => (restaurant.playlists ?? []).includes(name)).length;
}

function clearPendingSearchDebounce() {
  clearTimeout(searchDebounceTimer);
  searchDebounceTimer = null;
}

function syncSearchClearButton() {
  if (!els.searchClearButton || !els.searchInput) return;
  els.searchClearButton.hidden = !els.searchInput.value;
}

function clearNarrowingBrowseFilters() {
  clearPendingSearchDebounce();
  els.searchInput.value = "";
  syncSearchClearButton();
  els.locationFilter.value = "all";
  els.cuisineFilter.value = "all";
  els.priceFilter.value = "all";
  els.ratingFilter.value = "0";
  state.visitFilter = "all";
  state.fastFoodFilter = false;
  if (els.fastFoodFilter) els.fastFoodFilter.checked = false;
  state.needsDetailsFilter = false;
  if (els.needsDetailsFilter) els.needsDetailsFilter.checked = false;
}

function updatePlaylistManageControls() {
  if (els.createPlaylistButton) els.createPlaylistButton.hidden = !(state.canEdit || !canUseSupabase);
  const canManage = (state.canEdit || !canUseSupabase) && isEditablePlaylist(state.playlistFilter);
  const button = els.playlistManageButton;
  if (button) {
    button.hidden = false;
    button.disabled = !canManage;
    button.tabIndex = canManage ? 0 : -1;
    button.setAttribute("aria-hidden", canManage ? "false" : "true");
    button.classList.toggle("is-unavailable", !canManage);
  }
  if (els.playlistBarTip) {
    els.playlistBarTip.hidden = !(state.canEdit || !canUseSupabase);
  }
}

function playlistNameKey(value) {
  return String(value ?? '').normalize('NFKC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase();
}

function playlistNameError(message) {
  const error = new Error(message);
  error.field = 'playlistName';
  return error;
}

function saveLocalPlaylistCatalog(names) {
  const next = [...new Set(names)].filter(Boolean).sort((a, b) => a.localeCompare(b));
  const result = safeStorageWrite(localStorage, PLAYLIST_STORAGE_KEY, JSON.stringify(next));
  if (!result.ok) throw new Error('This device could not save the playlist. Free some storage and try again.');
  state.lookupPlaylists = next;
}

function openPlaylistCreateModal() {
  if (!requireEditor()) return;
  prepareOverlayOpen(els.playlistCreateModal);
  setFormPending(els.playlistCreateForm, false, '');
  els.playlistCreateInput.removeAttribute('aria-invalid');
  els.playlistCreateModal.showModal();
  els.playlistCreateInput.focus();
}

function closePlaylistCreateModal() {
  if (state.submitting.has('playlist-create')) return;
  els.playlistCreateModal.close();
  dirtyForms.delete(els.playlistCreateForm);
  els.createPlaylistButton.focus({ preventScroll: true });
}

async function createPlaylist(rawName) {
  if (!requireEditor()) throw new Error('Editing approval is required to create a playlist.');
  const name = rawName.trim().replace(/\s+/gu, ' ');
  const key = playlistNameKey(name);
  if (!name) throw playlistNameError('Enter a playlist name.');
  if (name.length > 80) throw playlistNameError('Use 80 characters or fewer.');
  if (['all', '__none__', 'all places', 'unsorted'].includes(key)) throw playlistNameError('That name is used by the playlist filters. Choose another name.');
  const checkDuplicate = names => {
    const existing = names.find(value => playlistNameKey(value) === key);
    if (existing) throw playlistNameError(`“${existing}” already exists. Choose another name.`);
  };
  checkDuplicate(getKnownPlaylists());
  if (canUseSupabase) {
    if (!navigator.onLine || !state.remoteReady) throw new Error('Reconnect to create this playlist. Your name is still here.');
    const accountId = state.session.user.id;
    const { data: catalog, error: catalogError } = await withTimeout(client.from('playlists').select('name,deleted_at'), REMOTE_LOAD_TIMEOUT_MS, 'Could not check existing playlists. Try again.');
    if (catalogError) throw new Error('Could not check existing playlists. Try again.');
    checkDuplicate((catalog ?? []).filter(row => !row.deleted_at).map(row => row.name));
    if ((catalog ?? []).some(row => row.deleted_at && playlistNameKey(row.name) === key)) throw playlistNameError('A playlist with that name is in Trash. Restore it from Trash or choose another name.');
    if (accountId !== state.session?.user?.id || !state.canEdit) throw new Error('Your editing access changed. Sign in and try again.');
    const { error } = await withTimeout(client.from('playlists').insert({ name }), REMOTE_LOAD_TIMEOUT_MS, 'Could not confirm creation. Try again; existing playlists will be checked first.');
    if (error?.code === '23505') throw playlistNameError('A playlist with that name already exists. Choose another name, or restore it from Trash.');
    if (error) throw new Error('Could not create the playlist. Your name is still here; try again.');
    if (accountId !== state.session?.user?.id) throw new Error('The playlist was created. Refresh to view it with your current account.');
    state.lookupPlaylists = [...new Set([...state.lookupPlaylists, name])].sort((a, b) => a.localeCompare(b));
    safeStorageWrite(localStorage, CLOUD_PLAYLIST_CACHE_KEY, JSON.stringify(state.lookupPlaylists));
  } else {
    if (state.localTrash.some(row => row.type === 'playlist' && playlistNameKey(row.name) === key)) throw playlistNameError('A playlist with that name is in Trash. Restore it from Trash or choose another name.');
    saveLocalPlaylistCatalog([...getKnownPlaylists(), name]);
  }
  // The empty playlist is a valid destination, even before it has a restaurant.
  state.playlistFilter = name;
  state.mobileDetailOpen = false;
  saveFilterPrefs();
  dirtyForms.delete(els.playlistCreateForm);
  els.playlistCreateModal.close();
  afterOverlayExit(els.playlistCreateModal, () => els.playlistCreateForm.reset());
  render();
  els.playlistSwitcher.querySelector('.playlist-chip.active')?.focus({ preventScroll: true });
  showToast(`Created “${name}”`);
}

function openPlaylistManageModal(name) {
  if (!requireEditor()) return;
  if (!isEditablePlaylist(name)) return;

  prepareOverlayOpen(els.playlistManageModal);
  state.managingPlaylistName = name;
  if (els.playlistManageForm) els.playlistManageForm.dataset.originalName = name;
  const count = playlistPlaceCount(name);

  if (els.playlistManageTitle) els.playlistManageTitle.textContent = "Edit playlist";
  if (els.playlistRenameInput) {
    els.playlistRenameInput.value = name;
    els.playlistRenameInput.select();
  }
  if (els.playlistManageNote) {
    els.playlistManageNote.textContent =
      count === 1 ? "1 place uses this playlist." : `${count} places use this playlist.`;
  }

  els.playlistManageModal?.showModal();
  els.playlistRenameInput?.focus();
}

function closePlaylistManageModal({ force = false } = {}) {
  if (!force && state.submitting.has("playlist")) return;
  els.playlistManageModal?.close();
  afterOverlayExit(els.playlistManageModal, () => els.playlistManageForm?.reset());
  if (els.playlistManageForm) delete els.playlistManageForm.dataset.originalName;
  dirtyForms.delete(els.playlistManageForm);
  state.managingPlaylistName = null;
}

function replaceLookupPlaylistName(fromName, toName) {
  state.lookupPlaylists = [...new Set([
    ...state.lookupPlaylists.map((name) => (name === fromName ? toName : name)),
    ...dataPlaylistNames()
  ])]
    .filter((name) => name && name !== fromName)
    .sort((a, b) => a.localeCompare(b));
}

async function renamePlaylist(oldName, newName) {
  const fromName = oldName.trim();
  const toName = newName.trim();
  if (!fromName || !toName) throw new Error("Playlist name is required.");
  if (fromName === toName) {
    closePlaylistManageModal({ force: true });
    return;
  }

  const existing = mergedLookupOptions("playlist");
  const clash = existing.find((name) => name.toLowerCase() === toName.toLowerCase() && name !== fromName);
  if (clash) {
    throw new Error(`"${clash}" already exists. Pick a different name.`);
  }

  const count = playlistPlaceCount(fromName);
  // Replace fromName with toName inside each restaurant's playlists array (dedupe).
  const nextPlaylistsFor = (restaurant) => {
    const names = restaurant.playlists ?? [];
    const source = names.includes(fromName) ? names : restaurant.playlist === fromName ? [fromName] : names;
    return [...new Set(source.map((name) => (name === fromName ? toName : name)).filter(Boolean))];
  };
  if (state.remoteReady) {
    const { error } = await client.rpc("rename_foodlog_playlist", {
      p_from: fromName,
      p_to: toName
    });
    if (error) throw error;
    await loadRemoteData();
    await loadLookups();
  } else {
    saveLocalPlaylistCatalog([...state.lookupPlaylists.filter(name => name !== fromName), toName]);
    for (const restaurant of state.data) {
      const names = restaurant.playlists ?? [];
      if (names.includes(fromName) || restaurant.playlist === fromName) {
        restaurant.playlists = nextPlaylistsFor(restaurant);
        restaurant.updatedAt = Date.now();
      }
    }
    saveLocalData();
    replaceLookupPlaylistName(fromName, toName);
  }

  if (state.playlistFilter === fromName) {
    state.playlistFilter = toName;
    saveFilterPrefs();
  }

  closePlaylistManageModal({ force: true });
  render();
  showToast(count === 1 ? `Renamed playlist (${count} place)` : `Renamed playlist (${count} places)`);
}

async function deletePlaylist(name) {
  const playlistName = name.trim();
  if (!playlistName) return;

  const count = playlistPlaceCount(playlistName);
  const message =
    count === 0
      ? `Move "${playlistName}" to Trash?`
      : count === 1
        ? `Move "${playlistName}" to Trash? The place will appear as Unsorted until the playlist is restored.`
        : `Move "${playlistName}" to Trash? ${count} places will appear as Unsorted until it is restored.`;
  if (!(await confirmAction({
    title: "Move playlist to Trash",
    message,
    confirmLabel: "Move to Trash"
  }))) return;

  const withoutName = (restaurant) => (restaurant.playlists ?? []).filter((name) => name !== playlistName);

  if (state.remoteReady) {
    const { error } = await client.rpc("trash_foodlog_playlist", { p_name: playlistName });
    if (error) throw error;
    await loadRemoteData();
  } else {
    saveLocalPlaylistCatalog(getKnownPlaylists().filter(name => name !== playlistName));
    const affected = state.data
      .filter((restaurant) => (restaurant.playlists ?? []).includes(playlistName))
      .map((restaurant) => ({ id: restaurant.id, playlists: [...restaurant.playlists] }));
    for (const restaurant of state.data) {
      if ((restaurant.playlists ?? []).includes(playlistName)) {
        restaurant.playlists = withoutName(restaurant);
        restaurant.updatedAt = Date.now();
      }
    }
    state.localTrash.unshift({
      id: crypto.randomUUID(),
      type: "playlist",
      name: playlistName,
      affected,
      deletedAt: new Date().toISOString(),
      deletedBy: currentRaterIdentity().email
    });
    saveLocalTrash();
    recordLocalActivity("trash", "playlist", playlistName, { affectedCount: affected.length });
    saveLocalData();
    state.lookupPlaylists = [...new Set([...state.lookupPlaylists, ...dataPlaylistNames()])];
  }

  if (state.playlistFilter === playlistName) {
    state.playlistFilter = "all";
    saveFilterPrefs();
  }

  if (state.remoteReady) await loadLookups();
  if (state.managingPlaylistName === playlistName) closePlaylistManageModal({ force: true });
  render();
  showToast(`Moved "${playlistName}" to Trash`);
}

function setPlaylistFilter(value) {
  state.playlistFilter = value || "all";
  saveFilterPrefs();
  render();
}

function setVisitFilter(value) {
  state.visitFilter = value === "want" || value === "been" ? value : "all";
  saveFilterPrefs();
  render();
}

function setWantToGoFilter(on) {
  state.wantToGoFilter = Boolean(on) && isWantToGoVisible();
  saveFilterPrefs();
  render();
}

function placeCountText(count) {
  return `${count} ${count === 1 ? "place" : "places"}`;
}

function wantToGoCount(section = state.section) {
  return activeSectionRestaurants(section).filter((restaurant) => isWantToGo(restaurant)).length;
}

let playlistScrollBound = false;
function syncPlaylistScrollEdges(event) {
  const rail = document.querySelector("#browseRail");
  const strip = els.playlistSwitcher?.closest(".playlist-bar-scroll");
  if (!rail || !strip) return;
  const update = document.querySelector("#applyBrowseOrder");
  const create = els.createPlaylistButton;
  if (!playlistScrollBound) {
    playlistScrollBound = true;
    const observer = new ResizeObserver(syncPlaylistScrollEdges);
    for (const node of [rail, strip, els.visitFilter, els.playlistSwitcher, update, create]) observer.observe(node);
    for (const node of [rail, strip]) node.addEventListener("scroll", syncPlaylistScrollEdges, { passive: true });
    rail.addEventListener("focusin", event => {
      if (event.target.matches(":focus-visible")) revealBrowseChip(event.target.closest("[data-visit], [data-playlist]"));
    });
    window.addEventListener("resize", syncPlaylistScrollEdges, { passive: true });
    document.fonts?.ready.then(syncPlaylistScrollEdges);
  }
  const scroller = window.innerWidth <= 980 ? rail : strip;
  if (scroller === rail && event?.type !== "scroll") {
    const header = rail.closest(".list-header");
    header.style.setProperty("--rail-start", update.offsetWidth + "px");
    header.style.setProperty("--rail-end", (create.offsetWidth ? create.offsetWidth + 4 : 0) + "px");
  }
  const width = scroller.clientWidth;
  const maxScroll = scroller.scrollWidth - width;
  const offset = scroller.scrollLeft;
  scroller.toggleAttribute("data-overflow-start", width > 0 && offset > 2);
  scroller.toggleAttribute("data-overflow-end", width > 0 && maxScroll - offset > 2);
}

// Keep the sheet and the scrollable rail on the same choices, including empty playlists.
function syncBrowseSelect(select, options, value) {
  const signature = JSON.stringify(options.map(({ value, label }) => [value, label]));
  if (select.dataset.signature !== signature) {
    select.replaceChildren(...options.map(item => new Option(item.label, item.value)));
    select.dataset.signature = signature;
  }
  if (select.value !== value) select.value = value;
}

function renderPlaylistFilter(matchingCount) {
  if (!els.playlistSwitcher) return;

  const selected = state.playlistFilter || "all";
  const options = mergedLookupOptions("playlist");
  // Membership stays shared. Only the totals reflect the private Saved view.
  const membership = playlistCounts();
  const savedOnly = state.wantToGoFilter && isWantToGoVisible();
  const counts = savedOnly ? playlistCounts(state.section, true) : membership;
  const hasUncategorized = membership.__none__ > 0;
  const totalPlaylistUsage = new Map();
  for (const restaurant of activeRecords(state.data)) {
    for (const name of (restaurant.playlists ?? []).filter(Boolean)) {
      totalPlaylistUsage.set(name, (totalPlaylistUsage.get(name) ?? 0) + 1);
    }
  }
  const visiblePlaylists = options.filter((value) => {
    const inSection = membership[value] ?? 0;
    const total = totalPlaylistUsage.get(value) ?? 0;
    // Show playlists that have places in this section, brand-new empty catalogs, or the active selection.
    return inSection > 0 || total === 0 || value === selected;
  });

  const chips = [
    { value: "all", label: savedOnly ? "All saved" : "All places", count: counts.all },
    ...visiblePlaylists.map((value) => ({ value, label: value, count: counts[value] ?? 0 })),
    ...(hasUncategorized ? [{ value: "__none__", label: "Unsorted", count: counts.__none__ }] : [])
  ];

  const validValues = new Set(chips.map((chip) => chip.value));
  if (!validValues.has(selected) && state.playlistCatalogReady) {
    state.playlistFilter = "all";
  }

  // A retired playlist can reset the active filter while rebuilding the chips.
  const visibleCount = selected === state.playlistFilter ? matchingCount : filteredRestaurants().length;
  syncBrowseSelect(els.browsePlaylistFilter, chips, state.playlistFilter);
  reconcileKeyedChildren(els.playlistSwitcher, chips, {
    getKey: (chip) => chip.value,
    create: (chip) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'playlist-chip';
      button.dataset.id = chip.value;
      button.dataset.playlist = chip.value;
      const label = document.createElement('span');
      label.className = 'playlist-chip-label';
      const count = document.createElement('span');
      count.className = 'playlist-chip-count';
      button.append(label, count);
      label.textContent = chip.label;
      count.textContent = state.loading ? '–' : String(chip.count);
      button.classList.toggle('active', state.playlistFilter === chip.value);
      button.setAttribute('aria-pressed', String(state.playlistFilter === chip.value));
      return button;
    },
    update: (button, chip) => {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      button.classList.toggle('active', state.playlistFilter === chip.value);
      const pressed = String(state.playlistFilter === chip.value);
      if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
      const label = button.querySelector('.playlist-chip-label');
      const count = button.querySelector('.playlist-chip-count');
      if (label.textContent !== chip.label) label.textContent = chip.label;
      const countLabel = state.loading ? '–' : String(chip.count);
      if (count.textContent !== countLabel) count.textContent = countLabel;
      return button;
    }
  });

  const activeChip = chips.find((chip) => chip.value === state.playlistFilter) ?? chips[0];
  const totalCount = activeChip?.count ?? 0;
  const isNarrowed = visibleCount < totalCount;
  const resetCount = totalCount;
  if (els.playlistFilterHint) {
    els.playlistFilterHint.textContent = state.loading ? 'Loading places…' : activeChip
      ? isNarrowed
        ? `${visibleCount} of ${placeCountText(totalCount)}`
        : placeCountText(totalCount)
      : "";
  }
  if (els.mobileBrowseCount) {
    // Filtered totals belong to the result set, independent of the visit and playlist totals.
    const filtered = !state.loading && (Boolean(els.searchInput.value.trim()) || activeFilterCount() > 0);
    els.mobileBrowseCount.toggleAttribute("data-filtered", filtered);
    els.mobileBrowseCount.dataset.unit = visibleCount === 1 ? "place" : "places";
    els.mobileBrowseCount.textContent = state.loading ? "" : String(visibleCount);
    els.mobileBrowseCount.setAttribute("aria-label", state.loading ? "" : `${visibleCount} ${visibleCount === 1 ? "place" : "places"}`);
  }
  syncPlaylistScrollEdges();
  syncSegmentedPills(["playlistSwitcher"], { immediate: state.loading });
  if (els.playlistShowAllButton) {
    // On phones, only show Reset when Search or Filter Sheet filters are active
    // so tapping All / Not visited / Visited or Feed / Saved never jumps the list.
    const showAll = els.playlistShowAllButton;
    const isPhone = window.innerWidth <= 980;
    const active = isPhone ? appliedFilterChips().length > 0 : Boolean(isNarrowed);
    showAll.disabled = !active;
    showAll.classList.toggle("is-active", active);
    if (active) {
      showAll.setAttribute(
        "aria-label",
        state.playlistFilter === "all"
          ? `Clear search and filters to show all ${placeCountText(resetCount)}`
          : `Clear search and filters to show all ${placeCountText(resetCount)} in ${activeChip?.label ?? "this playlist"}`
      );
    } else {
      showAll.removeAttribute("aria-label");
    }
  }

  // Only recentre the strip when the active playlist actually changed, never on every render
  // (e.g. realtime refreshes or resizes), so the page never moves on its own.
  if (lastCenteredPlaylist !== state.playlistFilter) {
    lastCenteredPlaylist = state.playlistFilter;
    scrollActivePlaylistChipIntoView(false);
  } else if (lastCenteredVisit !== state.visitFilter) {
    revealBrowseChip(els.visitFilter.querySelector(".active"));
  }
  lastCenteredVisit = state.visitFilter;
  updatePlaylistManageControls();
}

function visitCounts(section = state.section) {
  const places = activeSectionRestaurants(section);
  const active = state.wantToGoFilter && isWantToGoVisible() ? places.filter(isWantToGo) : places;
  return {
    all: active.length,
    want: active.filter((restaurant) => restaurantVisitStatus(restaurant) === "want").length,
    been: active.filter((restaurant) => restaurantVisitStatus(restaurant) === "been").length
  };
}

function renderVisitFilter() {
  if (!els.visitFilter) return;
  const isOrderInSection = state.section === "order_in";
  const counts = visitCounts();
  const selected = state.visitFilter || "all";
  const options = [
    { value: "all", label: "All", count: counts.all },
    { value: "want", label: isOrderInSection ? "Not ordered" : "Not visited", count: counts.want },
    { value: "been", label: isOrderInSection ? "Ordered" : "Visited", count: counts.been }
  ];
  const statusLabel = isOrderInSection ? "Order status" : "Visit status";
  els.visitFilter.setAttribute("aria-label", statusLabel);
  if (els.browseStatusLabel.textContent !== statusLabel) els.browseStatusLabel.textContent = statusLabel;
  syncBrowseSelect(els.browseStatusFilter, options, selected);
  els.visitFilter.querySelectorAll("[data-visit]").forEach((button) => {
    const option = options.find((item) => item.value === button.dataset.visit);
    const isActive = selected === button.dataset.visit;
    button.classList.toggle("active", isActive);
    const pressed = String(isActive);
    if (button.getAttribute("aria-pressed") !== pressed) button.setAttribute("aria-pressed", pressed);
    if (option) {
      const label = button.querySelector(".visit-chip-label");
      const count = button.querySelector(".visit-chip-count");
      const countLabel = state.loading ? "–" : String(option.count);
      if (label.textContent !== option.label) label.textContent = option.label;
      if (count.textContent !== countLabel) count.textContent = countLabel;
    }
  });
  renderWantToGoFilter();
}

function renderWantToGoFilter() {
  const button = els.wantToGoFilterButton;
  const pending = isAccessPending();
  const visible = isWantToGoVisible() || pending;
  const count = pending || state.loading ? '–' : wantToGoCount();
  const isActive = Boolean(state.wantToGoFilter) && visible;
  if (button) {
    button.hidden = !visible;
    button.disabled = pending;
    button.setAttribute('aria-busy', String(pending));
    if (!visible) {
      button.classList.remove("active");
      button.setAttribute("aria-pressed", "false");
    } else {
      button.classList.toggle("active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
      button.innerHTML = `<svg class="visit-chip-icon" viewBox="0 0 24 24" fill="${isActive ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 4h12v16l-6-4-6 4z"/></svg><span class="visit-chip-label">Saved</span><span class="visit-chip-count">${count}</span>`;
    }
  }
  if (els.mobileDockNav) {
    els.mobileDockNav.hidden = !visible;
  }
  if (els.mobileDockFeedButton) {
    const feedActive = !isActive;
    els.mobileDockFeedButton.classList.toggle("active", feedActive);
    const pressed = String(feedActive);
    if (els.mobileDockFeedButton.getAttribute("aria-pressed") !== pressed) {
      els.mobileDockFeedButton.setAttribute("aria-pressed", pressed);
    }
  }
  if (els.mobileDockSavedButton) {
    if (els.mobileDockSavedButton.disabled !== pending) els.mobileDockSavedButton.disabled = pending;
    els.mobileDockSavedButton.setAttribute('aria-busy', String(pending));
    els.mobileDockSavedButton.classList.toggle("active", isActive);
    const pressed = String(isActive);
    if (els.mobileDockSavedButton.getAttribute("aria-pressed") !== pressed) {
      els.mobileDockSavedButton.setAttribute("aria-pressed", pressed);
    }
    const accessibleLabel = !pending && count > 0
      ? `Saved, ${count} ${count === 1 ? "place" : "places"}`
      : "Saved";
    if (els.mobileDockSavedButton.getAttribute("aria-label") !== accessibleLabel) {
      els.mobileDockSavedButton.setAttribute("aria-label", accessibleLabel);
    }
  }
  if (els.mobileDockSavedCount) {
    const countLabel = String(count);
    if (els.mobileDockSavedCount.textContent !== countLabel) els.mobileDockSavedCount.textContent = countLabel;
    const empty = count === 0;
    if (els.mobileDockSavedCount.hidden !== empty) els.mobileDockSavedCount.hidden = empty;
  }
}

function appliedFilterChips() {
  const chips = [];
  const isOrderInSection = state.section === "order_in";
  const search = els.searchInput?.value.trim() ?? "";
  // The search field already has a clear action. Keep a full label for long queries.
  if (search.length > 16) {
    chips.push({ key: "q", label: `Search: ${search}`, clearLabel: `Remove search ${search}` });
  }
  if (!isOrderInSection && els.locationFilter?.value && els.locationFilter.value !== "all") {
    chips.push({
      key: "location",
      label: `Location: ${els.locationFilter.value}`,
      clearLabel: `Remove location filter ${els.locationFilter.value}`
    });
  }
  if (isOrderInSection && state.fastFoodFilter) {
    chips.push({
      key: "fastFood",
      label: "Fast food",
      clearLabel: "Remove Fast food filter"
    });
  }
  if (els.cuisineFilter?.value && els.cuisineFilter.value !== "all") {
    chips.push({
      key: "cuisine",
      label: `Cuisine: ${els.cuisineFilter.value}`,
      clearLabel: `Remove cuisine filter ${els.cuisineFilter.value}`
    });
  }
  if (els.priceFilter?.value && els.priceFilter.value !== "all") {
    chips.push({
      key: "price",
      label: `Price: ${restaurantPriceLabel(els.priceFilter.value)}`,
      clearLabel: `Remove price filter ${restaurantPriceLabel(els.priceFilter.value)}`
    });
  }
  if (els.ratingFilter?.value && els.ratingFilter.value !== "0") {
    chips.push({
      key: "rating",
      label: `${els.ratingFilter.value}+ rating`,
      clearLabel: `Remove minimum rating filter ${els.ratingFilter.value}`
    });
  }
  const isPhone = window.innerWidth <= 980;
  if (!isPhone) {
    if (state.visitFilter === "want") {
      const label = isOrderInSection ? "Not ordered" : "Not visited";
      chips.push({ key: "visit", label, clearLabel: `Remove ${label} filter` });
    }
    if (state.visitFilter === "been") {
      const label = isOrderInSection ? "Ordered" : "Visited";
      chips.push({ key: "visit", label, clearLabel: `Remove ${label} filter` });
    }
    if (state.wantToGoFilter && isWantToGoVisible()) {
      chips.push({ key: "wantgo", label: "Saved", clearLabel: "Remove Saved filter" });
    }
  }
  if (state.needsDetailsFilter) {
    chips.push({ key: "needsDetails", label: "Needs details", clearLabel: "Remove Needs details filter" });
  }
  return chips;
}

function clearAppliedFilter(key) {
  if (key === "q") {
    clearPendingSearchDebounce();
    els.searchInput.value = "";
    syncSearchClearButton();
  }
  if (key === "location") els.locationFilter.value = "all";
  if (key === "fastFood") {
    state.fastFoodFilter = false;
    if (els.fastFoodFilter) els.fastFoodFilter.checked = false;
  }
  if (key === "cuisine") els.cuisineFilter.value = "all";
  if (key === "price") els.priceFilter.value = "all";
  if (key === "rating") els.ratingFilter.value = "0";
  if (key === "visit") state.visitFilter = "all";
  if (key === "wantgo") state.wantToGoFilter = false;
  if (key === "needsDetails") {
    state.needsDetailsFilter = false;
    if (els.needsDetailsFilter) els.needsDetailsFilter.checked = false;
  }
  saveFilterPrefs();
  render();
}

function renderAppliedFilters() {
  if (!els.appliedFilters) return;
  const chips = appliedFilterChips();
  const signature = chips.map((chip) => `${chip.key}\u001f${chip.label}`).join("\u001e");
  if (els.appliedFilters.dataset.signature === signature && els.appliedFilters.childElementCount) return;
  els.appliedFilters.dataset.signature = signature;
  if (!chips.length) {
    if (!els.appliedFilters.querySelector(".filter-summary-empty")) {
      els.appliedFilters.innerHTML = '<span class="filter-summary-empty">No filters applied</span>';
    }
    return;
  }
  els.appliedFilters.querySelector(".filter-summary-empty")?.remove();
  reconcileKeyedChildren(els.appliedFilters, chips, {
    getKey: (chip) => chip.key,
    create: (chip) => htmlToElement(`
      <button type="button" class="applied-filter-chip" data-id="${escapeHtml(chip.key)}" data-clear-filter="${escapeHtml(chip.key)}" aria-label="${escapeHtml(chip.clearLabel)}">
        <span data-filter-label>${escapeHtml(chip.label)}</span>
        <span class="applied-filter-chip-icon" aria-hidden="true"><svg viewBox="0 0 12 12" fill="none"><line x1="2.5" y1="2.5" x2="9.5" y2="9.5"/><line x1="9.5" y1="2.5" x2="2.5" y2="9.5"/></svg></span>
      </button>`),
    update: (node, chip) => {
      node.dataset.clearFilter = chip.key;
      node.setAttribute("aria-label", chip.clearLabel);
      const label = node.querySelector("[data-filter-label]");
      if (label && label.textContent !== chip.label) label.textContent = chip.label;
      return node;
    }
  });
}

const lookupComboboxes = new WeakMap();
const restaurantLocationRows = new Map();
const captureChoiceSheet = createCaptureChoiceSheet(document.querySelector("#captureChoiceSheet"));
const playlistChoiceTrigger = document.querySelector("#openRestaurantPlaylists");
playlistChoiceTrigger.addEventListener("click", () => {
  const search = els.playlistPicker.querySelector('input[type="search"]');
  search.value = "";
  search.dispatchEvent(new Event("input"));
  captureChoiceSheet.open({ title: "Choose playlists", trigger: playlistChoiceTrigger, node: els.playlistPicker, multiple: true });
  els.playlistPicker.querySelector(".playlist-choice-list").scrollTop = 0;
});

function lookupLabel(key) {
  return key === "location" ? "location" : "cuisine";
}

function orderedLookupOptions(key, options) {
  const recent = recentCaptureChoices()[key] ?? [];
  const recentKeys = new Set(recent.map(normalizeLookupValue));
  return [
    ...recent.map((value) => options.find((option) => normalizeLookupValue(option) === normalizeLookupValue(value)))
      .filter(Boolean),
    ...options.filter((value) => !recentKeys.has(normalizeLookupValue(value)))
  ];
}

function orderedLookupCatalog(controller) {
  const orderedNames = new Map(controller.options.map((name, index) => [name, index]));
  return lookupCatalog(controller.key).sort((a, b) => (orderedNames.get(a.name) ?? 999) - (orderedNames.get(b.name) ?? 999));
}

function lookupFieldLabel(controller) {
  return controller.key === "location" && (controller.input.hasAttribute("data-location-input") ||
    (controller.input === els.locationSelect && restaurantLocationRows.size)) ? "area" : lookupLabel(controller.key);
}

function syncMobileLookupTrigger(controller) {
  const trigger = controller.phoneTrigger;
  if (!trigger) return;
  const label = lookupFieldLabel(controller);
  const value = controller.input.value.trim();
  trigger.textContent = value || `Choose ${label}`;
  trigger.setAttribute("aria-label", value ? `${value}, change ${label}` : `Choose ${label}`);
  trigger.toggleAttribute("data-has-choice", Boolean(value));
}

function openMobileLookup(controller, { reviewValue = false } = {}) {
  const { phoneTrigger: trigger, input, key } = controller;
  if (!trigger || trigger.disabled || !phoneChoiceLayout.matches) return false;
  const label = lookupFieldLabel(controller);
  const searchLabel = key === "location" ? "Search locations" : "Search cuisines";
  const picker = document.querySelector("#captureLookupTemplate").content.firstElementChild.cloneNode(true);
  const search = picker.querySelector("input");
  const options = picker.querySelector(".capture-lookup-options");
  const review = picker.querySelector(".capture-lookup-review");
  const results = picker.querySelector(".capture-lookup-results");
  const announcement = picker.querySelector("[role='status']");
  picker.querySelector("label").textContent = searchLabel;
  search.placeholder = searchLabel;
  const catalog = orderedLookupCatalog(controller);
  let selected = exactLookupEntry(input.value, catalog);
  const pending = input.value.trim() && lookupKey(input.value) === controller.confirmedNewValue;
  if (!selected && pending) {
    selected = { id: "pending", name: input.value.trim(), aliases: [], context: "New · saved with restaurant" };
    catalog.unshift(selected);
  }
  const commit = (value, fresh = false) => {
    commitLookupValue(controller, value, fresh || (pending && lookupKey(value) === controller.confirmedNewValue));
    captureChoiceSheet.close();
  };
  const choice = (entry) => {
    const current = selected?.id === entry.id;
    const note = entry.match === "similar" ? "Did you mean?" :
      entry.match === "alias" ? `Also known as ${entry.matchedAlias}` : entry.context;
    return `<li><button type="button" data-choice="${escapeHtml(entry.name)}"${current ? ' aria-current="true"' : ""}>
      <span>${escapeHtml(entry.name)}${note ? `<small>${escapeHtml(note)}</small>` : ""}</span>
      ${current ? '<span class="capture-choice-selected">Selected</span>' : ""}
    </button></li>`;
  };
  const render = () => {
    const query = search.value.trim();
    const matches = searchLookupCatalog(query, catalog);
    const current = query ? null : matches.find(entry => entry.id === selected?.id);
    review.hidden = true;
    options.hidden = false;
    options.innerHTML = `${current ? choice(current) : ""}
      ${!query && input.value.trim() ? `<li><button type="button" class="capture-choice-create" data-clear-choice>Clear ${label}</button></li>` : ""}
      ${matches.filter(entry => entry !== current).map(choice).join("")}
      ${matches.length ? "" : `<li class="capture-choice-empty">${query ? "No matches found." : `No ${key === "location" ? "locations" : "cuisines"} saved yet.`}</li>`}
      ${query && !exactLookupEntry(query, catalog) ? `<li><button class="capture-choice-create" type="button" data-review-choice>Add “${escapeHtml(query)}”</button></li>` : ""}`;
    announcement.textContent = `${matches.length} ${matches.length === 1 ? "choice" : "choices"}`;
    results.scrollTop = 0;
  };
  const reviewNew = () => {
    const value = canonicalLookupValue(search.value, []);
    const matches = searchLookupCatalog(value, catalog).filter(entry => entry.match === "similar");
    options.hidden = true;
    review.hidden = false;
    review.innerHTML = `<p>Use “${escapeHtml(value)}” as a new ${label}?${matches.length ? " Check these similar choices first." : ""}</p>
      ${matches.length ? `<ul class="capture-lookup-options">${matches.map(choice).join("")}</ul>` : ""}
      <button class="primary-action" type="button" data-confirm-choice>Create new ${label}</button>
      <button class="text-action" type="button" data-back-to-choices>Keep searching</button>`;
    review.querySelector(matches.length ? "[data-choice]" : "[data-confirm-choice]").focus();
  };
  search.addEventListener("input", render);
  search.addEventListener("keydown", event => {
    if (event.isComposing || !["ArrowDown", "Enter"].includes(event.key)) return;
    event.preventDefault();
    (review.hidden ? options : review).querySelector("button")?.focus();
  });
  picker.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.hasAttribute("data-choice")) commit(button.dataset.choice);
    else if (button.hasAttribute("data-clear-choice")) commit("");
    else if (button.hasAttribute("data-review-choice")) reviewNew();
    else if (button.hasAttribute("data-confirm-choice")) commit(canonicalLookupValue(search.value, []), true);
    else if (button.hasAttribute("data-back-to-choices")) { render(); search.focus(); }
  });
  if (reviewValue) search.value = input.value;
  render();
  captureChoiceSheet.open({ title: `Choose ${label}`, trigger, node: picker });
  if (reviewValue) reviewNew();
  return true;
}

function cssDurationMs(element, property, fallback) {
  const value = getComputedStyle(element).getPropertyValue(property).trim();
  const amount = Number.parseFloat(value);
  if (!Number.isFinite(amount)) return fallback;
  return value.endsWith("ms") ? amount : amount * 1000;
}

function positionLookupOptions(controller) {
  const rect = controller.input.getBoundingClientRect();
  const viewport = window.visualViewport;
  const viewportTop = viewport?.offsetTop ?? 0;
  const scrollRect = controller.input.closest('.capture-scroll')?.getBoundingClientRect();
  const top = Math.max(viewportTop, scrollRect?.top ?? viewportTop);
  const bottom = Math.min(viewportTop + (viewport?.height ?? window.innerHeight), scrollRect?.bottom ?? Infinity);
  const below = bottom - rect.bottom - 12;
  const above = rect.top - top - 12;
  const upward = (controller.input.closest(".quick-metadata-modal") && above > 80) || (below < 180 && above > below);
  const height = Math.max(44, Math.min(224, upward ? above : below));
  Object.assign(controller.list.style, {
    position: 'fixed', left: `${rect.left}px`, width: `${rect.width}px`,
    maxHeight: `${height}px`, top: upward ? 'auto' : `${rect.bottom + 6}px`,
    bottom: upward ? `${window.innerHeight - rect.top + 6}px` : 'auto'
  });
  controller.list.dataset.origin = upward ? 'bottom-left' : 'top-left';
}

function openLookupOptions(controller) {
  window.clearTimeout(controller.closeTimer);
  controller.closeTimer = 0;
  controller.list.hidden = false;
  if (!controller.list.matches(":popover-open")) controller.list.showPopover();
  positionLookupOptions(controller);
  controller.list.removeAttribute("aria-hidden");
  controller.list.classList.remove("is-closing");
  controller.input.setAttribute("aria-expanded", "true");
  requestAnimationFrame(() => {
    if (controller.input.getAttribute("aria-expanded") === "true") {
      controller.list.classList.add("is-open");
    }
  });
}

function closeLookupOptions(controller, { immediate = false } = {}) {
  window.clearTimeout(controller.closeTimer);
  controller.closeTimer = 0;
  controller.input.setAttribute("aria-expanded", "false");
  controller.input.removeAttribute("aria-activedescendant");
  controller.activeIndex = -1;
  if (controller.list.hidden) return;

  const finish = () => {
    if (!controller.list.classList.contains("is-closing") && !immediate) return;
    if (controller.list.matches(":popover-open")) controller.list.hidePopover();
    controller.list.hidden = true;
    controller.list.classList.remove("is-open", "is-closing");
    controller.list.removeAttribute("aria-hidden");
    controller.closeTimer = 0;
  };
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (immediate || reduceMotion) {
    controller.list.classList.add("is-closing");
    finish();
    return;
  }

  controller.list.classList.remove("is-open");
  controller.list.classList.add("is-closing");
  controller.list.setAttribute("aria-hidden", "true");
  controller.closeTimer = window.setTimeout(
    finish,
    cssDurationMs(controller.list, "--dropdown-close-dur", 150)
  );
}

function setActiveLookupOption(controller, index) {
  const options = [...controller.list.querySelectorAll("[role='option']")];
  if (!options.length) return;
  controller.activeIndex = Math.max(0, Math.min(index, options.length - 1));
  options.forEach((option, optionIndex) => {
    option.setAttribute("aria-selected", String(optionIndex === controller.activeIndex));
  });
  const active = options[controller.activeIndex];
  controller.input.setAttribute("aria-activedescendant", active.id);
  const optionTop = active.offsetTop;
  const optionBottom = optionTop + active.offsetHeight;
  const visibleTop = controller.list.scrollTop;
  const visibleBottom = visibleTop + controller.list.clientHeight;
  if (optionTop < visibleTop) {
    controller.list.scrollTop = Math.max(0, optionTop - 6);
  } else if (optionBottom > visibleBottom) {
    controller.list.scrollTop = optionBottom - controller.list.clientHeight + 6;
  }
}

function commitLookupValue(controller, value, confirmedNew = false) {
  controller.input.removeAttribute("aria-invalid");
  controller.phoneTrigger.removeAttribute("aria-invalid");
  controller.creating = false;
  controller.input.value = value;
  controller.confirmedNewValue = confirmedNew ? lookupKey(value) : "";
  controller.input.dispatchEvent(new Event("input", { bubbles: true }));
  renderLookupCombobox(controller, { open: false });
}

function confirmNewLookupOption(controller) {
  commitLookupValue(controller, controller.input.value, true);
}

function activateLookupOption(controller, option) {
  if (!option) return;
  if (option.dataset.lookupValue) {
    commitLookupValue(controller, option.dataset.lookupValue);
    return;
  }
  if (option.hasAttribute("data-lookup-create")) {
    controller.creating = true;
    renderLookupCombobox(controller, { open: false });
    controller.status.querySelector('[data-lookup-confirm]')?.focus();
  }
}

function renderLookupCombobox(controller, { open = document.activeElement === controller.input, error = false } = {}) {
  if (controller.clear) controller.clear.hidden = !controller.input.value;
  syncMobileLookupTrigger(controller);
  const value = controller.input.value.trim();
  const normalized = normalizeLookupValue(value);
  const label = lookupLabel(controller.key);
  const catalog = orderedLookupCatalog(controller);
  const exact = exactLookupEntry(value, catalog);
  const visibleOptions = searchLookupCatalog(value, catalog);
  const suggestions = visibleOptions.filter(entry => entry.match === 'similar');
  const confirmedNew = Boolean(value && controller.confirmedNewValue === lookupKey(value));
  controller.pendingSuggestion = suggestions[0] ?? null;
  const existingRows = visibleOptions.map((entry, index) => `
    <li class="lookup-option${entry.match === 'similar' ? ' is-suggested' : ''}"
      id="${escapeHtml(controller.input.id)}-lookup-option-${index}" role="option" aria-selected="false"
      data-lookup-value="${escapeHtml(entry.name)}">
      <span>${escapeHtml(entry.name)}</span>
      <small>${escapeHtml(entry.match === 'similar' ? 'Did you mean?' : entry.match === 'alias' ? `Also known as ${entry.matchedAlias}` : entry.context || 'Existing')}</small>
    </li>`).join('');
  const createRow = value && !exact ? `
    <li class="lookup-option lookup-create-option" id="${escapeHtml(controller.input.id)}-lookup-option-${visibleOptions.length}"
      role="option" aria-selected="false" data-lookup-create>
      <span>Add “${escapeHtml(value)}”</span><small>New ${escapeHtml(label)} · review before adding</small>
    </li>` : '';
  const empty = value && !visibleOptions.length ? `<li class="lookup-empty" role="presentation">No existing ${label === 'location' ? 'locations' : 'cuisines'} found</li>` : '';
  controller.list.innerHTML = `${existingRows}${empty}${createRow}`;
  const announcement = `${visibleOptions.length} existing ${label === 'location' ? 'locations' : 'cuisines'} found${exact ? `. Selected ${exact.name}` : ''}.`;
  if (controller.announcement.textContent !== announcement) controller.announcement.textContent = announcement;

  const showOptions = Boolean(open && !phoneChoiceLayout.matches && controller.list.children.length);
  if (showOptions) {
    openLookupOptions(controller);
    if (visibleOptions.length) setActiveLookupOption(controller, 0);
    else {
      controller.activeIndex = -1;
      controller.input.removeAttribute('aria-activedescendant');
    }
  } else {
    closeLookupOptions(controller);
  }

  controller.status.className = "lookup-match-status";
  controller.status.removeAttribute("tabindex");
  if (!value) {
    controller.status.hidden = true;
    controller.status.innerHTML = '';
    return;
  }
  controller.status.hidden = false;
  if (exact) {
    controller.status.classList.add('is-existing');
    controller.status.innerHTML = `Using existing ${escapeHtml(label)} · <strong>${escapeHtml(exact.name)}</strong>`;
    return;
  }
  if (controller.creating || error) {
    controller.status.classList.add('is-suggestion', 'is-creation');
    if (error) controller.status.classList.add('is-error');
    const matches = visibleOptions.filter(entry => entry.match === 'similar');
    controller.status.innerHTML = `
      <span>${matches.length ? 'Did you mean?' : `New ${escapeHtml(label)}: review before adding`}</span>
      ${matches.map(entry => `<button type="button" data-lookup-use="${escapeHtml(entry.name)}">${escapeHtml(entry.name)}</button>`).join('')}
      <span class="lookup-create-preview">${escapeHtml(value)}</span>
      ${label === 'location' ? '<span>Use an area name. Include the city if needed.</span>' : '<span>Use a familiar cuisine name; distinct categories stay separate.</span>'}
      <div class="lookup-create-actions">
        <button type="button" data-lookup-confirm>Create new ${escapeHtml(label)}</button>
        <button type="button" data-lookup-cancel>Keep searching</button>
      </div>`;
    return;
  }
  if (confirmedNew) {
    controller.status.classList.add('is-new');
    controller.status.innerHTML = `New ${escapeHtml(label)} confirmed · <strong>${escapeHtml(value)}</strong>`;
    return;
  }
  controller.status.hidden = true;
  controller.status.innerHTML = '';

}

// Fixed top-layer popovers do not inherit their DOM parent's native scroll chain.
// Keep native list scrolling, and hand off only an outward gesture at an edge.
function connectLookupScroll(list, input) {
  const handoff = (event, delta) => {
    if (!delta || !event.cancelable || !list.matches(':popover-open')) return;
    const atEdge = delta < 0 ? list.scrollTop <= 1 : list.scrollTop + list.clientHeight >= list.scrollHeight - 1;
    if (!atEdge) return;
    for (let parent = input.parentElement; parent; parent = parent.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight) {
        event.preventDefault();
        parent.scrollTop += delta;
        return;
      }
      if (parent.matches('dialog')) return;
    }
  };
  list.addEventListener('wheel', event => {
    if (event.ctrlKey || event.metaKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const scale = event.deltaMode === 1 ? parseFloat(getComputedStyle(list).lineHeight) || 20 : event.deltaMode === 2 ? list.clientHeight : 1;
    handoff(event, event.deltaY * scale);
  }, { passive: false });
  let touch = null;
  list.addEventListener('touchstart', event => {
    touch = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
  }, { passive: true });
  list.addEventListener('touchmove', event => {
    if (!touch || event.touches.length !== 1) { touch = null; return; }
    const next = event.touches[0];
    const delta = touch.y - next.clientY;
    if (Math.abs(delta) >= Math.abs(touch.x - next.clientX)) handoff(event, delta);
    touch = { x: next.clientX, y: next.clientY };
  }, { passive: false });
  const reset = () => { touch = null; };
  list.addEventListener('touchend', reset, { passive: true });
  list.addEventListener('touchcancel', reset, { passive: true });
}

function initLookupCombobox(input, list, status, key, signal) {
  if (!input || !list || !status) return null;
  const controller = {
    input,
    list,
    status,
    key,
    options: [],
    activeIndex: -1,
    confirmedNewValue: "",
    creating: false,
    pendingSuggestion: null,
    closeTimer: 0
  };
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "capture-choice-trigger";
  trigger.dataset.lookupFor = input.id;
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.setAttribute("aria-controls", "captureChoiceSheet");
  trigger.setAttribute("aria-expanded", "false");
  trigger.addEventListener("click", () => openMobileLookup(controller));
  input.before(trigger);
  controller.phoneTrigger = trigger;
  syncMobileLookupTrigger(controller);
  const announcement = document.createElement('span');
  announcement.className = 'visually-hidden';
  announcement.setAttribute('role', 'status');
  announcement.setAttribute('aria-live', 'polite');
  input.closest('.lookup-combobox').append(announcement);
  controller.announcement = announcement;
  lookupComboboxes.set(input, controller);
  input.closest('dialog')?.addEventListener('close', () => closeLookupOptions(controller, { immediate: true }), { signal });
  list.setAttribute('popover', 'manual');
  connectLookupScroll(list, input);
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'lookup-clear lookup-clear-text';
  clear.setAttribute('aria-label', `Clear ${lookupLabel(key)}`);
  clear.textContent = 'Clear';
  input.after(clear);
  controller.clear = clear;
  clear.hidden = !input.value;
  clear.addEventListener('pointerdown', event => event.preventDefault());
  clear.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    input.value = '';
    controller.confirmedNewValue = '';
    input.removeAttribute('aria-invalid');
    input.focus({ preventScroll: true });
    input.dispatchEvent(new Event('input', { bubbles: true }));
    renderLookupCombobox(controller, { open: false });
    controller.announcement.textContent = `${lookupLabel(controller.key)} cleared. Choose another or leave it blank.`;
  });
  document.addEventListener('pointerdown', event => {
    if (!input.closest('.lookup-combobox').contains(event.target) && !status.contains(event.target)) closeLookupOptions(controller);
  }, { signal });
  input.closest('dialog')?.addEventListener('cancel', event => {
    if (input.getAttribute('aria-expanded') === 'true') {
      event.preventDefault();
      closeLookupOptions(controller, { immediate: true });
    }
  }, { signal });
  const reposition = () => {
    if (input.getAttribute('aria-expanded') !== 'true') return;
    if (phoneChoiceLayout.matches) closeLookupOptions(controller, { immediate: true });
    else positionLookupOptions(controller);
  };
  window.addEventListener('resize', reposition, { signal });
  window.visualViewport?.addEventListener('resize', reposition, { signal });
  window.visualViewport?.addEventListener('scroll', reposition, { signal });
  for (let parent = input.parentElement; parent; parent = parent.parentElement) {
    parent.addEventListener('scroll', reposition, { signal });
    if (parent.matches('dialog')) break;
  }


  input.addEventListener("focus", () => renderLookupCombobox(controller, { open: true }));
  input.addEventListener("click", () => renderLookupCombobox(controller, { open: true }));
  input.addEventListener("input", () => {
    const normalized = lookupKey(input.value);
    if (controller.confirmedNewValue !== normalized) controller.confirmedNewValue = "";
    controller.creating = false;
    renderLookupCombobox(controller, { open: document.activeElement === input });
  });
  input.addEventListener("blur", () => {
    window.setTimeout(() => {
      const focused = document.activeElement;
      if (focused === input || controller.list.contains(focused) || controller.status.contains(focused)) return;
      closeLookupOptions(controller);
    }, 0);
  });
  input.addEventListener("keydown", (event) => {
    const optionCount = controller.list.querySelectorAll("[role='option']").length;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (input.getAttribute("aria-expanded") !== "true") renderLookupCombobox(controller, { open: true });
      if (!optionCount) return;
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setActiveLookupOption(controller, controller.activeIndex < 0 ? 0 : controller.activeIndex + delta);
      return;
    }
    if (event.key === 'Enter' && input.getAttribute('aria-expanded') === 'true' && controller.activeIndex < 0) {
      event.preventDefault();
      controller.announcement.textContent = 'No matching choice. Select Add to review a new entry.';
      return;
    }
    if (event.key === "Enter" && input.getAttribute("aria-expanded") === "true" && controller.activeIndex >= 0) {
      const active = controller.list.querySelectorAll("[role='option']")[controller.activeIndex];
      if (active) {
        event.preventDefault();
        activateLookupOption(controller, active);
      }
      return;
    }
    if (event.key === "Escape" && input.getAttribute("aria-expanded") === "true") {
      event.preventDefault();
      event.stopPropagation();
      closeLookupOptions(controller);
    }
  });

  list.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse") event.preventDefault();
  });
  list.addEventListener("click", (event) => {
    activateLookupOption(controller, event.target.closest("[role='option']"));
  });
  list.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const option = event.target.closest("[role='option']");
    if (!option) return;
    const options = [...list.querySelectorAll("[role='option']")];
    setActiveLookupOption(controller, options.indexOf(option));
  });
  status.addEventListener("click", (event) => {
    const use = event.target.closest("[data-lookup-use]");
    if (use) {
      commitLookupValue(controller, use.dataset.lookupUse);
      input.focus();
      renderLookupCombobox(controller, { open: false });
      return;
    }
    if (event.target.closest("[data-lookup-confirm]")) {
      confirmNewLookupOption(controller);
      input.focus();
      renderLookupCombobox(controller, { open: false });
    }
    if (event.target.closest('[data-lookup-cancel]')) {
      controller.creating = false;
      input.focus();
      renderLookupCombobox(controller, { open: true });
    }
  });
  return controller;
}

function lookupFocusTarget(controller) {
  return phoneChoiceLayout.matches ? controller.phoneTrigger : controller.input;
}

function updateLookupCombobox(input, key, options) {
  const controller = lookupComboboxes.get(input);
  if (!controller) return;
  const nextOptions = orderedLookupOptions(key, options);
  if (controller.key === key && JSON.stringify(controller.options) === JSON.stringify(nextOptions)) return;
  controller.key = key;
  controller.clear?.setAttribute("aria-label", `Clear ${lookupLabel(key)}`);
  controller.options = nextOptions;
  renderLookupCombobox(controller, { open: false });
}

function resolveLookupValue(input, { requireDecision = false } = {}) {
  const controller = lookupComboboxes.get(input);
  const value = input.value.trim();
  if (!controller || !value) return { valid: true, value };
  const catalog = lookupCatalog(controller.key);
  const exact = exactLookupEntry(value, catalog);
  if (exact) {
    input.value = exact.name;
    renderLookupCombobox(controller, { open: false });
    return { valid: true, value: exact.name, entry: exact };
  }
  const suggestion = searchLookupCatalog(value, catalog).find(entry => entry.match === 'similar');
  const confirmedNew = controller.confirmedNewValue === lookupKey(value);
  if (requireDecision && !confirmedNew) {
    renderLookupCombobox(controller, { open: false, error: true });
    return { valid: false, value, suggestion: suggestion?.name ?? '', controller };
  }
  return { valid: true, value: canonicalLookupValue(value, []), entry: null };

}

function renderFilters(matchingCount) {
  syncSearchClearButton();
  const locationOptions = mergedLookupOptions("location");
  const cuisineOptions = mergedLookupOptions("cuisine");
  const selectedLocation = canonicalLookupValue(els.locationFilter.value, lookupCatalog("location")) || "all";
  const selectedCuisine = canonicalLookupValue(els.cuisineFilter.value, lookupCatalog("cuisine")) || "all";

  for (const [select, options, allLabel, selected] of [
    [els.locationFilter, locationOptions, 'All locations', selectedLocation],
    [els.cuisineFilter, cuisineOptions, 'All cuisines', selectedCuisine]
  ]) {
    // An unknown or temporarily unavailable deep-link remains a clearable
    // no-results filter, rather than silently broadening to All.
    if (selected !== 'all' && !options.includes(selected)) options.push(selected);
    const fingerprint = JSON.stringify(options);
    if (select.dataset.optionsFingerprint !== fingerprint) {
      select.innerHTML = `<option value="all">${allLabel}</option>${options.map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`).join('')}`;
      select.dataset.optionsFingerprint = fingerprint;
    }
  }

  els.locationFilter.value = locationOptions.includes(selectedLocation) ? selectedLocation : "all";
  els.cuisineFilter.value = cuisineOptions.includes(selectedCuisine) ? selectedCuisine : "all";

  renderRestaurantOptionSelect(els.locationSelect, locationOptions, "Select location");
  for (const { input } of restaurantLocationRows.values()) updateLookupCombobox(input, "location", locationOptions);
  renderRestaurantOptionSelect(els.cuisineSelect, cuisineOptions, "Select cuisine");
  renderVisitFilter();
  renderPlaylistFilter(matchingCount);
  renderAppliedFilters();
}

function optionPlaceholder(key) {
  if (key === "location") return "Select location";
  if (key === "cuisine") return "Select cuisine";
  return "Select playlist";
}

function renderRestaurantOptionSelect(select, options, placeholder, allowEmpty = false) {
  if (select.tagName === "INPUT") {
    const key = select.id === "locationSelect" ? "location" : "cuisine";
    updateLookupCombobox(select, key, options);
    select.placeholder = key === "location" ? "Search locations" : "Search cuisines";
    return;
  }
  const current = select.value;
  select.innerHTML = [
    allowEmpty ? `<option value="">No playlist</option>` : `<option value="" disabled>${placeholder}</option>`,
    ...options.map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`),
    `<option value="__new">+ Add new…</option>`
  ].join("");
  if (allowEmpty && !current) {
    select.value = "";
  } else {
    select.value = options.includes(current) || current === "__new" ? current : allowEmpty ? "" : "";
  }
}

function getRestaurantOption(select, input) {
  if (select.tagName === "INPUT") {
    const value = select.value.trim();
    const controller = lookupComboboxes.get(select);
    return canonicalLookupValue(value, lookupCatalog(controller?.key ?? (select.id === "locationSelect" ? "location" : "cuisine")));
  }
  if (select.value === "__new") return input.value.trim();
  return select.value.trim();
}

function setRestaurantOption(select, input, key, value) {
  const options = mergedLookupOptions(key);
  const allowEmpty = key === "playlist";
  renderRestaurantOptionSelect(select, options, optionPlaceholder(key), allowEmpty);

  if (select.tagName === "INPUT") {
    select.value = value ?? "";
    const controller = lookupComboboxes.get(select);
    if (controller) {
      controller.confirmedNewValue = "";
      renderLookupCombobox(controller, { open: false });
    }
    input.value = "";
    input.hidden = true;
    input.required = false;
    return;
  }

  if (!value) {
    select.value = allowEmpty ? "" : "";
    input.value = "";
    input.hidden = true;
    input.required = false;
    return;
  }

  if (value && options.includes(value)) {
    select.value = value;
    input.value = "";
    input.hidden = true;
    input.required = false;
    return;
  }

  select.value = "__new";
  input.value = value ?? "";
  input.hidden = false;
  input.required = allowEmpty ? false : true;
}

function activePlaylistFilterValue() {
  const value = state.playlistFilter ?? "all";
  return value !== "all" && value !== "__none__" ? value : "";
}

function toggleCustomRestaurantOption(select, input) {
  if (select.tagName === "INPUT") return;
  const isCustom = select.value === "__new";
  input.hidden = !isCustom;
  input.required = isCustom;
  if (!isCustom) {
    input.value = "";
    return;
  }
  input.focus();
}

function renderAuth() {
  els.authForm.hidden = !canUseSupabase || Boolean(state.session);
  els.googleSignInButton.hidden = !canUseSupabase || Boolean(state.session);
  els.authDivider.hidden = !canUseSupabase || Boolean(state.session);
  els.signOutButton.hidden = !canUseSupabase || !state.session;
  els.ownerActions.hidden = !isSuperuser();
  document.querySelector("#lookupManagement").hidden = !isSuperuser();
  const photoThumbsActions = document.querySelector("#photoThumbsActions");
  const photoThumbsLabel = document.querySelector("#photoThumbsLabel");
  const photoThumbsStatus = document.querySelector("#photoThumbsStatus");
  const showThumbsTools = isSuperuser() && Boolean(state.thumbColumnsReady);
  if (photoThumbsActions) photoThumbsActions.hidden = !showThumbsTools;
  if (photoThumbsLabel) photoThumbsLabel.hidden = !showThumbsTools;
  if (photoThumbsStatus && !showThumbsTools) photoThumbsStatus.hidden = true;
  const release = readReleaseMetadata();
  const showOwnerRelease = shouldShowOwnerRelease(state.session?.user?.email, release);
  if (els.ownerReleaseBar) els.ownerReleaseBar.hidden = true;
  if (els.ownerReleaseText) els.ownerReleaseText.textContent = "";
  if (els.releaseDiagnostics) els.releaseDiagnostics.hidden = !showOwnerRelease;
  if (els.settingsReleaseText) {
    els.settingsReleaseText.textContent = showOwnerRelease ? formatReleaseLabel(release) : "";
  }
  const canAddPlace = !canUseSupabase || state.canEdit;
  const accessPending = isAccessPending();
  const accountName = state.session ? (editorDisplayName() || "Savour editor") : canUseSupabase ? "Public view" : "Local journal";
  const accountInitial = Array.from(accountName.trim())[0]?.toLocaleUpperCase() || "F";
  const guestAvatarSvg = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8.5" r="3.5"/><path d="M5.5 19.5a6.5 6.5 0 0 1 13 0"/></svg>';
  if (els.accountAvatar) {
    if (state.session) els.accountAvatar.textContent = accountInitial;
    else els.accountAvatar.innerHTML = guestAvatarSvg;
  }
  if (els.accountMenuAvatar) {
    if (state.session) els.accountMenuAvatar.textContent = accountInitial;
    else els.accountMenuAvatar.innerHTML = guestAvatarSvg;
  }
  if (els.accountMenuIdentity) els.accountMenuIdentity.textContent = accountName;
  const accountStatus = state.session ? "Signed in" : canUseSupabase ? "Browsing" : "On this device";
  if (els.accountTriggerStatus) els.accountTriggerStatus.textContent = accountStatus;
  const queued = state.canEdit && canUseSupabase ? pendingOperations().length : 0;
  const syncNotice = !canUseSupabase || !state.canEdit ? "" : state.syncError ? "Sync needs attention"
    : !navigator.onLine ? "Offline" : queued ? `${queued} pending` : "";
  els.accountAvatar?.toggleAttribute("data-sync-notice", Boolean(syncNotice));
  if (els.accountMenuStatus) els.accountMenuStatus.textContent = [state.session?.user?.email || accountStatus, syncNotice].filter(Boolean).join(" · ");
  if (els.accountSignOutButton) els.accountSignOutButton.hidden = els.signOutButton.hidden;
  document.documentElement.classList.toggle("can-edit-journal", canAddPlace);
  if (els.refreshLogButton) els.refreshLogButton.disabled = state.refreshing;
  if (els.refreshLogStatus) els.refreshLogStatus.textContent = state.refreshing ? "Checking…" : "";
  const isOrderInSection = state.section === "order_in";
  const addPlaceBaseLabel = isOrderInSection ? "Add order-in place" : "Add restaurant";
  if (els.quickAddButton) {
    els.quickAddButton.disabled = accessPending;
    els.quickAddButton.setAttribute('aria-busy', String(accessPending));
    const accessibleLabel = canAddPlace ? addPlaceBaseLabel : `${addPlaceBaseLabel} — sign in to edit`;
    els.quickAddButton.setAttribute("aria-label", accessibleLabel);
    els.quickAddButton.title = accessibleLabel;
    const labelEl = els.quickAddButton.querySelector(".quick-add-label");
    if (labelEl) labelEl.textContent = addPlaceBaseLabel;
    els.quickAddButton.dataset.requiresSignIn = String(!canAddPlace);
  }
  if (els.dockAddButton) {
    els.dockAddButton.hidden = !canAddPlace && !accessPending;
    els.dockAddButton.disabled = accessPending;
    els.dockAddButton.setAttribute('aria-busy', String(accessPending));
    els.dockAddButton.setAttribute("aria-label", addPlaceBaseLabel);
    els.dockAddButton.title = addPlaceBaseLabel;
    els.dockAddButton.dataset.requiresSignIn = String(!canAddPlace);
  }
  updatePlaylistManageControls();

  const guest = canUseSupabase && state.authResolved && !state.session;
  const waiting = canUseSupabase && state.authResolved && state.accessResolved && state.session && !state.canEdit;
  document.querySelector('#settingsSignInButton').hidden = !guest;
  els.guestAccess.hidden = !guest && !waiting;
  const guestGoogleSlot = document.querySelector('#guestGoogleSignInSlot');
  const guestGoogleBtn = document.querySelector('#guestGoogleSignInButton');
  if (guest) {
    if (googleAuth?.isEnabled() && guestGoogleSlot) {
      if (guestGoogleSlot.hidden) {
        guestGoogleBtn.hidden = false;
        void googleAuth.mountButton(guestGoogleSlot, guestGoogleBtn);
      }
    } else {
      if (guestGoogleSlot) guestGoogleSlot.hidden = true;
      guestGoogleBtn.hidden = false;
    }
  } else {
    if (guestGoogleSlot) guestGoogleSlot.hidden = true;
    guestGoogleBtn.hidden = true;
  }
  document.querySelector('#guestEmailSignInButton').hidden = !guest;
  document.querySelector('#guestRefreshAccessButton').hidden = !waiting;
  document.querySelector('#guestRefreshAccessButton').disabled = state.refreshing || state.checkingAccess;
  document.querySelector('#guestAccessTitle').textContent = waiting ? state.accessError ? 'Editing access unavailable' : 'Waiting for approval' : 'Browsing as a guest';
  document.querySelector('#guestAccessDetail').textContent = waiting ? state.accessError ? 'We could not check your approval. Try again.' : 'The owner will approve your account. Keep browsing meanwhile.' : 'Sign in to add places, dishes and reviews.';
  if (state.session && document.querySelector('#authModal').open) closeAuthModal();

  if (!canUseSupabase) {
    setSync("Local only", "Cloud sync will turn on after Supabase config is deployed.");
    return;
  }

  if (!navigator.onLine) {
    const cachedAt = state.lastSyncedAt
      ? new Date(state.lastSyncedAt).toLocaleString()
      : "unknown time";
    const queuedText = queued ? ` ${queued} ${queued === 1 ? "save is" : "saves are"} safely waiting on this device.` : "";
    setSync("Offline Mode", `Viewing cached data from ${cachedAt}.${queuedText} Sync resumes when online.`);
    return;
  }

  if (els.syncRetryButton) {
    els.syncRetryButton.hidden = !state.syncError || state.loading;
  }

  if (els.adminPanel) {
    els.adminPanel.hidden = !isSuperuser();
  }

  if (state.syncError && !state.loading) {
    setSync("Sync failed", state.syncError);
    return;
  }

  if (state.accessError && !state.checkingAccess) {
    setSync("Approval check failed", state.accessError);
    return;
  }

  if (!state.session) {
    setSync("Public view", "Anyone can view. Sign in with an approved account to edit.");
    return;
  }

  if (state.checkingAccess) {
    setSync("Signing in", "Checking edit access…");
    return;
  }

  if (!state.canEdit) {
    setSync(
      "Waiting for approval",
      `${state.session.user.email} is signed in. The owner will see your request in Pending approval — you can keep browsing until approved.`
    );
    return;
  }

  if (!state.loading) {
    const pendingCount = queued;
    if (pendingCount) {
      setSync(
        "Finishing saved changes",
        `${pendingCount} ${pendingCount === 1 ? "save is" : "saves are"} queued safely on this device and will retry automatically.`
      );
    } else if (state.cacheError) {
      setSync("Cloud connected", state.cacheError);
    } else {
      setSync("Approved editor", state.session.user.email);
    }
  }
}

function renderList(restaurants, rowFingerprints, narrowLayout) {
  if (!narrowLayout && state.panelView === "map") {
    void renderMapView();
    return;
  }

  els.restaurantList.setAttribute("aria-busy", String(state.loading));

  if (state.loading) {
    if (!els.restaurantList.querySelector('[data-loading]')) {
      els.restaurantList.replaceChildren(...["lead", "tile", "tile", "wide"].map((layout) => {
        const clone = document.querySelector('#restaurantLoadingTemplate').content.cloneNode(true);
        clone.firstElementChild?.setAttribute("data-layout", layout);
        return clone;
      }));
    }
    return;
  }

  if (isEditablePlaylist(state.playlistFilter) && playlistPlaceCount(state.playlistFilter) === 0) {
    const canAdd = state.canEdit || !canUseSupabase;
    const addLabel = state.section === "order_in" ? "Add order-in place" : "Add restaurant";
    els.restaurantList.innerHTML = `<div class="empty-state playlist-empty-state"><h3>${escapeHtml(state.playlistFilter)}</h3><p>No places in this playlist yet.</p>${canAdd ? `<p class="muted">Add a place here, or choose this playlist in an existing place’s details.</p><div class="empty-recovery-actions"><button type="button" class="secondary-action" data-create-playlist-place>${addLabel}</button></div>` : ''}</div>`;
    return;
  }

  const sectionPlaces = activeSectionRestaurants(state.section);
  if (!state.data.length) {
    const hint = canUseSupabase && !state.session
      ? "Sign in with an approved account to add the first place."
      : canUseSupabase && state.session && !state.canEdit
        ? "Waiting for edit approval before you can add places."
        : state.section === "order_in"
          ? "Add your first order-in place to start the delivery list."
          : "Add your first restaurant to start the shared log.";
    els.restaurantList.innerHTML = `<div class="empty-state">${hint}</div>`;
    return;
  }

  if (!sectionPlaces.length && !els.searchInput.value.trim() && !state.wantToGoFilter) {
    const canAdd = state.canEdit || !canUseSupabase;
    const isOrderInSection = state.section === "order_in";
    els.restaurantList.innerHTML = isOrderInSection
      ? `<div class="empty-state empty-state--section">
          <div class="empty-state-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8h12l1 12H5L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg></div>
          <h3>No order-in spots yet</h3>
          <p>Keep your favorite delivery spots and ordering links here.</p>
          ${canAdd ? `<div class="empty-recovery-actions"><button type="button" class="primary-action compact" data-create-playlist-place>+ Add order-in place</button></div>` : ""}
        </div>`
      : `<div class="empty-state empty-state--section">
          <h3>No dine-in places yet</h3>
          <p>Add a dine-in restaurant or switch to Order in to browse delivery spots.</p>
          ${canAdd ? `<div class="empty-recovery-actions"><button type="button" class="primary-action compact" data-create-playlist-place>+ Add restaurant</button></div>` : ""}
        </div>`;
    return;
  }

  if (!restaurants.length) {
    const isOrderInSection = state.section === "order_in";
    const onlyEmptySaved = state.wantToGoFilter
      && !wantToGoCount()
      && !els.searchInput.value.trim()
      && (isOrderInSection || !els.locationFilter?.value || els.locationFilter.value === "all")
      && (!els.cuisineFilter?.value || els.cuisineFilter.value === "all")
      && (!els.priceFilter?.value || els.priceFilter.value === "all")
      && (!els.ratingFilter?.value || els.ratingFilter.value === "0")
      && (!isOrderInSection || !state.fastFoodFilter)
      && !els.needsDetailsFilter?.checked
      && state.visitFilter === "all"
      && state.playlistFilter === "all";
    if (onlyEmptySaved) {
      const otherSection = isOrderInSection ? "dine_in" : "order_in";
      const otherSavedCount = activeSectionRestaurants(otherSection).filter(isWantToGo).length;
      const otherLabel = journalSectionLabel(otherSection);
      const savedHeading = isOrderInSection ? "No saved places in Order in" : "No saved places yet";
      const savedCopy = otherSavedCount > 0
        ? `You have ${otherSavedCount} saved ${otherSavedCount === 1 ? "place" : "places"} in ${otherLabel}.`
        : isOrderInSection
          ? "Tap the bookmark icon on any order-in spot to keep it handy for next time."
          : "Tap the bookmark icon on any restaurant to save it for later.";
      els.restaurantList.innerHTML = `<div class="empty-state empty-state--saved"><div class="empty-state-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M6 4h12v16l-6-4-6 4z"/></svg></div><h3>${savedHeading}</h3><p>${savedCopy}</p><div class="empty-recovery-actions">${otherSavedCount > 0 ? `<button type="button" class="primary-action compact" data-switch-section-saved="${otherSection}">See ${otherSavedCount} saved in ${otherLabel}</button>` : ""}<button type="button" class="secondary-action" data-browse-recovery="saved">View feed</button></div></div>`;
      return;
    }
    const crossMatch = crossSectionSearchMatches();
    const crossMatchButton = crossMatch.count > 0
      ? `<button type="button" class="primary-action compact" data-switch-section-search="${crossMatch.otherSection}">See ${crossMatch.count} ${crossMatch.count === 1 ? "match" : "matches"} in ${journalSectionLabel(crossMatch.otherSection)}</button>`
      : "";
    const playlistName = state.playlistFilter === "__none__" ? "Unsorted" : state.playlistFilter;
    const scoped = state.playlistFilter !== "all";
    const query = els.searchInput.value.trim();
    const narrowed = activeFilterCount() > 0 || state.visitFilter !== "all";
    const otherFilters = activeFilterCount() > Number(scoped) || state.visitFilter !== "all";
    const feedCount = state.wantToGoFilter && query
      ? filteredRestaurants(state.section, { savedOnly: false }).length : 0;
    const heading = state.wantToGoFilter ? "No saved places match" : "No places match";
    const hint = feedCount || crossMatch.count ? "" : query
      ? "Try another place or dish name."
      : "Try a different filter to see more places.";
    els.restaurantList.innerHTML = `<div class="empty-state empty-state--filtered">
      <div class="empty-state-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/></svg></div>
      <h3>${heading}${scoped ? ` in ${escapeHtml(playlistName)}` : ""}</h3>
      ${hint ? `<p>${hint}</p>` : ""}
      <div class="empty-recovery-actions">
        ${feedCount ? `<button class="primary-action compact" type="button" data-browse-recovery="saved">See ${feedCount} ${feedCount === 1 ? "match" : "matches"} in Feed</button>` : ""}
        ${crossMatchButton}
        ${scoped && (query || otherFilters) ? '<button type="button" class="secondary-action" data-browse-recovery="playlist">Clear playlist</button>' : ''}
        ${query ? '<button type="button" class="secondary-action" data-browse-recovery="search">Clear search</button>' : ''}
        ${narrowed ? `<button type="button" class="secondary-action" data-browse-recovery="filters">${query ? "Clear search and filters" : "Reset filters"}</button>` : ''}
      </div>
    </div>`;
    return;
  }

  if (!els.restaurantList.querySelector(".restaurant-row[data-id]")) {
    els.restaurantList.replaceChildren();
  }
  const media = new Set(restaurants.filter(restaurantPrimaryMedia).map(restaurant => restaurant.id));
  const uniform = Boolean(els.searchInput.value.trim());
  const isListLayout = window.innerWidth <= 980 ? state.mobileLayout === "list" : state.desktopLayout === "split";
  // In Grid view, promote the first photo-bearing place into the lead slot so the
  // opening screen leads with food even when the newest entry has no photo yet.
  const ordered = isListLayout
    ? restaurants
    : orderForMixedFeed(restaurants, { hasPhoto: restaurant => media.has(restaurant.id), uniform });
  // Search results stay uniform so matched dish names have room and scan evenly.
  const feedLayout = mixedLayout(ordered, {
    hasPhoto: restaurant => media.has(restaurant.id),
    uniform
  });
  const primaryLcpId = ordered.find(restaurant => feedLayout.get(restaurant.id) === "lead")?.id
    ?? ordered.find(restaurant => media.has(restaurant.id))?.id
    ?? null;
  reconcileKeyedChildren(els.restaurantList, ordered, {
    getKey: (restaurant) => restaurant.id,
    create: (restaurant) => htmlToElement(restaurantRowHtml(restaurant, rowFingerprints.get(restaurant.id), { isPrimaryLcp: restaurant.id === primaryLcpId, layout: feedLayout.get(restaurant.id) })),
    update: (node, restaurant) => updateRestaurantRow(node, restaurant, rowFingerprints.get(restaurant.id), { isPrimaryLcp: restaurant.id === primaryLcpId, layout: feedLayout.get(restaurant.id) })
  });
}

function htmlToElement(html) {
  const template = document.createElement("template");
  template.innerHTML = html.trim();
  return template.content.firstElementChild;
}

function restaurantRowLabel(restaurant) {
  const isOrderIn = restaurantIsOrderIn(restaurant);
  const statusText = restaurantVisitStatus(restaurant) === "been"
    ? (isOrderIn ? "Ordered" : "Visited")
    : (isOrderIn ? "Not ordered" : "Not visited");
  return `${restaurant.name}, ${statusText}${isWantToGo(restaurant) ? ", saved" : ""}`;
}

function restaurantRowHtml(restaurant, fingerprint, { isPrimaryLcp = false, layout = "wide" } = {}) {
  const { matches, media } = browsePresentation(restaurant);
  return `
        <article class="restaurant-row ${restaurant.id === state.selectedId ? "active" : ""}" tabindex="-1" data-id="${restaurant.id}" data-layout="${layout}"${media ? "" : ` data-cover="${coverTone(restaurant.id)}"`} data-fingerprint="${escapeHtml(fingerprint)}">
          ${restaurantRowInnerHtml(restaurant, { isPrimaryLcp, layout, matches, media })}
        </article>`;
}

function matchingDishes(restaurant) {
  const query = els.searchInput.value.trim().toLowerCase();
  return query ? activeRecords(restaurant.dishes ?? []).filter(dish => dish.name.toLowerCase().includes(query)) : [];
}

function highlightSearch(value) {
  const text = String(value ?? "");
  const term = els.searchInput.value.trim();
  const start = term ? text.toLowerCase().indexOf(term.toLowerCase()) : -1;
  if (start < 0) return escapeHtml(text);
  const end = start + term.length;
  return escapeHtml(text.slice(0, start)) + "<mark>" + escapeHtml(text.slice(start, end)) + "</mark>" + escapeHtml(text.slice(end));
}

function browsePresentation(restaurant) {
  const matches = matchingDishes(restaurant);
  const match = matches[0];
  const photo = match && galleryPhotos(match)[0];
  const media = photo
    ? { src: photo.photo, photo: photo.photo, thumb: photo.thumb || photo.photo, source: "dish" }
    : restaurantPrimaryMedia(restaurant);
  return { matches, media };
}

function matchedDishHint(matches) {
  const more = matches.length - 1;
  return `<div class="matched-dish-hint">${libraryDishIcon}<span><span class="visually-hidden">Matching dishes: </span>${highlightSearch(matches[0].name)}</span>${more
    ? `<button type="button" data-show-matches aria-label="Show all ${matches.length} matching dishes" aria-haspopup="dialog" aria-controls="dishMatches">${more} more</button>`
    : ""}</div>`;
}

function restaurantQuoteText(restaurant) {
  const quote = featuredReview(restaurantRatings(restaurant));
  return quote ? { text: quote.text, author: ratingLabelFor(quote.entry) } : null;
}

function restaurantRowInnerHtml(restaurant, { isPrimaryLcp, layout, matches, media }) {
  const quote = matches.length ? null : restaurantQuoteText(restaurant);
  const isOrderIn = restaurantIsOrderIn(restaurant);
  const locations = restaurantLocations(restaurant);
  const primaryArea = locations[0]?.location || String(restaurant.location ?? "").trim();
  const branchExtra = !isOrderIn && locations.length > 1 ? locations.length - 1 : 0;
  const orderChannels = isOrderIn ? restaurantOrderChannels(restaurant) : [];
  const primaryChannel = orderChannels[0] ?? null;
  const extraChannels = orderChannels.length > 1 ? orderChannels.length - 1 : 0;
  const isFastFood = isOrderIn && restaurantIsFastFood(restaurant);
  const highlightDish = isOrderIn ? highlightedOrderDish(restaurant) : null;
  const cuisineTags = String(restaurant.cuisine ?? "").split(",").map((item) => item.trim()).filter(Boolean);
  const priceLabel = restaurantPriceLabel(restaurant.price);
  const primaryMetaSegments = isOrderIn
    ? [
        primaryChannel ? `${escapeHtml(orderChannelShortLabel(primaryChannel))}${extraChannels ? ` +${extraChannels}` : ""}` : "",
        cuisineTags[0] ? escapeHtml(cuisineTags[0]) : ""
      ].filter(Boolean)
    : [
        primaryArea ? escapeHtml(primaryArea) : "",
        cuisineTags[0] ? escapeHtml(cuisineTags[0]) : ""
      ].filter(Boolean);
  const band = RESTAURANT_PRICE_BANDS.find(entry => entry.value === restaurant.price);
  const priceMarkup = priceLabel ? `<span class="pill price" title="${escapeHtml(priceLabel)}"><span class="pill-label">${escapeHtml(band?.name ?? priceLabel)}${band ? `<span class="visually-hidden"> · ${band.range} EGP</span>` : ""}</span></span>` : "";
  const highlightMarkup = highlightDish
    ? `<p class="card-must-order-line"><span class="card-must-order-tag">Must order</span><span aria-hidden="true">·</span><span class="card-must-order-name">${escapeHtml(highlightDish.name)}</span></p>`
    : "";
  const avg = averageRating(restaurant);
  const count = restaurantRatings(restaurant).length;
  const isVisited = restaurantVisitStatus(restaurant) === "been";
  const visitLabel = isVisited
    ? (isOrderIn ? "Ordered" : "Visited")
    : (isOrderIn ? "Not ordered" : "Not visited");
  const visitStatusHtml = `<span class="card-footer-visit visit-status ${isVisited ? "is-visited visit-status--been" : "visit-status--want"}">${isVisited ? `<span class="card-visit-check" aria-hidden="true">✓</span> ${visitLabel}` : visitLabel}</span>`;
  const hasVisibleMetaCopy = primaryMetaSegments.length > 0 || Boolean(priceMarkup);
  return `
          <button type="button" class="restaurant-card-open" aria-label="${escapeHtml(restaurantRowLabel(restaurant))}"${matches.length ? ` aria-description="Matching dish: ${escapeHtml(matches[0].name)}"` : ""}></button>
          ${restaurantTicketMedia(restaurant, { isPrimaryLcp, layout, media })}
          <div class="restaurant-main">
            <div class="restaurant-row-heading">
              <div class="restaurant-name-line">
                ${isWantToGo(restaurant) ? wantToGoMarkHtml() : ""}
                <h3>${highlightSearch(restaurant.name)}</h3>
                ${isFastFood ? '<span class="fast-food-badge">Fast food</span>' : ""}
                ${branchExtra ? `<span class="restaurant-branch-pill" aria-label="${locations.length} locations">+${branchExtra}</span>` : ""}
                ${restaurant.pendingSync ? '<span class="pending-sync-badge">Unsynced</span>' : ""}
              </div>
              <div class="restaurant-row-end">
                ${avg === null
                  ? `<div class="rating-badge rating-badge--none" aria-label="No rating yet"><span class="rating-badge-value">–</span><span class="rating-badge-sub">Not rated</span></div>`
                  : `<div class="rating-badge" aria-label="Average rating ${formatRating(avg)} out of 5 from ${count} ${count === 1 ? "person" : "people"}"><span class="rating-badge-star" aria-hidden="true">★</span><span class="rating-badge-value">${formatRating(avg)}</span><span class="rating-badge-scale" aria-hidden="true">/ 5</span><span class="rating-badge-sub" aria-hidden="true">(${count})</span></div>`}
              </div>
            </div>
            <div class="restaurant-card-meta-line${hasVisibleMetaCopy ? "" : " restaurant-card-meta-line--empty-copy"}">
              <span class="restaurant-card-meta-copy">${primaryMetaSegments.length ? `<span class="meta-row meta-row--inline">${primaryMetaSegments.map(segment => `<span>${segment}</span>`).join(' <span aria-hidden="true">·</span> ')}</span>` : ""}${primaryMetaSegments.length && priceMarkup ? ' <span aria-hidden="true">·</span> ' : ""}${priceMarkup}</span>
              ${visitStatusHtml}
            </div>
            ${quote ? `<div class="card-quote"><span class="card-quote-text"><q>${escapeHtml(quote.text)}</q></span><span class="card-quote-author">${escapeHtml(quote.author)}</span></div>` : ""}
            ${matches.length ? matchedDishHint(matches) : ""}
            ${highlightMarkup}
          </div>`;
}

function rowFingerprint(restaurant) {
  const { media, matches: matched } = browsePresentation(restaurant);
  const highlight = restaurantIsOrderIn(restaurant) ? highlightedOrderDish(restaurant) : null;
  const query = els.searchInput.value.trim().toLowerCase();
  return paintFingerprint([
    query && (matched.length || restaurant.name?.toLowerCase().includes(query)) ? query : "",
    matched.length, matched[0]?.name ?? "",
    state.canEdit || !canUseSupabase,
    isWantToGoVisible(),
    matched.length ? "" : JSON.stringify(restaurantQuoteText(restaurant)),
    restaurantRowFingerprint(restaurant, {
      visitStatus: restaurantVisitStatus(restaurant),
      wantToGo: isWantToGo(restaurant),
      rating: averageRating(restaurant),
      ratingCount: restaurantRatings(restaurant).length,
      mediaSrc: media ? [displayPhotoSrc(media, "thumb"), photoSrcSet(media)].join(" ") : "",
      highlightDish: highlight ? `${highlight.id}:${highlight.name}:${highlight.verdict}` : ""
    })
  ]);
}

function restaurantCardImageSizes(layout = "wide") {
  const desktopSizes = state.desktopLayout === "split"
    ? "168px"
    : layout === "lead"
      ? "(max-width: 1120px) 96vw, (max-width: 1510px) 65vw, 960px"
      : "(max-width: 1120px) 48vw, (max-width: 1510px) 33vw, 480px";
  const phoneSizes = layout === "tile" ? "50vw" : layout === "row" ? "96px" : "100vw";
  return `(max-width: 980px) ${phoneSizes}, ${desktopSizes}`;
}

function syncRestaurantRowMediaPriority(node, isPrimaryLcp, layout) {
  if (node.dataset.layout !== layout) node.dataset.layout = layout;
  const mediaImg = node.querySelector(".restaurant-ticket-media img");
  if (!mediaImg) return;
  if (mediaImg.hasAttribute("srcset")) {
    const sizes = restaurantCardImageSizes(layout);
    if (mediaImg.sizes !== sizes) mediaImg.sizes = sizes;
  }
  if (isPrimaryLcp) {
    if (mediaImg.hasAttribute("loading")) mediaImg.removeAttribute("loading");
    if (mediaImg.getAttribute("fetchpriority") !== "high") mediaImg.setAttribute("fetchpriority", "high");
  } else {
    if (mediaImg.getAttribute("loading") !== "lazy") mediaImg.setAttribute("loading", "lazy");
    if (mediaImg.hasAttribute("fetchpriority")) mediaImg.removeAttribute("fetchpriority");
  }
}

function updateRestaurantRow(node, restaurant, fingerprint, { isPrimaryLcp = false, layout = "wide" } = {}) {
  node.classList.toggle("active", restaurant.id === state.selectedId);
  if (node.dataset.fingerprint === fingerprint) {
    syncRestaurantRowMediaPriority(node, isPrimaryLcp, layout);
    return node;
  }
  const active = document.activeElement;
  const focusedControl = node.contains(active) ? active : null;
  node.dataset.fingerprint = fingerprint;
  const { matches, media } = browsePresentation(restaurant);
  if (media) delete node.dataset.cover;
  else node.dataset.cover = coverTone(restaurant.id);
  reconcileDetailMarkup(node, restaurantRowInnerHtml(restaurant, { isPrimaryLcp, layout, matches, media }));
  syncRestaurantRowMediaPriority(node, isPrimaryLcp, layout);
  if (focusedControl && !focusedControl.isConnected) {
    node.querySelector(".restaurant-card-open")?.focus({ preventScroll: true });
  }
  return node;
}

function updateListSelection() {
  els.restaurantList.querySelectorAll(".restaurant-row").forEach((row) => {
    row.classList.toggle("active", row.dataset.id === state.selectedId);
  });
}

// Subtle organic hairline kintsugi S-curves echoing the Savour ceramic mark.
function placeIllustration(seed = "") {
  const paths = [
    "M116 -4 C112 36 86 54 88 86 C90 116 128 134 134 184",
    "M124 -4 C118 32 94 56 96 90 C98 120 132 140 138 184",
    "M108 -4 C106 38 82 60 88 92 C94 122 126 138 130 184"
  ];
  const idx = coverTone(String(seed || "")) % paths.length;
  return `<svg viewBox="0 0 160 180" preserveAspectRatio="xMaxYMid slice" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"><path d="${paths[idx]}"/></svg>`;
}

function restaurantTicketMedia(restaurant, { isPrimaryLcp, layout, media }) {
  const canQuickPhoto = state.canEdit || !canUseSupabase;
  const bookmarked = isWantToGo(restaurant);
  const showBookmark = isWantToGoVisible();
  const bookmarkOverlay = showBookmark
    ? `<button type="button" class="card-media-bookmark${bookmarked ? " is-active" : ""}" data-action="card-toggle-want" data-restaurant-id="${restaurant.id}" aria-pressed="${bookmarked}" aria-label="${bookmarked ? `Remove ${escapeHtml(restaurant.name)} from Saved` : `Save ${escapeHtml(restaurant.name)}`}">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="${bookmarked ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>
      </button>`
    : "";
  if (media) {
    const src = displayPhotoSrc(media, "thumb");
    const useSrcSet = layout !== "tile" && layout !== "row" && Boolean(photoSrcSet(media));
    return `<div class="restaurant-ticket-media">
      <img src="${escapeHtml(src)}"${useSrcSet ? ` srcset="${escapeHtml(photoSrcSet(media))}" sizes="${restaurantCardImageSizes(layout)}"` : ""} alt="" width="640" height="360"${isPrimaryLcp ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" />
      ${bookmarkOverlay ? `<div class="card-media-top">${bookmarkOverlay}</div>` : ""}
    </div>`;
  }
  return `<div class="restaurant-ticket-media restaurant-ticket-media--empty">
    <div class="restaurant-ticket-placeholder" aria-hidden="true">
      <span class="place-illustration">${placeIllustration(restaurant.id)}</span>
    </div>
    ${bookmarkOverlay ? `<div class="card-media-top">${bookmarkOverlay}</div>` : ""}
    ${canQuickPhoto ? `<button type="button" class="card-quick-add-photo" data-action="quick-add-photo" data-restaurant-id="${restaurant.id}" aria-label="Add photo for ${escapeHtml(restaurant.name)}">${cameraFallbackIcon}<span class="card-quick-add-label">+ Add photo</span></button>` : ""}
  </div>`;
}

function restaurantPrimaryMedia(restaurant) {
  const restaurantPhotos = activeRecords(restaurant.photos ?? []);
  const restaurantPhoto = restaurantPhotos.find((photo) => photo.isCover) ?? restaurantPhotos[0];
  if (restaurantPhoto?.photo) {
    return {
      src: restaurantPhoto.photo,
      photo: restaurantPhoto.photo,
      thumb: restaurantPhoto.thumb || restaurantPhoto.photo,
      source: "restaurant"
    };
  }

  const dish = activeRecords(restaurant.dishes ?? []).find((entry) => galleryPhotos(entry).length);
  if (dish) {
    const photo = galleryPhotos(dish)[0];
    return {
      src: photo.photo,
      photo: photo.photo,
      thumb: photo.thumb || photo.photo,
      source: "dish"
    };
  }

  return null;
}

function restaurantInitials(restaurant) {
  return String(restaurant.name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "TN";
}

const mapPinIcon = '<svg class="btn-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';
const plusActionIcon = '<svg class="btn-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
const starActionIcon = '<svg class="btn-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
const dishPlaceholderIcon = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>';
const cameraFallbackIcon = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>';

function reviewUpdatedMs(entry) {
  const numeric = Number(entry?.updatedAt);
  if (Number.isFinite(numeric) && numeric > 0) return numeric;
  const parsed = Date.parse(entry?.updatedAt ?? "");
  return Number.isFinite(parsed) ? parsed : 0;
}

function applyReviewFilter(orderedRatings, filter) {
  if (filter === "written") {
    return orderedRatings.filter((entry) => Boolean(entry.notes?.trim()));
  }
  if (filter === "recent") {
    return [...orderedRatings].sort((a, b) => reviewUpdatedMs(b) - reviewUpdatedMs(a));
  }
  if (filter === "highest") {
    return [...orderedRatings].sort((a, b) => {
      const diff = (Number(b.rating) || 0) - (Number(a.rating) || 0);
      if (Math.abs(diff) > 0.001) return diff;
      const aHasNotes = a.notes?.trim() ? 1 : 0;
      const bHasNotes = b.notes?.trim() ? 1 : 0;
      if (bHasNotes !== aHasNotes) return bHasNotes - aHasNotes;
      return reviewUpdatedMs(b) - reviewUpdatedMs(a);
    });
  }
  return orderedRatings;
}

function renderAdaptiveReviewsMarkup({
  mode,
  entityId,
  entityName,
  rawRatings,
  canReview
}) {
  const { email: myEmail } = currentRaterIdentity();
  const ordered = orderReviewsForViewer(rawRatings, myEmail);
  const isDish = mode === "dish";
  const scopeKey = `${mode}:${entityId}`;
  const activeFilter = ordered.length >= 3 ? getReviewFilter(scopeKey) : "all";
  const filtered = applyReviewFilter(ordered, activeFilter);
  const canModerate = isSuperuser();
  const rowBaseClass = isDish ? "dish-rating-row" : "rating-row";
  const mineClass = isDish ? "dish-rating-row--mine" : "rating-row--mine";
  const listClass = isDish ? "dish-ratings-list dish-ratings-list--full" : "ratings-list";

  const writtenEntries = filtered.filter((entry) => Boolean(entry.notes?.trim()));
  const starOnlyEntries = activeFilter === "written"
    ? []
    : filtered.filter((entry) => !entry.notes?.trim());

  const renderWrittenRow = (entry) => {
    const isMine = entry.email.toLowerCase() === myEmail.toLowerCase();
    const displayName = ratingLabelFor(entry);
    const notesText = String(entry.notes ?? "").trim();
    const reviewKey = `${scopeKey}:${entry.email.toLowerCase()}`;
    const isLong = notesText.length > 180 || (notesText.match(/\n/g)?.length ?? 0) >= 3;
    const isExpanded = expandedReviewKeys.has(reviewKey);
    const removeBtn = canModerate && !isMine
      ? reviewActionsButton(mode, entityId, entry.email, { moderation: true, label: displayName })
      : "";
    const inlineDate = reviewTimestampMarkup(entry.updatedAt);

    return `
      <li class="${rowBaseClass} editorial-review-card${isMine ? ` ${mineClass}` : ""}" data-rating-email="${escapeHtml(entry.email)}" ${isMine && canReview ? `data-own-review data-review-type="${mode}" data-review-id="${escapeHtml(entityId)}" data-review-email="${escapeHtml(entry.email)}"` : ""}>
        <div class="${rowBaseClass}-head editorial-review-head">
          <div class="editorial-review-author">
            <span class="editorial-review-avatar${isMine ? " is-mine" : ""}" aria-hidden="true">${escapeHtml(likeInitials(displayName))}</span>
            <div class="editorial-review-identity">
              <span class="${rowBaseClass}-name">${escapeHtml(displayName)}${isMine ? ' <span class="rating-row-you">You</span>' : ""}</span>
              <span class="${rowBaseClass}-score editorial-review-stars">
                ${starsMarkup(entry.rating)}
                <strong>${formatRating(entry.rating)}</strong>
                ${inlineDate ? `<span class="review-date-dot" aria-hidden="true">·</span>${inlineDate}` : ""}
              </span>
            </div>
          </div>
          <span class="editorial-review-controls">
            ${removeBtn}
            ${isMine && canReview ? reviewActionsButton(mode, entityId, entry.email) : ""}
          </span>
        </div>
        <p class="${isDish ? "dish-rating-review " : ""}editorial-review-prose${isLong && !isExpanded ? " editorial-review-prose--clamped" : ""}">${escapeHtml(notesText)}</p>
        ${isLong ? `<button type="button" class="review-read-more" data-action="toggle-review-expand" data-review-key="${escapeHtml(reviewKey)}" aria-expanded="${isExpanded}">${isExpanded ? "Show less" : "Read more"}</button>` : ""}
      </li>`;
  };

  const renderStarOnlyRow = (entry) => {
    const isMine = entry.email.toLowerCase() === myEmail.toLowerCase();
    const displayName = ratingLabelFor(entry);
    const removeBtn = canModerate && !isMine
      ? reviewActionsButton(mode, entityId, entry.email, { moderation: true, label: displayName })
      : "";
    const dateEl = reviewTimestampMarkup(entry.updatedAt);

    return `
      <li class="${rowBaseClass} also-rated-row${isMine ? ` ${mineClass}` : ""}" data-rating-email="${escapeHtml(entry.email)}" ${isMine && canReview ? `data-own-review data-review-type="${mode}" data-review-id="${escapeHtml(entityId)}" data-review-email="${escapeHtml(entry.email)}"` : ""}>
        <div class="also-rated-person">
          <span class="also-rated-avatar${isMine ? " is-mine" : ""}" aria-hidden="true">${escapeHtml(likeInitials(displayName))}</span>
          <div class="also-rated-identity">
            <span class="${rowBaseClass}-name also-rated-name">${escapeHtml(displayName)}${isMine ? ' <span class="rating-row-you">You</span>' : ""}</span>
            ${dateEl}
          </div>
        </div>
        <div class="also-rated-meta">
          <span class="also-rated-score" aria-label="Rated ${formatRating(entry.rating)} out of 5"><span class="rating-pill-star" aria-hidden="true">★</span><strong>${formatRating(entry.rating)}</strong></span>
          ${removeBtn}
          ${isMine && canReview ? reviewActionsButton(mode, entityId, entry.email) : ""}
        </div>
      </li>`;
  };

  if (activeFilter === "written" && !writtenEntries.length) {
    return `<div class="reviews-filter-empty">
      <p>No written reviews yet.</p>
      <button type="button" class="review-filter-reset" data-action="set-review-filter" data-review-scope="${escapeHtml(scopeKey)}" data-review-filter="all">Show all ratings</button>
    </div>`;
  }

  const parts = [];
  if (writtenEntries.length) {
    if (isDish) {
      parts.push(`<h3 class="reviews-subsection-label">Written reviews · ${writtenEntries.length}</h3>`);
    }
    parts.push(`<ul class="${listClass}">${writtenEntries.map(renderWrittenRow).join("")}</ul>`);
  }

  if (starOnlyEntries.length) {
    const sectionHeading = writtenEntries.length
      ? `Also rated by · ${starOnlyEntries.length}`
      : `Ratings · ${starOnlyEntries.length}`;
    parts.push(`<div class="also-rated-section">
      <h3 class="reviews-subsection-label">${sectionHeading}</h3>
      <ul class="also-rated-list">${starOnlyEntries.map(renderStarOnlyRow).join("")}</ul>
    </div>`);
  }

  return parts.join("");
}

function renderRatingsBreakdown(restaurant) {
  const ratings = restaurantRatings(restaurant);
  const canReview = state.canEdit || !canUseSupabase;
  if (!ratings.length) {
    return `
    <div class="ratings-breakdown">
      <div class="detail-empty-card detail-empty-card--reviews">
        <div class="detail-empty-icon detail-empty-icon--amber" aria-hidden="true">${starActionIcon}</div>
        <h3>No reviews yet</h3>
        <p>${canReview ? `Be the first to rate ${escapeHtml(restaurant.name)} and share your experience.` : "Sign in as an editor to rate this place."}</p>
      </div>
    </div>`;
  }

  return `
    <div class="ratings-breakdown">
      ${renderAdaptiveReviewsMarkup({
        mode: "restaurant",
        entityId: restaurant.id,
        entityName: restaurant.name,
        rawRatings: ratings,
        canReview
      })}
    </div>`;
}

// Read-only star display. Uses a filled-star overlay clipped to a width %,
// so decimals (e.g. 3.5) render as a precise partial star with no missing glyphs.
function starsMarkup(rating) {
  const pct = Math.max(0, Math.min(Number(rating) || 0, 5)) * 20;
  return `<span class="stars" aria-hidden="true"><span class="stars-empty">★★★★★</span><span class="stars-fill" style="width:${pct}%"><span class="stars-glyph">★★★★★</span></span></span>`;
}

function restaurantLocationSummary(restaurant) {
  const locations = restaurantLocations(restaurant);
  const firstNamed = locations.find(entry => entry.location)?.location;
  if (locations.length < 2) return firstNamed ?? "";
  return firstNamed ? `${firstNamed} +${locations.length - 1}` : `${locations.length} locations`;
}

function orderChannelIcon(kind) {
  switch (kind) {
    case "phone":
      return '<svg class="detail-maps-pin" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>';
    case "whatsapp":
      return '<svg class="detail-maps-pin" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>';
    case "instagram":
      return '<svg class="detail-maps-pin" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>';
    default:
      return '<svg class="detail-maps-pin" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8h12l1 12H5L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>';
  }
}

function restaurantOrderChannelsChooser(channels, { compact = false } = {}) {
  const buttonClass = compact
    ? "secondary-action map-action detail-maps-btn detail-order-btn"
    : "detail-maps-btn detail-maps-btn--full map-action detail-order-btn";
  return `<details class="restaurant-location-chooser restaurant-order-chooser${compact ? "" : " restaurant-location-chooser--full"}">
    <summary class="${buttonClass}">
      ${orderChannelIcon("other")}
      <span>${compact ? "How to order" : `How to order · ${channels.length} options`}</span>
      <svg class="location-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </summary>
    <ul class="restaurant-location-list">
      ${channels.map((channel, index) => {
        const href = orderChannelHref(channel);
        const display = orderChannelDisplayName(channel);
        const actionText = orderChannelActionLabel(channel);
        const isTel = channel.kind === "phone";
        return `<li>
          <span>${escapeHtml(display)}</span>
          ${href ? `<a href="${escapeHtml(href)}"${isTel ? "" : ' target="_blank" rel="noreferrer"'} data-location-index="${index}" aria-label="${escapeHtml(actionText)}">${escapeHtml(isTel ? "Call" : "Open")}</a>` : ""}
        </li>`;
      }).join("")}
    </ul>
  </details>`;
}

function restaurantLocationChooser(locations, { compact = false } = {}) {
  const linksOnly = locations.every(entry => !entry.location);
  const buttonClass = compact
    ? "secondary-action map-action detail-maps-btn"
    : "detail-maps-btn detail-maps-btn--full map-action";
  return `<details class="restaurant-location-chooser${compact ? "" : " restaurant-location-chooser--full"}">
    <summary class="${buttonClass}">
      ${mapPinIcon}
      <span>${locations.length} ${linksOnly ? "Maps links" : "locations"}</span>
      <svg class="location-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </summary>
    <ul class="restaurant-location-list">
      ${locations.map(({ location, maps }, index) => {
        const label = location || `${linksOnly ? "Maps link" : "Location"} ${index + 1}`;
        const repeatedLabel = location && locations.filter(entry => entry.location === location).length > 1;
        return `<li>
          <span>${escapeHtml(repeatedLabel ? `${label} · ${index + 1}` : label)}</span>
          ${maps ? `<a href="${escapeHtml(maps)}" target="_blank" rel="noreferrer" data-location-index="${index}"
            aria-label="Open in Maps, ${escapeHtml(repeatedLabel ? `${label}, location ${index + 1}` : label)}">Open in Maps</a>` : ""}
        </li>`;
      }).join("")}
    </ul>
  </details>`;
}

const supportsCssScrollTimeline = typeof CSS !== "undefined" && Boolean(CSS.supports?.("animation-timeline", "scroll()"));
let detailTitleObserver = null;
function syncDetailHeroParallax() {
  if (supportsCssScrollTimeline || !els.detailPanel) return;
  const photo = els.detailPanel.querySelector(".detail-hero > img");
  if (!photo) return;
  if (prefersReducedMotion()) {
    photo.style.removeProperty("--d4-hero-scroll");
    return;
  }
  const progress = Math.max(0, Math.min(1, els.detailPanel.scrollTop / 320));
  const value = progress.toFixed(4);
  if (photo.style.getPropertyValue("--d4-hero-scroll") !== value) photo.style.setProperty("--d4-hero-scroll", value);
}

function syncDetailScrolledState({ fromScroll = false } = {}) {
  if (!els.detailPanel) return;
  if (!supportsCssScrollTimeline) syncDetailHeroParallax();
  if (els.detailPanel.scrollTop <= 10) {
    els.detailPanel.classList.remove("is-detail-scrolled");
    return;
  }
  // When IntersectionObserver tracks the heading, avoid forcing layout reads on every scroll frame.
  if (fromScroll && detailTitleObserver) return;
  const heading = els.detailPanel.querySelector(".detail-name-row");
  if (!heading) {
    els.detailPanel.classList.remove("is-detail-scrolled");
    return;
  }
  const panelRect = els.detailPanel.getBoundingClientRect();
  const headingRect = heading.getBoundingClientRect();
  const threshold = panelRect.top + 60;
  els.detailPanel.classList.toggle("is-detail-scrolled", headingRect.bottom <= threshold);
}

function observeDetailHeaderTitle() {
  detailTitleObserver?.disconnect();
  detailTitleObserver = null;
  if (!els.detailPanel) return;
  const heading = els.detailPanel.querySelector(".detail-name-row");
  if (!heading || typeof IntersectionObserver !== "function") {
    syncDetailScrolledState();
    return;
  }
  detailTitleObserver = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      if (!entry) return;
      const scrolled = !entry.isIntersecting && els.detailPanel.scrollTop > 16;
      els.detailPanel.classList.toggle("is-detail-scrolled", scrolled);
    },
    { root: els.detailPanel, rootMargin: "-56px 0px 0px 0px", threshold: 0 }
  );
  detailTitleObserver.observe(heading);
  syncDetailScrolledState();
}

function cancelDetailDesktopAnimation() {
  if (!detailDesktopAnimation) return;
  detailDesktopAnimation.forEach((anim) => anim.cancel());
  detailDesktopAnimation = null;
}

function renderDetail({ preserveScroll = false, narrowLayout = lastLayoutWidth <= 980 } = {}) {
  const restaurant = currentRestaurant();
  const previousRestaurantId = els.detailPanel.dataset.restaurantId ?? "";
  if (previousRestaurantId && previousRestaurantId !== restaurant?.id) {
    detailSectionAnimation?.cancel();
    cancelDetailDesktopAnimation();
  }


  if (state.loading || (!restaurant && waitingForLinkedPlace())) {
    cancelDetailDesktopAnimation();
    detailTitleObserver?.disconnect();
    els.detailPanel.classList.remove("is-detail-scrolled");
    els.detailPanel.innerHTML = `
      <div class="detail-skeleton" aria-hidden="true">
        <div class="detail-skeleton-card">
          <div class="skeleton detail-skeleton-hero"></div>
          <div class="detail-skeleton-body">
            <div class="detail-skeleton-header">
              <div class="skeleton detail-skeleton-title"></div>
              <div class="skeleton detail-skeleton-actions"></div>
            </div>
            <div class="skeleton detail-skeleton-meta"></div>
            <div class="detail-skeleton-cta-row">
              <div class="skeleton detail-skeleton-cta"></div>
              <div class="skeleton detail-skeleton-cta-secondary"></div>
            </div>
          </div>
        </div>
        <div class="detail-skeleton-tabs">
          <div class="skeleton detail-skeleton-tab"></div>
          <div class="skeleton detail-skeleton-tab"></div>
          <div class="skeleton detail-skeleton-tab"></div>
        </div>
        <div class="detail-skeleton-dishes">
          <div class="skeleton detail-skeleton-dish"></div>
          <div class="skeleton detail-skeleton-dish"></div>
        </div>
      </div>
    `;
    return;
  }

  if (!restaurant) {
    detailTitleObserver?.disconnect();
    els.detailPanel.classList.remove("is-detail-scrolled");
    delete els.detailPanel.dataset.restaurantId;
    els.detailPanel.innerHTML = `<div class="empty-state">Select a place from the list, or add one if you can edit.</div>`;
    return;
  }

  if (els.detailPanel.dataset.restaurantId === restaurant.id) rememberDetailSectionPosition();
  if (els.detailPanel.dataset.restaurantId === restaurant.id || !narrowLayout) captureDetailViewState();
  const activeDetailControl = els.detailPanel.contains(document.activeElement) ? document.activeElement : null;
  const previousLocationChooser = els.detailPanel.dataset.restaurantId === restaurant.id
    ? els.detailPanel.querySelector(".restaurant-location-chooser")
    : null;
  const locationsWereOpen = previousLocationChooser?.open ?? false;
  const locationControlWasFocused = previousLocationChooser?.contains(activeDetailControl);
  const focusIdentity = activeDetailControl && {
    id: activeDetailControl.id,
    action: activeDetailControl.dataset.action,
    dishId: activeDetailControl.dataset.dishId,
    photoId: activeDetailControl.dataset.photoId,
    libraryKey: activeDetailControl.dataset.libraryKey,
    reviewId: activeDetailControl.dataset.reviewId,
    reviewEmail: activeDetailControl.dataset.reviewEmail
  };

  const canManagePlace = canManageRestaurant(restaurant);
  const canContribute = state.canEdit || !canUseSupabase;
  const isOrderIn = restaurantIsOrderIn(restaurant);
  const isFastFood = isOrderIn && restaurantIsFastFood(restaurant);
  const isVisited = restaurantVisitStatus(restaurant) === "been";
  const locations = restaurantLocations(restaurant);
  const orderChannels = isOrderIn ? restaurantOrderChannels(restaurant) : [];
  const primaryAreaText = String(locations[0]?.location || restaurant.location || "").trim();
  const hasPrimaryCta = canContribute && !isVisited;

  let mapsControl = "";
  if (isOrderIn) {
    if (orderChannels.length > 1) {
      mapsControl = restaurantOrderChannelsChooser(orderChannels, { compact: hasPrimaryCta });
    } else if (orderChannels.length === 1) {
      const channel = orderChannels[0];
      const href = orderChannelHref(channel);
      const actionLabel = orderChannelActionLabel(channel);
      const isTel = channel.kind === "phone";
      const icon = orderChannelIcon(channel.kind);
      if (href) {
        mapsControl = hasPrimaryCta
          ? `<a class="secondary-action map-action detail-maps-btn detail-order-btn" href="${escapeHtml(href)}"${isTel ? "" : ' target="_blank" rel="noreferrer"'} aria-label="${escapeHtml(actionLabel)}">${icon}<span>${escapeHtml(isTel ? "Call" : orderChannelShortLabel(channel))}</span></a>`
          : `<a class="detail-maps-btn detail-maps-btn--full map-action detail-order-btn" href="${escapeHtml(href)}"${isTel ? "" : ' target="_blank" rel="noreferrer"'} aria-label="${escapeHtml(actionLabel)}">${icon}<span class="detail-maps-btn-label">${escapeHtml(actionLabel)}</span></a>`;
      }
    } else if (canManagePlace && !hasPrimaryCta) {
      mapsControl = `<button class="detail-maps-btn detail-maps-btn--full detail-maps-btn--empty detail-order-btn" type="button" data-action="add-ordering-method" aria-label="Add ordering method">
        ${orderChannelIcon("other")}
        <span class="detail-maps-btn-label">Add ordering method</span>
      </button>`;
    }
  } else {
    mapsControl = locations.length > 1
      ? restaurantLocationChooser(locations, { compact: hasPrimaryCta })
      : locations[0]?.maps
        ? hasPrimaryCta
          ? `<a class="secondary-action map-action detail-maps-btn" href="${escapeHtml(locations[0].maps)}" target="_blank" rel="noreferrer" aria-label="Open in Maps">${mapPinIcon}<span>Maps</span></a>`
          : `<a class="detail-maps-btn detail-maps-btn--full map-action" href="${escapeHtml(locations[0].maps)}" target="_blank" rel="noreferrer" aria-label="Open in Maps">
              ${mapPinIcon}
              <span class="detail-maps-btn-label">Open in Maps</span>
              ${primaryAreaText ? `<span class="detail-maps-btn-area">· ${escapeHtml(primaryAreaText)}</span>` : ""}
            </a>`
        : canManagePlace && !hasPrimaryCta
          ? `<button class="detail-maps-btn detail-maps-btn--full detail-maps-btn--empty" type="button" data-action="edit-restaurant" aria-label="Add Google Maps link">
              ${mapPinIcon}
              <span class="detail-maps-btn-label">Add Maps link</span>
            </button>`
          : "";
  }

  const primaryActionControl = hasPrimaryCta
    ? `<button class="primary-action detail-primary-cta" type="button" data-action="write-restaurant-rating">${starActionIcon}<span>${isOrderIn ? "Log order &amp; rate" : "Log visit &amp; rate"}</span></button>`
    : "";

  const pendingSyncNotice = restaurant.pendingSync
    ? `<div class="pending-sync-notice" role="status">
        <strong>Saved only on this device</strong>
        <span>Open Edit and Save to send it to the shared log. Savour will check for similar places first.</span>
      </div>`
    : "";

  const activeDishes = activeRecords(restaurant.dishes ?? []);
  const ratings = restaurantRatings(restaurant);
  const avg = averageRating(restaurant);
  const photoEntries = restaurantPhotoLibrary(restaurant);
  const primaryMedia = restaurantPrimaryMedia(restaurant);
  let showSwipeHint = false;
  if (narrowLayout) {
    try {
      showSwipeHint = localStorage.getItem(DETAIL_SWIPE_HINT_KEY) !== "1";
      if (showSwipeHint) localStorage.setItem(DETAIL_SWIPE_HINT_KEY, "1");
    } catch {
      showSwipeHint = true;
    }
  }

  const detailHeroMedia = primaryMedia
    ? `<img src="${escapeHtml(displayPhotoSrc(primaryMedia, "thumb"))}"${photoSrcSet(primaryMedia) ? ` srcset="${escapeHtml(photoSrcSet(primaryMedia))}" sizes="(max-width: 980px) 100vw, 760px"` : ""} alt="${escapeHtml(restaurant.name)} main restaurant photo" width="960" height="720" fetchpriority="high" decoding="async" />`
    : `<div class="detail-hero-placeholder">
        <div class="detail-hero-fallback-badge" aria-hidden="true">${placeIllustration(restaurant.id)}</div>
        <p class="detail-hero-fallback-label">${canContribute ? "No cover photo yet" : escapeHtml(restaurant.name)}</p>
        ${canContribute ? `<button class="detail-hero-add-photo" type="button" data-action="add-cover-photo">+ Add cover photo</button>` : ""}
      </div>`;

  const photoPillText = photoEntries.length === 1 ? "1 photo" : `${photoEntries.length} photos`;
  const stackThumbs = photoEntries.length >= 2
    ? photoEntries.slice(0, 2).map((entry) => displayPhotoSrc(entry?.photo ?? entry, "thumb")).filter(Boolean)
    : [];
  const heroPhotosIcon = stackThumbs.length >= 2
    ? `<span class="hero-photo-stack" aria-hidden="true">${stackThumbs.map((src) => `<img src="${escapeHtml(src)}" alt="" width="24" height="24" decoding="async" />`).join("")}</span>`
    : libraryGridIcon;
  const heroPhotosPill = photoEntries.length > 0
    ? `<button class="hero-photos-button${stackThumbs.length >= 2 ? " has-photo-stack" : ""}" type="button" data-action="open-photo-library" aria-label="See all ${photoEntries.length} photos">${heroPhotosIcon}<span>${photoPillText}</span></button>`
    : "";

  const cuisineTags = String(restaurant.cuisine ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const primaryCuisine = cuisineTags[0] ?? "";
  const extraCuisines = cuisineTags.slice(1);

  // Unified scannable metadata (location or ordering channel · primary cuisine · price)
  const metaParts = [];
  if (isOrderIn) {
    if (orderChannels.length) {
      const channelSummary = orderChannels.length === 1
        ? orderChannelDisplayName(orderChannels[0])
        : `${orderChannelShortLabel(orderChannels[0])} +${orderChannels.length - 1}`;
      metaParts.push(channelSummary);
    }
  } else {
    const locationLabel = locations.length > 1 ? restaurantLocationSummary(restaurant) : String(restaurant.location ?? "").trim();
    if (locationLabel) metaParts.push(locationLabel);
  }
  if (primaryCuisine) metaParts.push(primaryCuisine);
  const priceLabel = restaurantPriceLabel(restaurant.price);
  const metaMarkup = [
    ...metaParts.map(part => escapeHtml(part)),
    priceLabel ? `<span class="detail-price">${escapeHtml(priceLabel)}</span>` : ""
  ].filter(Boolean).join(" · ");

  // Disambiguated visited-by / ordered-by facepile (distinct from playlists & extra cuisine tags)
  const activityPeople = isOrderIn
    ? restaurantOrderedBy(restaurant)
    : (restaurant.visited ?? []).map((p) => String(p ?? "").trim()).filter(Boolean);
  const activityVerb = isOrderIn ? "Ordered by" : "Visited by";
  const peopleLabel = activityPeople.length === 1
    ? activityPeople[0]
    : activityPeople.length === 2
      ? `${activityPeople[0]} & ${activityPeople[1]}`
      : activityPeople.length === 3
        ? `${activityPeople[0]}, ${activityPeople[1]} & ${activityPeople[2]}`
        : activityPeople.length > 3
          ? `${activityPeople[0]}, ${activityPeople[1]} & ${activityPeople.length - 2} others`
          : "";
  const peopleFacepileMarkup = activityPeople.length
    ? `<div class="detail-people-facepile" aria-label="${activityVerb} ${escapeHtml(activityPeople.join(", "))}">
        <span class="detail-people-avatars" aria-hidden="true">${activityPeople.slice(0, 3).map((person, idx) => `<span class="detail-people-avatar detail-people-avatar--${idx % 3}">${escapeHtml(likeInitials(person))}</span>`).join("")}</span>
        <span class="detail-people-text">${activityVerb} ${escapeHtml(peopleLabel)}</span>
      </div>`
    : "";

  const quickAdds = [
    !isOrderIn && locations.length <= 1 && !restaurant.location && canManagePlace
      ? '<button class="inline-detail-action" type="button" data-action="quick-add-location" aria-haspopup="dialog" aria-controls="quickMetadataModal">+ Add location</button>'
      : "",
    isOrderIn && !orderChannels.length && canManagePlace && hasPrimaryCta
      ? '<button class="inline-detail-action" type="button" data-action="add-ordering-method">+ Add ordering method</button>'
      : "",
    !restaurant.cuisine && canManagePlace
      ? '<button class="inline-detail-action" type="button" data-action="quick-add-cuisine" aria-haspopup="dialog" aria-controls="quickMetadataModal">+ Add cuisine</button>'
      : ""
  ].filter(Boolean);

  const placeNotes = String(restaurant.notes ?? "").trim();
  const goodToKnowLong = placeNotes.length > 110 || (placeNotes.match(/\n/g)?.length ?? 0) >= 2;
  const goodToKnowExpanded = expandedGoodToKnow.has(restaurant.id);
  const goodToKnowMarkup = placeNotes
    ? `<div class="detail-good-to-know${goodToKnowLong && !goodToKnowExpanded ? " is-clamped" : ""}">
        <span class="detail-good-to-know-icon" aria-hidden="true"><svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7.5"/><path d="M10 9v4.5"/><circle cx="10" cy="6.25" r="0.75" fill="currentColor" stroke="none"/></svg></span>
        <div class="detail-good-to-know-body">
          <div class="detail-good-to-know-copy">
            <strong class="detail-good-to-know-label">Good to know</strong>
            <span class="detail-good-to-know-sep" aria-hidden="true">·</span>
            <span class="restaurant-description">${escapeHtml(placeNotes)}</span>
          </div>
          ${goodToKnowLong ? `<button type="button" class="detail-good-to-know-more" data-action="toggle-good-to-know" data-restaurant-id="${restaurant.id}" aria-expanded="${goodToKnowExpanded}">${goodToKnowExpanded ? "Show less" : "Read more"}</button>` : ""}
        </div>
        ${canManagePlace ? `<button type="button" class="detail-good-to-know-edit" data-action="edit-restaurant" aria-label="Edit good to know note">Edit</button>` : ""}
      </div>`
    : "";

  const beenLabel = isOrderIn ? "Ordered" : "Visited";
  const wantLabel = isOrderIn ? "Not ordered" : "Not visited";
  const markActionLabel = isOrderIn ? "Mark as ordered" : "Mark as visited";
  const canMarkBeen = isOrderIn ? canContribute : canManagePlace;
  const visitPillMarkup = isVisited
    ? `<span class="visit-pill visit-pill--visited visit-status visit-status--been"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg><span>${beenLabel}</span></span>`
    : canMarkBeen
      ? `<button class="visit-pill visit-pill--want visit-status visit-status--want" type="button" data-action="mark-been" data-restaurant-id="${restaurant.id}" aria-label="${markActionLabel}"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 13.5"/></svg><span>${wantLabel}</span></button>`
      : `<span class="visit-pill visit-pill--want visit-status visit-status--want"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 13.5"/></svg><span>${wantLabel}</span></span>`;

  const ratingSummaryPill = avg !== null
    ? `<button class="restaurant-score-link rating-summary-pill" type="button" data-action="open-restaurant-reviews" aria-controls="detail-reviews-panel" aria-label="Read restaurant ratings and reviews: ${formatRating(avg)} out of 5 from ${ratings.length} ${ratings.length === 1 ? "rating" : "ratings"}">
        <span class="rating-pill-star" aria-hidden="true">★</span>
        <strong>${formatRating(avg)}</strong>
        <span class="rating-pill-count">(${ratings.length})</span>
      </button>`
    : "";

  // Without dishes the Reviews tab opens first, so the quote would only repeat it.
  const quote = activeDishes.length ? restaurantQuoteText(restaurant) : null;
  const quoteMarkup = quote
    ? `<button class="detail-quote" type="button" data-action="open-restaurant-reviews" aria-controls="detail-reviews-panel"><q>${escapeHtml(quote.text)}</q><span class="detail-quote-author">${escapeHtml(quote.author)}</span></button>`
    : "";

  const sectionView = detailSectionState();
  const hasMustOrderDishes = activeDishes.some((dish) => normalizeDishVerdict(dish.verdict) === "must_order");
  const topRatedDishesCount = activeDishes.filter((dish) => (averageDishRating(dish) ?? 0) >= 4).length;
  const hasTopRatedDishes = activeDishes.length >= 2 && topRatedDishesCount > 0 && (hasMustOrderDishes || topRatedDishesCount < activeDishes.length);
  const showDishToolbar = hasMustOrderDishes || hasTopRatedDishes;
  const requestedDishFilter = sectionView?.dishFilter ?? "all";
  const currentDishFilter =
    requestedDishFilter === "must_order" && hasMustOrderDishes ? "must_order"
      : requestedDishFilter === "top" && hasTopRatedDishes ? "top"
        : "all";
  if (sectionView && sectionView.dishFilter !== currentDishFilter) sectionView.dishFilter = currentDishFilter;
  const visibleDishes = filterDetailDishes(activeDishes, currentDishFilter);

  const playlists = restaurant.playlists ?? [];
  const playlistTags = playlists.map(name => `<span class="detail-chip detail-chip--playlist">${PILL_ICONS.playlist}<span>${escapeHtml(name)}</span></span>`).join("");
  const playlistMarkup = playlists.length > 1
    ? `<details class="detail-playlists"><summary>${PILL_ICONS.playlist}${playlists.length} playlists</summary><div>${playlistTags}</div></details>`
    : playlistTags;
  const hasSecondaryTags = isFastFood || extraCuisines.length || (restaurant.playlists ?? []).length || quickAdds.length;

  const detailMarkup = `
      <div class="detail-mobile-nav">
        <button class="detail-back-action detail-hero-circle" type="button" data-action="back-to-list" aria-label="Back to places">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        </button>
        <span class="detail-nav-name">${escapeHtml(restaurant.name)}</span>
        <div class="detail-header-actions">
          ${isWantToGoVisible() ? `<button class="detail-bookmark-action detail-hero-circle" type="button" data-action="toggle-want" data-restaurant-id="${restaurant.id}" aria-label="${isWantToGo(restaurant) ? 'Remove from Saved' : 'Add to Saved'}" title="${isWantToGo(restaurant) ? 'Remove from Saved' : 'Add to Saved'}" aria-pressed="${isWantToGo(restaurant)}"><svg viewBox="0 0 24 24" width="19" height="19" fill="${isWantToGo(restaurant) ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg></button>` : ''}
          <button class="detail-more-action detail-hero-circle" type="button" data-action="open-place-actions" aria-label="More" title="More restaurant actions" aria-haspopup="dialog" aria-controls="placeActionSheet"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.75"/><circle cx="12" cy="12" r="1.75"/><circle cx="19" cy="12" r="1.75"/></svg></button>
          <button class="detail-desktop-close detail-hero-circle" type="button" data-action="close-desktop-detail" aria-label="Close place details" title="Close"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
        </div>
        ${showSwipeHint ? '<span class="detail-swipe-hint" aria-hidden="true">Swipe right to go back</span>' : ""}
      </div>
    <div class="detail-title">
      <div class="detail-hero${primaryMedia ? "" : " detail-hero--placeholder"}"${primaryMedia ? "" : ` data-cover="${coverTone(restaurant.id)}"`}>${detailHeroMedia}
        ${heroPhotosPill}
        <div class="detail-hero-copy">
          <div class="detail-name-row">
            <h2>${escapeHtml(restaurant.name)}</h2>
            ${ratingSummaryPill}
          </div>
          ${metaMarkup ? `<p class="detail-meta-line">${metaMarkup}</p>` : ""}
        </div>
      </div>
      <div class="detail-sheet">
        ${quoteMarkup}
        <div class="detail-meta-row${hasPrimaryCta ? "" : " detail-meta-row--with-actions"}">
          ${isVisited && peopleFacepileMarkup ? peopleFacepileMarkup : visitPillMarkup}
          ${hasPrimaryCta ? "" : mapsControl}
        </div>
        ${(!isVisited && peopleFacepileMarkup) || hasSecondaryTags ? `<div class="detail-context-row">
          ${isVisited ? "" : peopleFacepileMarkup}
          ${hasSecondaryTags ? `<div class="detail-chips-row">
            ${isFastFood ? '<span class="detail-chip detail-chip--fast-food">Fast food</span>' : ""}
            ${extraCuisines.map((tag) => `<span class="detail-chip detail-chip--cuisine">${escapeHtml(tag)}</span>`).join("")}
            ${playlistMarkup}
            ${quickAdds.join("")}
          </div>` : ""}
        </div>` : ""}
        ${goodToKnowMarkup}
        ${hasPrimaryCta ? `<div class="detail-actions">
          ${primaryActionControl}
          ${mapsControl}
        </div>` : ""}
      </div>
    </div>

    <div class="detail-tab-anchor" aria-hidden="true"></div>
    <nav class="detail-section-nav" role="tablist" aria-label="Place sections">
      ${[
        ['dishes', 'Dishes', activeDishes.length],
        ['reviews', 'Reviews', ratings.length],
        ['photos', 'Photos', photoEntries.length]
      ].map(([section, label, count]) => `<button type="button" role="tab" id="detail-tab-${section}" data-action="select-detail-section" data-section="${section}" aria-controls="detail-${section}-panel" aria-selected="${section === 'dishes'}" tabindex="${section === 'dishes' ? '0' : '-1'}"><span class="detail-tab-label">${label}</span> <span class="detail-tab-count">${count}</span></button>`).join('')}
      <span class="detail-tab-indicator" aria-hidden="true"></span>
    </nav>
    <div class="detail-tab-stage">
    <section class="detail-dishes-view" id="detail-dishes-panel" role="tabpanel" aria-labelledby="detail-tab-dishes" tabindex="0">
    ${pendingSyncNotice}
    ${showDishToolbar ? `<div class="dishes-toolbar">
      <div class="dishes-filter-pills" role="group" aria-label="Filter dishes">
        <button type="button" class="dishes-filter-pill${currentDishFilter === 'all' ? ' is-active' : ''}" data-action="set-dish-filter" data-dish-filter="all" aria-pressed="${currentDishFilter === 'all'}">All</button>
        ${hasMustOrderDishes ? `<button type="button" class="dishes-filter-pill${currentDishFilter === 'must_order' ? ' is-active' : ''}" data-action="set-dish-filter" data-dish-filter="must_order" aria-pressed="${currentDishFilter === 'must_order'}"><svg class="dishes-filter-icon" viewBox="0 0 20 20" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M10 2.2 12.1 7.9 17.8 10 12.1 12.1 10 17.8 7.9 12.1 2.2 10 7.9 7.9Z"/></svg><span>Must order</span></button>` : ""}
        ${hasTopRatedDishes ? `<button type="button" class="dishes-filter-pill${currentDishFilter === 'top' ? ' is-active' : ''}" data-action="set-dish-filter" data-dish-filter="top" aria-pressed="${currentDishFilter === 'top'}"><span class="dishes-filter-star" aria-hidden="true">★</span><span>Top rated</span></button>` : ""}
      </div>
    </div>` : ""}

    <div class="dish-grid">
      ${
        visibleDishes.length
          ? renderDishes(visibleDishes)
          : canContribute
            ? `<div class="detail-empty-card">
                <div class="detail-empty-icon" aria-hidden="true">${dishPlaceholderIcon}</div>
                <h3>No dishes logged yet</h3>
                <p>${!isVisited && !narrowLayout
                  ? (isOrderIn ? "Save dishes you want to order here. Add ratings and photos when you try them." : "Save dishes you want to try here. Add ratings and photos after your visit.")
                  : "Start with the name — add ratings and photos whenever you're ready."}</p>
                <button class="primary-action compact dish-empty-cta" type="button" data-action="add-dish"><span aria-hidden="true">+</span> Add first dish</button>
              </div>`
            : `<div class="detail-empty-card">
                <div class="detail-empty-icon" aria-hidden="true">${dishPlaceholderIcon}</div>
                <h3>No dishes logged yet</h3>
                <p>Dishes added by editors will appear here.</p>
              </div>`
      }
    </div>

    ${canUseSupabase && !state.session ? `<div class="detail-guest-access"><button class="google-action" type="button" data-action="sign-in-google">${document.querySelector('#guestGoogleSignInButton').innerHTML}</button><p class="muted">Sign in to request editing access.</p></div>` : ''}
    </section>
    <section class="detail-reviews-view" id="detail-reviews-panel" role="tabpanel" aria-labelledby="detail-tab-reviews" tabindex="0" hidden></section>
    <section class="detail-photos-view" id="detail-photos-panel" role="tabpanel" aria-labelledby="detail-tab-photos" tabindex="0" hidden></section>
    </div>
  `;
  reconcileDetailMarkup(els.detailPanel, detailMarkup);
  const locationChooser = els.detailPanel.querySelector(".restaurant-location-chooser");
  if (locationChooser && locationChooser.open !== locationsWereOpen) locationChooser.open = locationsWereOpen;
  els.detailPanel.dataset.restaurantId = restaurant.id;
  if (restaurantReviewsId !== restaurant.id) { els.restaurantReviewsBody.replaceChildren(); els.restaurantReviewsBody._reviewMarkup = null; restaurantReviewsId = restaurant.id; }
  if (photoLibrary.restaurantId !== restaurant.id) { photoLibrary.body.replaceChildren(); photoLibrary.markup = ''; photoLibrary.restaurantId = restaurant.id; }
  const reviewPanel = els.detailPanel.querySelector('#detail-reviews-panel');
  const photosPanel = els.detailPanel.querySelector('#detail-photos-panel');
  if (els.restaurantReviewsSheet.parentElement !== reviewPanel) reviewPanel.append(els.restaurantReviewsSheet);
  if (photoLibrary.dialog.parentElement !== photosPanel) photosPanel.append(photoLibrary.dialog);
  els.restaurantReviewsSheet.hidden = false;
  photoLibrary.dialog.hidden = false;
  mountDishCarousels(els.detailPanel);
  const freshMobileOpen = narrowLayout && previousRestaurantId !== restaurant.id && !preserveScroll;
  applyDetailSection({ immediateIndicator: freshMobileOpen, deferSizing: freshMobileOpen });
  syncSegmentedSlot("dishesFilter", els.detailPanel.querySelector(".dishes-filter-pills"), {
    itemSelector: ".dishes-filter-pill",
    variant: "strong"
  }, { immediate: previousRestaurantId !== restaurant.id });
  if (photoLibraryActive()) { photoLibrary.restaurantId = restaurant.id; photoLibrary.filter = detailSectionState().filter; renderPhotoLibrary({ immediatePill: previousRestaurantId !== restaurant.id }); }
  if (restaurantReviewsActive()) { restaurantReviewsId = restaurant.id; renderRestaurantReviewsSheet(); }
  if (els.dishReviewsSheet?.open && dishReviewsDishId) {
    const activeDish = dishById(dishReviewsDishId);
    if (activeDish) {
      if (skipDishSheetRebuildForId === activeDish.id) {
        syncDishSheetVerdictButtons(activeDish.id, activeDish.verdict);
      } else {
        renderDishDetailSheet(activeDish);
      }
    }
    else closeDishReviewsSheet({ restoreFocus: false });
  }
  restoreDetailViewState(restaurant.id, { useAnchor: !preserveScroll });
  observeDetailHeaderTitle();
  if (focusIdentity && !activeDetailControl.isConnected) {
    let locationReplacement = null;
    if (locationControlWasFocused && locationChooser) {
      const matchingLinks = [...locationChooser.querySelectorAll("a")]
        .filter(link => link.getAttribute("href") === activeDetailControl.getAttribute("href"));
      locationReplacement = matchingLinks.find(link => link.getAttribute("aria-label") === activeDetailControl.getAttribute("aria-label"))
        ?? matchingLinks.find(link => link.dataset.locationIndex === activeDetailControl.dataset.locationIndex)
        ?? matchingLinks[0]
        ?? locationChooser.querySelector("summary");
    }
    const replacement = locationReplacement ?? (focusIdentity.id
      ? els.detailPanel.querySelector(`#${CSS.escape(focusIdentity.id)}`)
      : [...els.detailPanel.querySelectorAll('[data-action]')].find((node) =>
          node.dataset.action === focusIdentity.action &&
          node.dataset.dishId === focusIdentity.dishId &&
          node.dataset.photoId === focusIdentity.photoId &&
          node.dataset.libraryKey === focusIdentity.libraryKey &&
          node.dataset.reviewId === focusIdentity.reviewId &&
          node.dataset.reviewEmail === focusIdentity.reviewEmail
        ));
    (replacement ?? els.detailPanel.querySelector(`#detail-${currentDetailSection()}-panel`))?.focus({ preventScroll: true });
  }
  const swipeHint = els.detailPanel.querySelector(".detail-swipe-hint");
  if (swipeHint) {
    setTimeout(() => swipeHint.classList.add("is-leaving"), 2400);
    setTimeout(() => swipeHint.remove(), 2600);
  }
  if (
    previousRestaurantId
    && previousRestaurantId !== restaurant.id
    && window.innerWidth > 980
    && !prefersReducedMotion()
    && document.documentElement.dataset.overlayInput !== "keyboard"
  ) {
    cancelDetailDesktopAnimation();
    const targets = [
      els.detailPanel.querySelector(".detail-title"),
      els.detailPanel.querySelector('[role="tabpanel"]:not([hidden])')
    ].filter((node) => node && typeof node.animate === "function");
    if (targets.length) {
      detailDesktopAnimation = targets.map((node) =>
        node.animate(
          [{ opacity: 0.72, transform: "translateY(4px)" }, { opacity: 1, transform: "translateY(0)" }],
          { duration: 160, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }
        )
      );
      const activeBatch = detailDesktopAnimation;
      Promise.all(activeBatch.map((anim) => anim.finished.catch(() => {}))).then(() => {
        if (detailDesktopAnimation === activeBatch) detailDesktopAnimation = null;
      });
    }
  }
}

const libraryGridIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>';
const libraryDishIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 17h18M5 17a7 7 0 0 1 14 0M12 8V6M10 6h4"/></svg>';

const photoLibrary = {
  dialog: document.querySelector('#photoLibrary'),
  body: document.querySelector('#photoLibraryBody'),
  restaurantId: '',
  filter: 'all',
  opener: null,
  markup: '',
  skipRestore: false
};

function restaurantPhotoLibrary(restaurant) {
  return buildPhotoLibrary({
    placePhotos: activeRecords(restaurant?.photos ?? []),
    dishes: activeRecords(restaurant?.dishes ?? []),
    dishPhotos: galleryPhotos
  });
}

function renderLibraryTile(entry, { showDish = true, more = 0 } = {}) {
  const photo = entry.photo;
  const subject = entry.kind === 'dish' ? `${entry.dishName} photo` : entry.isMain ? 'Main place photo' : 'Place photo';
  const label = more ? `See all photos, ${more} more` : `${subject}. ${photoAttribution(photo)}`;
  const srcset = photoSrcSet(photo);
  return `<button type="button" class="library-tile${entry.isMain ? ' is-main' : ''}" data-action="${more ? 'open-photo-library' : 'library-photo'}" data-library-key="${escapeHtml(entry.key)}" aria-label="${escapeHtml(label)}">
    <img src="${escapeHtml(displayPhotoSrc(photo, 'thumb'))}"${srcset ? ` srcset="${escapeHtml(srcset)}" sizes="(max-width: 680px) 34vw, 240px"` : ''} alt="" loading="lazy" decoding="async" width="480" height="480" />
    ${entry.isMain && !more ? '<span class="library-tile-badge">Main photo</span>' : ''}
    ${showDish && entry.kind === 'dish' && !more ? `<span class="library-tile-dish">${libraryDishIcon}<span>${escapeHtml(entry.dishName)}</span></span>` : ''}
    ${more ? `<span class="library-tile-more" aria-hidden="true">+${more}</span>` : ''}
  </button>`;
}


const dishLikeErrors = new Map();
const heartIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg>';
function dishLikeUserId() { return state.session?.user?.id ?? (!canUseSupabase ? 'local:you' : ''); }
const dishReviewIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/><path d="M8 10h8M8 14h5"/></svg>';
const dishCameraIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/></svg>';
function unifiedDishLikes(dish) {
  const myId = dishLikeUserId();
  const active = activeDishLikes(dish).sort((a, b) => Number(b.userId === myId) - Number(a.userId === myId));
  const seenNames = new Set();
  const list = [];
  for (const like of active) {
    const isMine = Boolean(myId && like.userId === myId);
    const rawName = String(like.name ?? "").trim() || (isMine ? "You" : "Friend");
    const norm = rawName.toLowerCase();
    seenNames.add(norm);
    list.push({
      name: rawName,
      label: isMine ? "You" : rawName,
      initials: likeInitials(rawName),
      isMine,
      isLegacy: false
    });
  }
  for (const legacyRaw of dish.likedBy ?? []) {
    const rawName = String(legacyRaw ?? "").trim();
    if (!rawName) continue;
    const norm = rawName.toLowerCase();
    if (seenNames.has(norm)) continue;
    seenNames.add(norm);
    list.push({
      name: rawName,
      label: rawName,
      initials: likeInitials(rawName),
      isMine: false,
      isLegacy: true
    });
  }
  return list;
}

function renderDishLikeAction(dish, { showCount = false, compactCount = false } = {}) {
  const activeLikes = activeDishLikes(dish);
  const totalCount = unifiedDishLikes(dish).length;
  const mine = activeLikes.some(like => like.userId === dishLikeUserId());
  const busy = state.submitting.has(`dish-like:${dish.id}`);
  if (compactCount) {
    return `<button type="button" class="dish-command dish-like-toggle dish-like-toggle--compact${mine ? ' is-liked' : ''}" data-action="toggle-dish-like" data-dish-id="${dish.id}" aria-label="Like ${escapeHtml(dish.name)}" aria-pressed="${mine}" title="${mine ? 'Remove your like' : 'Add your like'}"${busy ? ' disabled aria-busy="true"' : ''}>${heartIcon}<span class="dish-like-count">${busy ? "…" : totalCount}</span></button>`;
  }
  const countSuffix = showCount && totalCount > 0 ? ` (${totalCount})` : "";
  const label = busy ? "Saving…" : mine ? `Liked${countSuffix}` : `Like${countSuffix}`;
  return `<button type="button" class="dish-command dish-like-toggle${mine ? ' is-liked' : ''}" data-action="toggle-dish-like" data-dish-id="${dish.id}" aria-label="Like ${escapeHtml(dish.name)}" aria-pressed="${mine}" title="${mine ? 'Remove your like' : 'Add your like'}"${busy ? ' disabled aria-busy="true"' : ''}>${heartIcon}<span>${label}</span></button>`;
}

function renderDishLikes(dish) {
  const likes = unifiedDishLikes(dish);
  if (!likes.length && !dishLikeErrors.has(dish.id)) return '';
  const names = likes.map((entry) => entry.label);
  const summary = names.length === 1
    ? names[0]
    : names.length === 2
      ? `${names[0]} & ${names[1]}`
      : `${names[0]}, ${names[1]} & ${names.length - 2} ${names.length - 2 === 1 ? "other" : "others"}`;
  return `<div class="dish-likes" aria-label="Likes for ${escapeHtml(dish.name)}">
    ${likes.length ? `<button type="button" class="dish-like-people dish-likes-facepile" data-action="show-dish-likes" data-dish-id="${dish.id}" aria-controls="dishLikesPopover" aria-expanded="false" aria-label="See everyone who liked ${escapeHtml(dish.name)}">
      <span class="dish-like-avatars" aria-hidden="true">${likes.slice(0, 3).map((entry, idx) => `<span class="dish-like-avatar--${idx % 3}${entry.isMine ? " is-mine" : ""}">${escapeHtml(entry.initials)}</span>`).join("")}</span>
      <span class="dish-likes-summary-text">Liked by ${escapeHtml(summary)}</span>
      <svg class="dish-likes-chevron" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
    </button>` : ""}
    ${dishLikeErrors.has(dish.id) ? `<p class="dish-like-error" role="alert">${escapeHtml(dishLikeErrors.get(dish.id))}</p>` : ''}
  </div>`;
}

async function toggleDishLike(dishId, opener, { animate = true, event = null } = {}) {
  if (!requireEditor()) return;
  const dish = dishById(dishId);
  const key = `dish-like:${dishId}`;
  if (!dish || state.submitting.has(key)) return;
  const userId = dishLikeUserId();
  const liked = !activeDishLikes(dish).some(like => like.userId === userId);
  const sessionId = state.session?.user?.id;
  dishLikeErrors.delete(dishId);
  if (animate && (!canUseSupabase || (navigator.onLine && dish.pendingSyncMode !== 'create'))) {
    triggerHaptic("light", { event });
  }
  state.submitting.add(key);
  render();
  try {
    if (canUseSupabase) {
      if (!navigator.onLine || dish.pendingSyncMode === 'create') throw new Error('Reconnect and sync this dish before liking it.');
      const { error } = await withTimeout(client.rpc('set_dish_like', { p_dish_id: dishId, p_liked: liked }),
        15000, 'The like could not be confirmed. Reconnect and try again.');
      if (error) throw new Error(['PGRST202', '42883'].includes(error.code) ? 'Likes are not available yet. Please try again after the app update.' : error.message);
      if (state.session?.user?.id !== sessionId) return;
    }
    const current = dishById(dishId);
    if (!current) return;
    const previous = current.likes;
    applyDishLike(current, userId, currentRaterIdentity().name, liked);
    if (!saveLocalData() && !canUseSupabase) { current.likes = previous; throw new Error('This device could not save your like. Please retry.'); }
    showToast(liked ? 'You liked this dish' : 'Your like was removed');
    if (canUseSupabase) void loadRemoteData({ reason: 'dish-like' });
  } catch (error) {
    if (canUseSupabase && state.session?.user?.id !== sessionId) return;
    triggerHaptic("warning");
    dishLikeErrors.set(dishId, `${error.message} Tap the heart to retry.`);
  } finally {
    const activeBeforeRender = document.activeElement;
    const shouldRestoreFocus = !activeBeforeRender
      || activeBeforeRender === document.body
      || !activeBeforeRender.isConnected
      || opener?.contains(activeBeforeRender)
      || (activeBeforeRender.dataset?.action === 'toggle-dish-like' && activeBeforeRender.dataset?.dishId === dishId);
    state.submitting.delete(key);
    render();
    if (liked && !dishLikeErrors.has(dishId)) {
      animateHeartPop(liveDishControl(dishId, 'toggle-dish-like', opener)?.querySelector('svg'), { animate });
    }
    if (shouldRestoreFocus) {
      afterDialogFocusRestore(() => {
        const currentFocus = document.activeElement;
        if (!currentFocus || currentFocus === document.body || !currentFocus.isConnected
          || (currentFocus.dataset?.action === 'toggle-dish-like' && currentFocus.dataset?.dishId === dishId)) {
          liveDishControl(dishId, 'toggle-dish-like', opener)?.focus({ preventScroll: true });
        }
      });
    }
  }
}

let dishLikesContext = null;
const dishLikesPopover = document.querySelector('#dishLikesPopover');
function positionDishLikesPopover(opener) {
  if (!opener?.isConnected || !dishLikesPopover) return;
  const rect = opener.getBoundingClientRect();
  const width = Math.min(340, window.innerWidth - 24);
  const measuredHeight = dishLikesPopover.offsetHeight || dishLikesPopover.getBoundingClientRect().height || 320;
  const preferredTop = rect.bottom + 8;
  const fitsBelow = preferredTop + measuredHeight <= window.innerHeight - 12;
  const top = Math.round(fitsBelow
    ? preferredTop
    : Math.max(12, Math.min(window.innerHeight - measuredHeight - 12, rect.top - measuredHeight - 8)));
  const left = Math.round(Math.max(12, Math.min(window.innerWidth - width - 12, rect.right - width)));
  const placement = fitsBelow ? "below" : "above";
  dishLikesPopover.style.setProperty('--likes-left', `${left}px`);
  dishLikesPopover.style.setProperty('--likes-top', `${top}px`);
  dishLikesPopover.dataset.placement = placement;
  applyMenuTransformOrigin(dishLikesPopover, {
    anchor: rect,
    menuLeft: left,
    menuTop: top,
    menuWidth: width,
    menuHeight: measuredHeight,
    placement
  });
}
function openDishLikes(dishId, opener) {
  const dish = dishById(dishId);
  if (!dish) return;
  if (dishLikesPopover.matches(':popover-open')) dishLikesPopover.hidePopover();
  dishLikesContext = { dishId, opener };
  document.querySelector('#dishLikesContext').textContent = dish.name;
  document.querySelector('#dishLikesList').innerHTML = unifiedDishLikes(dish).map(entry => `<li><span class="dish-like-person-initial" aria-hidden="true">${escapeHtml(entry.initials)}</span><span>${escapeHtml(entry.name)}${entry.isMine && entry.name !== 'You' ? '<small>You</small>' : ''}</span></li>`).join('');
  positionDishLikesPopover(opener);
  dishLikesPopover.showPopover();
  positionDishLikesPopover(opener);
  opener.setAttribute('aria-expanded', 'true');
  document.querySelector('#closeDishLikes').focus({ preventScroll: true });
}
window.addEventListener('resize', () => {
  if (dishLikesContext && dishLikesPopover?.matches(':popover-open')) {
    positionDishLikesPopover(dishLikesContext.opener);
  }
}, { passive: true });
document.querySelector('#closeDishLikes').addEventListener('click', () => dishLikesPopover.hidePopover());
dishLikesPopover.addEventListener('toggle', event => {
  if (event.newState !== 'closed' || !dishLikesContext) return;
  const context = dishLikesContext;
  dishLikesContext = null;
  context.opener?.setAttribute('aria-expanded', 'false');
  // Light dismissal keeps the newly clicked control focused; Escape/Close returns to the summary.
  if (!document.activeElement || document.activeElement === document.body || dishLikesPopover.contains(document.activeElement)) {
    liveDishControl(context.dishId, 'show-dish-likes', context.opener)?.focus({ preventScroll: true });
  }
});

function renderDishVerdictBadge(verdict) {
  const key = normalizeDishVerdict(verdict);
  const label = dishVerdictLabel(key);
  if (!key || !label) return "";
  return `<span class="dish-verdict-badge dish-verdict-badge--${key}">${escapeHtml(label)}</span>`;
}

function filterDetailDishes(dishes, filter) {
  if (filter === "must_order") {
    return dishes.filter((dish) => normalizeDishVerdict(dish.verdict) === "must_order");
  }
  if (filter !== "top") return dishes;
  return dishes
    .map((dish, index) => ({
      dish,
      index,
      avg: averageDishRating(dish) ?? 0,
      count: dishRatings(dish).length
    }))
    .filter((entry) => entry.avg >= 4)
    .sort((a, b) => {
      if (Math.abs(b.avg - a.avg) > 0.001) return b.avg - a.avg;
      return b.count - a.count || a.index - b.index;
    })
    .map(({ dish }) => dish);
}

function renderDishes(dishes) {
  const layout = mixedLayout(dishes, { hasPhoto: dish => galleryPhotos(dish).length > 0, empty: "row" });
  return dishes.map(dish => renderDish(dish, layout.get(dish.id))).join("");
}

function renderDish(dish, layout = "row") {
  const photos = galleryPhotos(dish);
  const firstPhoto = photos[0] ?? null;
  const avg = averageDishRating(dish);
  const ratings = orderReviewsForViewer(dishRatings(dish), currentRaterIdentity().email);
  const count = ratings.length;
  const likesCount = unifiedDishLikes(dish).length;
  const canReview = state.canEdit || !canUseSupabase;
  const canOpenMore = canManageDish(dish);
  const hasActions = canReview || count > 0;
  const leadReview = ratings.find((rating) => rating.notes?.trim()) ?? ratings[0] ?? null;
  const snippetText = leadReview?.notes?.trim() ?? "";
  const leadAuthor = leadReview ? ratingLabelFor(leadReview) : "";
  const verdictMarkup = renderDishVerdictBadge(dish.verdict);
  const thumbMarkup = firstPhoto
    ? `<div class="dish-thumb-wrap">
        <img class="dish-thumb" src="${escapeHtml(displayPhotoSrc(firstPhoto, "thumb"))}"${photoSrcSet(firstPhoto) ? ` srcset="${escapeHtml(photoSrcSet(firstPhoto))}" sizes="${layout === "tile" ? "(max-width: 980px) 50vw, 380px" : "(max-width: 980px) 100vw, 760px"}"` : ""} alt="${escapeHtml(dish.name)}" loading="lazy" decoding="async" width="224" height="224" />
        ${photos.length > 1 ? `<span class="dish-thumb-count" aria-hidden="true">${photos.length}</span>` : ""}
      </div>`
    : `<div class="dish-thumb-wrap dish-thumb-wrap--empty" aria-hidden="true">${dishPlaceholderIcon}</div>`;

  return `
    <article class="dish-card dish-card--compact dish-card--${layout}${hasActions ? " has-actions" : ""}" data-dish-id="${dish.id}"${hasActions ? ' data-has-actions="true"' : ""}>
      ${thumbMarkup}
      <div class="dish-compact-content">
        <div class="dish-compact-head">
          <h3>
            <button type="button" class="dish-card-open dish-review-summary" data-action="open-dish-reviews" data-dish-id="${dish.id}" aria-haspopup="dialog" aria-controls="dishReviewsSheet">
              ${escapeHtml(dish.name)}
            </button>
            ${dish.pendingSync ? '<span class="pending-sync-badge">Unsynced</span>' : ""}
          </h3>
        </div>
        <div class="dish-compact-meta">
          ${avg !== null
            ? `<span class="dish-score-pill"><span class="rating-pill-star" aria-hidden="true">★</span><strong>${formatRating(avg)}</strong>${count > 1 ? `<span class="dish-score-count">(${count})</span>` : ""}</span>`
            : `<span class="dish-unrated-label">${canReview ? "Tap to rate" : "Not rated yet"}</span>`}
          ${verdictMarkup}
          ${leadAuthor ? `<span class="dish-author-meta">${escapeHtml(leadAuthor)}</span>` : ""}
          ${likesCount > 0 ? `<span class="dish-likes-meta" aria-label="${likesCount} ${likesCount === 1 ? "like" : "likes"}">♥ ${likesCount}</span>` : ""}
        </div>
        ${snippetText ? `<p class="dish-compact-note">${escapeHtml(snippetText)}</p>` : ""}
      </div>
      ${canOpenMore ? `<button class="dish-more-action" type="button" data-action="open-dish-actions" data-dish-id="${dish.id}" aria-haspopup="dialog" aria-controls="dishActionSheet" aria-label="More actions for ${escapeHtml(dish.name)}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="5" cy="12" r="1.75"/><circle cx="12" cy="12" r="1.75"/><circle cx="19" cy="12" r="1.75"/></svg></button>` : ""}
    </article>
  `;
}

function renderDishRatingsPreview(dish) {
  const { email: myEmail } = currentRaterIdentity();
  const ratings = orderReviewsForViewer(dishRatings(dish), myEmail);
  if (!ratings.length) return '';
  const entry = ratings.find(rating => rating.notes) ?? ratings[0];
  return `<span class="dish-review-summary-copy"><span class="dish-rating-preview-name">${escapeHtml(ratingLabelFor(entry))}${entry.email.toLowerCase() === myEmail.toLowerCase() ? ' <span class="rating-row-you">you</span>' : ''}</span>${entry.notes ? `<span class="dish-rating-preview-snippet">${escapeHtml(truncateText(entry.notes))}</span>` : ''}</span>`;
}

function renderDishRatingsFullList(dish) {
  const ratings = dishRatings(dish);
  const canReview = state.canEdit || !canUseSupabase;
  if (!ratings.length) {
    return `<div class="dish-empty-reviews-card">
      <strong>No reviews yet</strong>
      <p>${canReview ? "Be the first to rate this dish and share what stood out." : "No one has rated this dish yet."}</p>
    </div>`;
  }

  return renderAdaptiveReviewsMarkup({
    mode: "dish",
    entityId: dish.id,
    entityName: dish.name,
    rawRatings: ratings,
    canReview
  });
}

let journalSectionIndicatorInitialized = false;
function syncJournalSectionIndicator({ immediate = false } = {}) {
  const switchEl = els.journalSectionSwitch;
  const indicator = els.journalSectionIndicator;
  if (!switchEl || !indicator) return;
  const active = switchEl.querySelector('.journal-section-tab.active') ?? switchEl.querySelector('[data-section]');
  if (!active || !active.offsetWidth) return;
  const skipMotion = immediate || !journalSectionIndicatorInitialized || prefersReducedMotion() || document.documentElement.dataset.overlayInput === "keyboard";
  if (skipMotion) indicator.classList.add("is-immediate");
  const label = active.querySelector("span").getBoundingClientRect();
  const offset = label.left - switchEl.getBoundingClientRect().left;
  indicator.style.transform = `translate3d(${offset}px, 0, 0) scaleX(${label.width / 100})`;
  if (skipMotion) {
    void indicator.offsetWidth;
    indicator.classList.remove("is-immediate");
  }
  journalSectionIndicatorInitialized = true;
}

function syncPrimaryNavUI() {
  const isOrderInSection = state.section === "order_in";
  if (document.documentElement.dataset.journalSection !== state.section) document.documentElement.dataset.journalSection = state.section;
  els.journalSectionSwitch?.querySelectorAll("[data-section]").forEach((button) => {
    const active = button.dataset.section === state.section;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  syncJournalSectionIndicator();
  document.querySelectorAll("[data-nav]").forEach((button) => {
    const navKey = button.dataset.nav;
    const isMapButton = navKey === "map";
    const active = isMapButton
      ? (!isOrderInSection && state.activeSurface === "map")
      : ((isOrderInSection || state.activeSurface === "places") && navKey === state.desktopLayout);
    button.classList.toggle("active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
    if (isMapButton) {
      button.classList.toggle("is-section-dimmed", isOrderInSection);
      button.title = isOrderInSection ? "Map shows Dine in places" : "Map";
    }
  });
}

const mobileLayoutAnimations = new WeakMap();

function syncMobileLayoutUI(narrow = window.innerWidth <= 980) {
  const mode = state.mobileLayout === "list" ? "list" : "grid";
  document.documentElement.classList.toggle("mobile-list-view", narrow && mode === "list");
  document.querySelectorAll("[data-layout-mode]").forEach((switcher) => {
    if (switcher.dataset.layoutMode !== mode) switcher.dataset.layoutMode = mode;
  });
  document.querySelectorAll("[data-mobile-layout]").forEach((button) => {
    const active = button.dataset.mobileLayout === mode;
    button.classList.toggle("active", active);
    if (button.getAttribute("role") === "menuitemradio") button.setAttribute("aria-checked", String(active));
    else button.setAttribute("aria-pressed", String(active));
  });
  segmentedPills?.mobileLayoutMenu?.sync?.();
}

function setMobileLayout(layout, { animate = true, event = null } = {}) {
  const next = layout === "list" ? "list" : "grid";
  if (state.mobileLayout === next) return;
  if (animate) triggerHaptic("selection", { event });
  const rows = [...(els.restaurantList?.querySelectorAll(".restaurant-row[data-id]") ?? [])];
  const beforeRects = new Map();
  let anchor = null;
  let anchorTop = 0;
  for (const row of rows) {
    mobileLayoutAnimations.get(row)?.cancel();
    const rect = row.getBoundingClientRect();
    if (rect.bottom > 0 && rect.top < window.innerHeight) {
      beforeRects.set(row.dataset.id, { left: rect.left, top: rect.top });
      if (!anchor && rect.bottom > 110) {
        anchor = row;
        anchorTop = rect.top;
      }
    }
  }
  const hadScroll = window.scrollY > 40;
  state.mobileLayout = next;
  try { localStorage.setItem("plate-log-mobile-layout-v1", next); } catch { /* ignore storage errors */ }
  syncMobileLayoutUI();
  if (hadScroll && anchor) {
    const shift = anchor.getBoundingClientRect().top - anchorTop;
    if (Math.abs(shift) > 1) window.scrollBy(0, shift);
  }
  const skipMotion = !animate || document.documentElement.dataset.overlayInput === "keyboard" || typeof Element.prototype.animate !== "function";
  if (skipMotion) return;
  const reduced = prefersReducedMotion();
  const visible = rows.filter((row) => {
    const r = row.getBoundingClientRect();
    return r.bottom > -24 && r.top < window.innerHeight + 24;
  }).slice(0, 10);
  visible.forEach((row, index) => {
    if (reduced) {
      const anim = row.animate([{ opacity: 0.72 }, { opacity: 1 }], { duration: 160, easing: "ease-out" });
      mobileLayoutAnimations.set(row, anim);
      return;
    }
    const prev = beforeRects.get(row.dataset.id);
    const after = row.getBoundingClientRect();
    const dx = prev ? Math.max(-140, Math.min(140, prev.left - after.left)) : 0;
    const dy = prev ? Math.max(-110, Math.min(110, prev.top - after.top)) : 14;
    const anim = row.animate(
      [
        { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(0.96)`, opacity: 0.72 },
        { transform: "translate3d(0, 0, 0) scale(1)", opacity: 1 }
      ],
      {
        duration: 260,
        delay: Math.min(index * 18, 108),
        easing: "cubic-bezier(0.23, 1, 0.32, 1)",
        fill: "backwards"
      }
    );
    mobileLayoutAnimations.set(row, anim);
  });
}

function setDesktopLayout(layout) {
  const next = layout === "split" ? "split" : "grid";
  const surfaceChanged = state.activeSurface !== "places";
  const layoutChanged = state.desktopLayout !== next;
  if (!layoutChanged && !surfaceChanged) return;
  try { localStorage.setItem("plate-log-desktop-layout-v1", next); } catch { /* ignore storage errors */ }
  detailNavigation.begin();
  state.desktopLayout = next;
  state.desktopDetailOpen = false;
  if (surfaceChanged) {
    setActiveSurface("places");
    return;
  }
  syncPrimaryNavUI();
  segmentedPills?.primaryNav?.sync?.();
  updateBrowseUrl();
  render();
}

function focusDesktopBrowse() {
  const card = state.activeSurface === "places"
    && els.restaurantList.querySelector(`.restaurant-row[data-id="${CSS.escape(state.selectedId ?? "")}"] .restaurant-card-open`);
  (card || document.querySelector('.primary-nav [aria-current="page"]'))?.focus({ preventScroll: true });
}

function closeDesktopDetail({ focus = focusDesktopBrowse } = {}) {
  if (!state.desktopDetailOpen || pendingPopstateNavigation) return;
  const intent = detailNavigation.begin();
  const entry = window.history.state;
  if (window.history.length > 1 && entry?.openedFromBrowse && (entry.desktopDetailOpen || entry.mobileDetailOpen)) {
    pendingPopstateNavigation = { transition: false, focus };
    window.history.back();
    return;
  }
  closePlaceViewOverlays();
  state.desktopDetailOpen = false;
  updateBrowseUrl();
  render();
  requestAnimationFrame(detailNavigation.guard(intent, focus));
}

function setJournalSection(section, { event = null } = {}) {
  const next = normalizeJournalSection(section);
  if (state.section === next) return;
  triggerHaptic("selection", { event });
  detailNavigation.begin();
  closePlaceViewOverlays();
  state.desktopDetailOpen = false;
  if (state.section === "dine_in") {
    state.dineInSurface = state.activeSurface === "map" ? "map" : "places";
  }
  const direction = next === "order_in" ? 1 : -1;
  state.section = next;
  if (next === "order_in") {
    state.activeSurface = "places";
    state.panelView = "list";
  } else {
    state.activeSurface = state.dineInSurface === "map" ? "map" : "places";
    state.panelView = state.activeSurface === "map" ? "map" : "list";
  }
  state.mobileDetailOpen = false;
  browseSelectionChanged = true;
  syncPrimaryNavUI();
  saveFilterPrefs();
  showFirstBrowseResult();
  void paintWithTransition(() => {
    render({ skipFlip: true });
    if (window.innerWidth <= 980) animateFeedTransition(els.restaurantList, direction);
  }, { transition: false });
}

function setActiveSurface(surface) {
  detailNavigation.begin();
  const next = surface === "map" ? "map" : "places";
  const leavingOrderInForMap = next === "map" && state.section === "order_in";
  if (leavingOrderInForMap) {
    state.section = "dine_in";
    browseSelectionChanged = true;
  }
  const changed = state.activeSurface !== next || leavingOrderInForMap;
  if (next === "map") state.desktopDetailOpen = false;
  state.activeSurface = next;
  if (state.section === "dine_in") state.dineInSurface = next;
  state.panelView = state.activeSurface === "map" ? "map" : "list";
  state.mobileDetailOpen = false;
  syncPrimaryNavUI();
  writeBrowseHistory({ push: changed });
  saveFilterPrefs();
  void paintWithTransition(() => {
    render();
  }, { transition: changed });
}

// Bound motion work to the leading cards and skip remote/background updates.
function captureBrowsePositions() {
  const positions = new Map();
  for (let node = els.restaurantList.firstElementChild; node && positions.size < 8; node = node.nextElementSibling) {
    if (!node.classList.contains("restaurant-row")) break;
    const rect = node.getBoundingClientRect();
    if (rect.top > window.innerHeight) break;
    positions.set(node, rect);
  }
  return positions;
}

function settleBrowsePositions(positions) {
  const moves = [];
  for (const [node, before] of positions) {
    if (!node.isConnected) continue;
    const after = node.getBoundingClientRect();
    const dx = before.left - after.left;
    const dy = before.top - after.top;
    if (Math.abs(dx) + Math.abs(dy) < 2 || after.bottom < 0) continue;
    moves.push({ node, dx, dy });
  }
  for (const { node, dx, dy } of moves) {
    node.animate([{ translate: `${Math.sign(dx) * Math.min(14, Math.abs(dx))}px ${Math.sign(dy) * Math.min(14, Math.abs(dy))}px` },
      { translate: "0 0" }], { duration: 160, easing: "cubic-bezier(.2,.7,.2,1)" });
  }
}

function render({ detailOnly = false, skipFlip = false } = {}) {
  // Reuse the viewport width so the detail check cannot force layout after the list changes.
  const viewportWidth = window.innerWidth;
  const narrowLayout = viewportWidth <= 980;
  const previousSelection = state.selectedId;
  const canFastDetail = detailOnly
    && !state.loading
    && Boolean(lastPaintFingerprint.list)
    && lastPaintFingerprint.surface === paintFingerprint([state.section, state.activeSurface, state.panelView, state.desktopLayout, viewportWidth])
    && cachedFilterFingerprint.data === state.data
    && cachedFilterFingerprint.dataVersion === state.dataVersion
    && cachedFilterFingerprint.localRev === localDataRevision;

  if (canFastDetail) {
    const selected = currentRestaurant();
    const showPlaces = narrowLayout || state.section === "order_in" || state.activeSurface === "places";
    const focusedMobileDetail = showPlaces && state.mobileDetailOpen && narrowLayout;
    const desktopGridMode = !narrowLayout && showPlaces && state.desktopLayout === "grid";
    const desktopSplitMode = !narrowLayout && showPlaces && state.desktopLayout === "split";
    const desktopGridDetailOpen = desktopGridMode && state.desktopDetailOpen && Boolean(selected);
    const openingDesktopDetail = desktopGridDetailOpen && !document.documentElement.classList.contains("desktop-grid-detail-open");
    const detailVisible = showPlaces && (narrowLayout ? focusedMobileDetail : (desktopSplitMode || desktopGridDetailOpen));
    const detailFingerprint = detailVisible
      ? paintFingerprint([
          restaurantDetailFingerprint(selected),
          narrowLayout,
          isWantToGo(selected),
          state.submitting.size,
          (selected?.dishes ?? []).map(dish => `${dish.id}\u001e${dishLikeErrors.get(dish.id) ?? ''}`).join("\u001d"),
          state.canEdit,
          state.session?.user?.id ?? "",
          state.loading,
          false
        ])
      : lastPaintFingerprint.detail;

    document.documentElement.classList.toggle("mobile-detail-view", focusedMobileDetail);
    document.body.classList.toggle("mobile-detail-view", focusedMobileDetail);
    document.documentElement.classList.toggle("desktop-grid-detail-open", desktopGridDetailOpen);
    if (els.desktopDetailScrim) els.desktopDetailScrim.hidden = !desktopGridDetailOpen;
    const mobileCreateAvailable = narrowLayout && (state.canEdit || !canUseSupabase || isAccessPending());
    const mobileDockAvailable = narrowLayout && (mobileCreateAvailable || isWantToGoVisible() || isAccessPending());
    if (els.dockAddButton) els.dockAddButton.hidden = focusedMobileDetail || !mobileCreateAvailable;
    if (els.mobileFloatingDock) els.mobileFloatingDock.hidden = focusedMobileDetail || !mobileDockAvailable;
    syncFloatingChromeBlocker();
    updateDetailFab(narrowLayout);
    setMobileDetailUnderlay(focusedMobileDetail, desktopGridDetailOpen);
    els.detailPanel.toggleAttribute("inert", desktopGridMode && !desktopGridDetailOpen);
    if (els.detailPanel.hasAttribute("aria-modal") !== desktopGridDetailOpen) {
      if (desktopGridDetailOpen) {
        els.detailPanel.setAttribute("role", "dialog");
        els.detailPanel.setAttribute("aria-modal", "true");
        els.detailPanel.setAttribute("aria-label", "Place details");
        els.detailPanel.setAttribute("aria-owns", "detailFab");
      } else {
        ["role", "aria-modal", "aria-label", "aria-owns"].forEach(name => els.detailPanel.removeAttribute(name));
      }
    }
    if (!focusedMobileDetail) resetDetailSwipeStyles({ invalidate: false });
    if (els.listLayout) els.listLayout.classList.toggle("mobile-detail-open", state.mobileDetailOpen);
    if (state.selectedId !== lastPaintFingerprint.selection) updateListSelection();
    let detailPainted = false;
    if (detailVisible && detailFingerprint !== lastPaintFingerprint.detail) {
      const interacting = detailSwipeGesture || detailCarouselTouchActive || isDetailSwipeSettling();
      if (interacting && els.detailPanel.dataset.restaurantId === selected?.id) pendingDetailRender = true;
      else { renderDetail({ narrowLayout }); detailPainted = true; pendingDetailRender = false; }
    }
    lastPaintFingerprint = {
      ...lastPaintFingerprint,
      selection: state.selectedId,
      detail: detailPainted ? detailFingerprint : lastPaintFingerprint.detail
    };
    browseSelectionChanged = false;
    if (openingDesktopDetail) {
      requestAnimationFrame(detailNavigation.guard(detailNavigation.current(), () => els.detailPanel.focus({ preventScroll: true })));
    }
    return;
  }

  // Canonicalize aliases before filtering, without rebuilding controls on every paint.
  for (const [select, key] of [[els.locationFilter, 'location'], [els.cuisineFilter, 'cuisine']]) {
    const value = canonicalLookupValue(select.value, lookupCatalog(key)) || 'all';
    if (value !== select.value) {
      if (![...select.options].some(option => option.value === value)) select.add(new Option(value, value));
      select.value = value;
    }
  }
  const matching = filteredRestaurants();
  updateFilterResultAction(matching.length);
  const browseQuery = currentBrowseFilterKey();
  const presentation = state.loading ? { items: [], pending: false } : browseOrder.present(matching, browseQuery);
  const restaurants = presentation.items;
  const orderAction = document.querySelector('#applyBrowseOrder');
  orderAction.disabled = !presentation.pending;
  orderAction.setAttribute('aria-hidden', String(!presentation.pending));
  const allRestaurants = activeRecords(state.data);
  const sectionRestaurants = activeSectionRestaurants(state.section);
  const waitingForPlace = waitingForLinkedPlace();
  if (!state.loading && !waitingForPlace && (state.mobileDetailOpen || state.desktopDetailOpen)
    && !allRestaurants.some(item => item.id === state.selectedId)) {
    detailNavigation.begin();
    closePlaceViewOverlays();
    state.mobileDetailOpen = false;
    state.desktopDetailOpen = false;
    updatePlaceUrl(null);
    showToast(canUseSupabase && !state.remoteReady ? "Could not load this place. Back to places." : "This place is no longer available. Back to places.");
  }
  if (!waitingForPlace) {
    state.selectedId = resolveBrowseSelection({
      selectedId: state.selectedId, visible: restaurants, all: sectionRestaurants,
      preserveSelected: isDetailSelectionPinned(narrowLayout),
      emptyPlaylist: isEditablePlaylist(state.playlistFilter) && playlistPlaceCount(state.playlistFilter) === 0
    });
  }
  const selected = currentRestaurant();
  const showPlaces = narrowLayout || state.section === "order_in" || state.activeSurface === "places";
  const showMap = !narrowLayout && state.section === "dine_in" && state.activeSurface === "map";
  const focusedMobileDetail = showPlaces && state.mobileDetailOpen && narrowLayout;
  const desktopGridMode = !narrowLayout && showPlaces && state.desktopLayout === "grid";
  const desktopSplitMode = !narrowLayout && showPlaces && state.desktopLayout === "split";
  const desktopGridDetailOpen = desktopGridMode && state.desktopDetailOpen && Boolean(selected || waitingForPlace);
  const openingDesktopDetail = desktopGridDetailOpen && !document.documentElement.classList.contains("desktop-grid-detail-open");
  const detailVisible = showPlaces && (narrowLayout ? focusedMobileDetail : (desktopSplitMode || desktopGridDetailOpen));
  const rowFingerprints = new Map(restaurants.map(restaurant => [restaurant.id, rowFingerprint(restaurant)]));
  if (
    cachedFilterFingerprint.data !== state.data ||
    cachedFilterFingerprint.dataVersion !== state.dataVersion ||
    cachedFilterFingerprint.localRev !== localDataRevision
  ) {
    cachedFilterFingerprint = {
      data: state.data,
      dataVersion: state.dataVersion,
      localRev: localDataRevision,
      value: restaurantFilterFingerprint(state.data)
    };
  }
  const fingerprints = {
    browseQuery,
    filters: paintFingerprint([
      state.section,
      els.searchInput?.value,
      els.locationFilter?.value,
      els.cuisineFilter?.value,
      els.priceFilter?.value,
      els.ratingFilter?.value,
      state.playlistFilter,
      state.visitFilter,
      state.wantToGoFilter,
      state.fastFoodFilter,
      state.needsDetailsFilter,
      state.canEdit,
      isAccessPending(),
      state.loading,
      state.sort,
      state.lookupLocations.length,
      state.lookupCuisines.length,
      state.lookupPlaylists,
      state.dataVersion,
      cachedFilterFingerprint.value
    ]),
    auth: paintFingerprint([
      state.section,
      state.authResolved,
      state.accessResolved,
      state.session?.user?.email,
      state.canEdit,
      state.checkingAccess,
      state.syncError,
      state.accessError,
      state.cacheError,
      pendingOperations().length,
      navigator.onLine,
      state.loading,
      state.lastSyncedAt,
      state.refreshing
    ]),
    surface: paintFingerprint([state.section, state.activeSurface, state.panelView, state.desktopLayout, viewportWidth]),
    list: paintFingerprint([
      state.section,
      els.searchInput.value,
      state.loading,
      state.data.length,
      state.playlistFilter,
      state.visitFilter,
      state.wantToGoFilter,
      state.fastFoodFilter,
      state.needsDetailsFilter,
      state.canEdit,
      isWantToGoVisible(),
      ...rowFingerprints.values()
    ]),
    selection: state.selectedId,
    detail: detailVisible
      ? paintFingerprint([
          restaurantDetailFingerprint(selected),
          narrowLayout,
          isWantToGo(selected),
          state.submitting.size,
          (selected?.dishes ?? []).map(dish => `${dish.id}\u001e${dishLikeErrors.get(dish.id) ?? ''}`).join("\u001d"),
          state.canEdit,
          state.session?.user?.id ?? "",
          state.loading,
          waitingForPlace
        ])
      : lastPaintFingerprint.detail
  };

  const filtersChanged = fingerprints.filters !== lastPaintFingerprint.filters;
  if (filtersChanged) {
    renderFilters(matching.length);
    updateFilterBadge();
    syncFilterBar();
  }
  if (fingerprints.auth !== lastPaintFingerprint.auth) renderAuth();
  // Map is a desktop workspace. Keep its saved preference, but always provide
  // the usable restaurant list on phones where the List/Map switch is absent.
  document.documentElement.classList.toggle("mobile-detail-view", focusedMobileDetail);
  document.body.classList.toggle("mobile-detail-view", focusedMobileDetail);
  document.documentElement.classList.toggle("desktop-grid-view", desktopGridMode);
  document.documentElement.classList.toggle("desktop-split-view", desktopSplitMode);
  document.documentElement.classList.toggle("desktop-grid-detail-open", desktopGridDetailOpen);
  syncMobileLayoutUI(narrowLayout);
  if (els.desktopDetailScrim) els.desktopDetailScrim.hidden = !desktopGridDetailOpen;
  const mobileCreateAvailable = narrowLayout && (state.canEdit || !canUseSupabase || isAccessPending());
  const mobileDockAvailable = narrowLayout && (mobileCreateAvailable || isWantToGoVisible() || isAccessPending());
  if (els.dockAddButton) els.dockAddButton.hidden = focusedMobileDetail || !mobileCreateAvailable;
  if (els.mobileFloatingDock) els.mobileFloatingDock.hidden = focusedMobileDetail || !mobileDockAvailable;
  // Hiding the dock during detail must not shorten the document behind it.
  document.documentElement.classList.toggle("has-mobile-create", mobileDockAvailable);
  document.body.classList.toggle("has-mobile-create", mobileDockAvailable);
  syncFloatingChromeBlocker();
  updateDetailFab(narrowLayout);
  setMobileDetailUnderlay(focusedMobileDetail, desktopGridDetailOpen);
  els.detailPanel.toggleAttribute("inert", desktopGridMode && !desktopGridDetailOpen);
  if (els.detailPanel.hasAttribute("aria-modal") !== desktopGridDetailOpen) {
    if (desktopGridDetailOpen) {
      els.detailPanel.setAttribute("role", "dialog");
      els.detailPanel.setAttribute("aria-modal", "true");
      els.detailPanel.setAttribute("aria-label", "Place details");
      els.detailPanel.setAttribute("aria-owns", "detailFab");
    } else {
      ["role", "aria-modal", "aria-label", "aria-owns"].forEach(name => els.detailPanel.removeAttribute(name));
    }
  }
  if (!focusedMobileDetail) resetDetailSwipeStyles({ invalidate: false });
  const showHero = showPlaces && !focusedMobileDetail && !state.loading && (!canUseSupabase || state.remoteReady) && activeRecords(state.data).length === 0;
  document.querySelector(".hero-panel")?.toggleAttribute("hidden", !showHero);
  document.querySelector(".list-header")?.toggleAttribute("hidden", !showPlaces);
  if (els.mapPanel) els.mapPanel.hidden = !showMap;
  if (els.listLayout) {
    els.listLayout.hidden = !showPlaces;
    els.listLayout.classList.toggle("mobile-detail-open", state.mobileDetailOpen);
  }
  let detailPainted = false;
  if (showPlaces) {
    if (fingerprints.list !== lastPaintFingerprint.list || fingerprints.surface !== lastPaintFingerprint.surface) {
      const positions = !skipFlip && lastPaintFingerprint.browseQuery && browseQuery !== lastPaintFingerprint.browseQuery
        && !focusedMobileDetail && !prefersReducedMotion() && els.restaurantList.animate
        ? captureBrowsePositions() : null;
      renderList(restaurants, rowFingerprints, narrowLayout);
      if (positions) settleBrowsePositions(positions);
    } else if (fingerprints.selection !== lastPaintFingerprint.selection) {
      updateListSelection();
    }
    if (detailVisible && fingerprints.detail !== lastPaintFingerprint.detail) {
      const interacting = detailSwipeGesture || detailCarouselTouchActive || isDetailSwipeSettling();
      if (interacting && els.detailPanel.dataset.restaurantId === selected?.id) pendingDetailRender = true;
      else { renderDetail({ narrowLayout }); detailPainted = true; pendingDetailRender = false; }
    }
  }
  if (showMap && (fingerprints.list !== lastPaintFingerprint.list || fingerprints.surface !== lastPaintFingerprint.surface
    || fingerprints.browseQuery !== lastPaintFingerprint.browseQuery)) {
    void renderMapView();
  }
  if (els.trashButton) els.trashButton.hidden = !(state.canEdit || !canUseSupabase);
  updateThemeControl();
  lastPaintFingerprint = {
    ...fingerprints,
    detail: detailPainted ? fingerprints.detail : lastPaintFingerprint.detail
  };
  browseSelectionChanged = false;
  if (previousSelection !== state.selectedId) updateBrowseUrl();
  if (openingDesktopDetail) {
    requestAnimationFrame(detailNavigation.guard(detailNavigation.current(), () => els.detailPanel.focus({ preventScroll: true })));
  }
}

function restaurantFormIdentity() {
  return {
    name: els.nameInput.value.trim(),
    location: getRestaurantOption(els.locationSelect, els.locationInput),
    cuisine: getRestaurantOption(els.cuisineSelect, els.cuisineInput)
  };
}

function duplicateMatchDescription(match) {
  const sectionTag = journalSectionLabel(restaurantSection(match.restaurant));
  const parts = [
    sectionTag,
    restaurantIsOrderIn(match.restaurant) ? "" : match.restaurant.location,
    match.restaurant.cuisine,
    match.exactName ? "Same name" : "Similar name"
  ].filter(Boolean);
  return parts.join(" · ");
}

function renderRestaurantDuplicateWarning(matches = null) {
  const candidate = restaurantFormIdentity();
  const currentId = state.editingRestaurantId ?? state.lastSavedRestaurantId ?? readRestaurantDraft()?.savedRestaurantId;
  const signature = JSON.stringify([
    candidate.name,
    candidate.location,
    currentId
  ]);
  const signatureChanged = signature !== duplicateWarningSignature;
  if (signatureChanged) {
    els.restaurantDuplicateOverride.checked = false;
  }
  duplicateWarningSignature = signature;

  const resolvedMatches = matches ?? findSimilarRestaurants(candidate, state.data, {
    excludeId: currentId
  });
  state.restaurantDuplicateMatches = resolvedMatches;
  els.restaurantDuplicateWarning.hidden = !resolvedMatches.length;
  if (!resolvedMatches.length) {
    els.restaurantDuplicateList.innerHTML = "";
    return resolvedMatches;
  }

  els.restaurantDuplicateList.innerHTML = resolvedMatches.map((match) => `
    <li class="duplicate-match">
      <div>
        <strong>${escapeHtml(match.restaurant.name)}</strong>
        <span>${escapeHtml(duplicateMatchDescription(match))}</span>
        ${match.restaurant.pendingSync ? '<span class="pending-sync-inline">Unsynced on this device</span>' : ""}
      </div>
      <button
        class="secondary-action compact"
        type="button"
        data-duplicate-open-id="${escapeHtml(match.restaurant.id)}"
      >Open existing</button>
    </li>
  `).join("");
  return resolvedMatches;
}

function scheduleRestaurantDuplicateCheck() {
  clearTimeout(duplicateWarningTimer);
  duplicateWarningTimer = setTimeout(() => {
    renderRestaurantDuplicateWarning();
  }, 120);
}

async function authoritativeRestaurantDuplicateMatches(candidate, excludeId) {
  let restaurants = state.data;
  if (canUseSupabase && client && navigator.onLine) {
    const columns = state.orderInReady !== false
      ? "id,name,location,cuisine,journal_section,deleted_at"
      : "id,name,location,cuisine,deleted_at";
    let { data, error } = await client
      .from("restaurants")
      .select(columns)
      .is("deleted_at", null);
    if (error && isMissingColumnError(error, "journal_section")) {
      state.orderInReady = false;
      ({ data, error } = await client
        .from("restaurants")
        .select("id,name,location,cuisine,deleted_at")
        .is("deleted_at", null));
    }
    if (error) {
      throw new Error(`Could not check the shared log for duplicates. ${error.message} Your draft is still here.`);
    }
    restaurants = [
      ...(data ?? []),
      ...state.data.filter((restaurant) => restaurant.pendingSync)
    ];
  }
  return findSimilarRestaurants(candidate, restaurants, { excludeId });
}

function restaurantIntentValue() {
  return els.restaurantForm.querySelector('input[name="restaurantIntent"]:checked')?.value ?? "want";
}

function setRestaurantPrice(value = "") {
  const price = typeof value === "string" ? value : "";
  els.priceInput.value = price;
  els.restaurantForm.querySelectorAll('input[name="restaurantPrice"]').forEach((input) => {
    input.checked = input.value === price;
  });
}

function adjustRating(picker, delta) {
  const current = picker.input.value === "none" ? null : Number(picker.input.value);
  if (current === null && delta < 0) return;
  setPickerValue(picker, Math.max(0.5, Math.min(5, (current ?? 0) + delta)));
}

function updateRestaurantVisitFields() {
  const visible = Boolean(state.editingRestaurantId) || restaurantIntentValue() === 'visited';
  els.visitDetails.hidden = !visible;
  els.visitDetails.inert = !visible;
  document.querySelector('#restaurantHeldReview').hidden = visible || (els.ratingInput.value === 'none' && !els.restaurantReviewInput.value.trim());
}

function setRestaurantIntent(intent, { resetWantToGo = false } = {}) {
  const value = intent === 'visited' ? 'visited' : 'want';
  const radio = els.restaurantForm.querySelector(`input[name="restaurantIntent"][value="${value}"]`);
  if (radio) radio.checked = true;
  if (!state.editingRestaurantId && resetWantToGo) els.restaurantWantToGo.checked = value === 'want';
  updateRestaurantVisitFields();
  els.restaurantReviewDisclosure.open = !state.editingRestaurantId && value === "visited";
  syncSegmentedPills(["captureIntent"]);
}

function restaurantSectionValue() {
  const checked = els.restaurantForm?.querySelector('input[name="restaurantSection"]:checked');
  return normalizeJournalSection(checked?.value ?? state.section);
}

function setRestaurantFormSection(section) {
  const normalized = normalizeJournalSection(section);
  const radio = els.restaurantForm?.querySelector(`input[name="restaurantSection"][value="${normalized}"]`);
  if (radio) radio.checked = true;
  syncRestaurantFormSectionUI();
  syncSegmentedPills(["captureSection", "captureIntent"]);
}

function syncRestaurantFormSectionUI() {
  const isOrderIn = restaurantSectionValue() === "order_in";
  const isEdit = Boolean(state.editingRestaurantId);
  if (els.restaurantLocationsSection) els.restaurantLocationsSection.hidden = isOrderIn;
  if (els.restaurantOrderChannelsSection) els.restaurantOrderChannelsSection.hidden = !isOrderIn;
  if (els.restaurantFastFoodRow) els.restaurantFastFoodRow.hidden = !isOrderIn;
  if (els.modalTitle) {
    els.modalTitle.textContent = isEdit
      ? (isOrderIn ? "Edit order-in place" : "Edit restaurant")
      : (isOrderIn ? "Add order-in place" : "Add restaurant");
  }
  if (els.nameInputLabel) els.nameInputLabel.textContent = isOrderIn ? "Place name" : "Restaurant name";
  if (els.nameInput) els.nameInput.placeholder = isOrderIn ? "Place name" : "Restaurant name";
  if (els.restaurantIntentLegend) els.restaurantIntentLegend.textContent = isOrderIn ? "Order status" : "Visit status";
  if (els.restaurantIntentWantLabel) els.restaurantIntentWantLabel.textContent = isOrderIn ? "Not ordered" : "Not visited";
  if (els.restaurantIntentBeenLabel) els.restaurantIntentBeenLabel.textContent = isOrderIn ? "Ordered" : "Visited";
  if (els.notesInput) {
    els.notesInput.placeholder = isOrderIn
      ? "Ordering tips for everyone: packaging, delivery speed, sauce on the side, or combos…"
      : "Useful details for everyone: seating, reservations, or what this place offers…";
  }
  if (els.saveRestaurantButton && !state.submitting.has("restaurant")) {
    els.saveRestaurantButton.textContent = isOrderIn ? "Save place" : "Save restaurant";
  }
  const heldNotice = document.querySelector("#restaurantHeldReview");
  if (heldNotice) {
    heldNotice.textContent = isOrderIn
      ? "Your rating and review are kept in this draft. Select Ordered to include them."
      : "Your rating and review are kept in this draft. Select Visited to include them.";
  }
}

const orderChannelRows = new Map();
let orderChannelSequence = 0;

function updateOrderChannelRowsUI() {
  const entries = [...orderChannelRows.values()];
  const hasMultiple = entries.length > 1;
  const firstHasValue = Boolean(entries[0]?.valueInput.value.trim());
  if (els.addOrderChannelButton) {
    els.addOrderChannelButton.hidden = !(firstHasValue || hasMultiple) || entries.length >= 10;
  }
  entries.forEach((entry, index) => {
    entry.removeButton.hidden = entries.length <= 1 && !entry.valueInput.value.trim();
    entry.removeButton.setAttribute("aria-label", `Remove ordering method ${index + 1}`);
    const showLabel = entry.kindSelect.value === "other" || Boolean(entry.labelInput.value.trim());
    entry.labelWrap.hidden = !showLabel;
  });
}

function resetOrderChannels() {
  orderChannelRows.clear();
  if (els.orderChannelsList) els.orderChannelsList.replaceChildren();
}

function addOrderChannelRow(entry = {}, { focus = false } = {}) {
  if (!els.orderChannelsList) return null;
  const seq = ++orderChannelSequence;
  const row = document.createElement("div");
  row.className = "order-channel-row";
  const initialKind = entry.kind ? String(entry.kind) : (entry.value ? detectOrderChannelKind(entry.value) : "auto");
  const defaultMeta = ORDER_CHANNEL_KINDS.find((item) => item.kind === initialKind);
  const initialCustomLabel = entry.label && defaultMeta && entry.label !== defaultMeta.defaultLabel
    ? entry.label
    : (initialKind === "other" ? (entry.label ?? "") : "");

  row.innerHTML = `
    <div class="order-channel-row-main">
      <label class="sr-only" for="orderChannelKind-${seq}">Ordering platform</label>
      <select class="order-channel-kind" id="orderChannelKind-${seq}" aria-label="Ordering platform">
        <option value="auto">Auto-detect</option>
        ${ORDER_CHANNEL_KINDS.map((item) => `<option value="${item.kind}">${escapeHtml(item.defaultLabel)}</option>`).join("")}
      </select>
      <label class="sr-only" for="orderChannelValue-${seq}">Ordering link or phone number</label>
      <input class="order-channel-value" id="orderChannelValue-${seq}" type="text" inputmode="url" maxlength="2048" placeholder="Paste link, @handle, or hotline" autocomplete="off" spellcheck="false" />
      <button type="button" class="icon-button ghost order-channel-remove" aria-label="Remove ordering method" hidden>
        <svg class="x-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><line x1="7" y1="7" x2="17" y2="17"/><line x1="17" y1="7" x2="7" y2="17"/></svg>
      </button>
    </div>
    <div class="order-channel-label-wrap" hidden>
      <label class="sr-only" for="orderChannelLabel-${seq}">Method label (optional)</label>
      <input class="order-channel-label" id="orderChannelLabel-${seq}" type="text" maxlength="60" placeholder="Custom label (optional, e.g. Maadi hotline)" autocomplete="off" />
    </div>
  `;

  const kindSelect = row.querySelector(".order-channel-kind");
  const valueInput = row.querySelector(".order-channel-value");
  const labelWrap = row.querySelector(".order-channel-label-wrap");
  const labelInput = row.querySelector(".order-channel-label");
  const removeButton = row.querySelector(".order-channel-remove");

  kindSelect.value = initialKind;
  valueInput.value = entry.value ?? "";
  labelInput.value = initialCustomLabel;
  let userPickedKind = Boolean(entry.kind && entry.kind !== "auto");

  const record = { row, kindSelect, valueInput, labelWrap, labelInput, removeButton };
  orderChannelRows.set(row, record);
  els.orderChannelsList.append(row);

  valueInput.addEventListener("input", () => {
    valueInput.setCustomValidity("");
    const raw = valueInput.value.trim();
    if (!userPickedKind) {
      kindSelect.value = raw ? detectOrderChannelKind(raw) : "auto";
    }
    updateOrderChannelRowsUI();
    saveRestaurantDraft();
  });
  kindSelect.addEventListener("change", () => {
    userPickedKind = kindSelect.value !== "auto";
    valueInput.setCustomValidity("");
    updateOrderChannelRowsUI();
    saveRestaurantDraft();
  });
  labelInput.addEventListener("input", () => {
    updateOrderChannelRowsUI();
    saveRestaurantDraft();
  });
  removeButton.addEventListener("click", () => {
    if (orderChannelRows.size <= 1) {
      kindSelect.value = "auto";
      valueInput.value = "";
      labelInput.value = "";
      userPickedKind = false;
      valueInput.setCustomValidity("");
      updateOrderChannelRowsUI();
      saveRestaurantDraft();
      valueInput.focus();
      return;
    }
    orderChannelRows.delete(row);
    row.remove();
    updateOrderChannelRowsUI();
    saveRestaurantDraft();
    els.addOrderChannelButton?.focus();
  });

  updateOrderChannelRowsUI();
  if (focus) valueInput.focus();
  return record;
}

function readOrderChannelRowsDraft() {
  return [...orderChannelRows.values()]
    .map(({ kindSelect, valueInput, labelInput }) => ({
      kind: kindSelect.value,
      label: labelInput.value.trim(),
      value: valueInput.value.trim()
    }))
    .filter((entry) => entry.value || entry.label);
}

function restaurantDraftPayload() {
  return {
    name: els.nameInput.value,
    journalSection: restaurantSectionValue(),
    isFastFood: Boolean(els.restaurantFastFood?.checked),
    orderChannels: readOrderChannelRowsDraft(),
    orderedBy: [...state.restaurantFormOrderedBy],
    location: getRestaurantOption(els.locationSelect, els.locationInput),
    cuisine: getRestaurantOption(els.cuisineSelect, els.cuisineInput),
    confirmedLookups: { location: lookupComboboxes.get(els.locationSelect)?.confirmedNewValue ?? "", cuisine: lookupComboboxes.get(els.cuisineSelect)?.confirmedNewValue ?? "" },
    playlists: [...state.restaurantFormPlaylists],
    price: els.priceInput.value,
    rating: els.ratingInput.value,
    ratingNotes: els.restaurantReviewInput.value,
    maps: els.mapsInput.value,
    additionalLocations: [...restaurantLocationRows.values()].map(readRestaurantLocationRow),
    notes: els.notesInput.value,
    visited: [...state.restaurantFormVisited],
    intent: restaurantIntentValue(),
    wantToGo: els.restaurantWantToGo.checked,
    moreOpen: isAccordionOpen(document.querySelector("#restaurantMoreDetails")),
    savedAt: Date.now(),
    savedRestaurantId: state.lastSavedRestaurantId
  };
}

function saveRestaurantDraft() {
  if (state.editingRestaurantId || !els.restaurantModal.open) return;
  const draft = restaurantDraftPayload();
  const hasContent = Boolean(
    draft.name.trim() ||
    draft.isFastFood ||
    draft.orderChannels.some((entry) => entry.value || entry.label) ||
    draft.location ||
    draft.cuisine ||
    draft.maps.trim() ||
    draft.additionalLocations.some(entry => entry.location || entry.maps) ||
    draft.notes.trim() ||
    draft.ratingNotes?.trim() ||
    (draft.rating && draft.rating !== "none") ||
    draft.visited.length ||
    draft.orderedBy.length ||
    draft.playlists.length ||
    draft.price
  );
  if (hasContent) sessionStorage.setItem(restaurantDraftKey(), JSON.stringify(draft));
  else sessionStorage.removeItem(restaurantDraftKey());
}

function clearRestaurantDraft() {
  sessionStorage.removeItem(restaurantDraftKey());
  hideDraftStatus(els.restaurantDraftStatus);
  els.discardRestaurantDraft.hidden = true;
}

function readRestaurantDraft() {
  try {
    const value = JSON.parse(sessionStorage.getItem(restaurantDraftKey()) ?? "null");
    return value && typeof value === "object" ? value : null;
  } catch {
    sessionStorage.removeItem(restaurantDraftKey());
    return null;
  }
}

let restaurantInvalidField = null;

function showRestaurantFieldError(field, message) {
  const summary = els.restaurantErrorSummary;
  field.closest("details")?.setAttribute("open", "");
  (field.closest(".icon-field-shell") ?? field).after(summary);
  restaurantInvalidField = field;
  const descriptions = new Set((field.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean));
  descriptions.add(summary.id);
  field.setAttribute("aria-describedby", [...descriptions].join(" "));
  field.setAttribute("aria-invalid", "true");
  summary.classList.add("restaurant-field-error");
  summary.textContent = message;
  summary.hidden = false;
  field.focus();
  summary.scrollIntoView({ block: "nearest" });
}

function showFormValidation(form, summary, fallbackMessage) {
  const firstInvalid = form.querySelector(":invalid");
  if (!firstInvalid) {
    summary.hidden = true;
    return true;
  }
  const message = formValidationCopy(firstInvalid, fallbackMessage);
  if (form === els.restaurantForm) {
    showRestaurantFieldError(firstInvalid, message);
    return false;
  }
  summary.innerHTML = `<strong>Check this field</strong><p>${escapeHtml(message)}</p>`;
  summary.hidden = false;
  summary.focus();
  firstInvalid.setAttribute("aria-invalid", "true");
  requestAnimationFrame(() => firstInvalid.focus({ preventScroll: false }));
  return false;
}

function clearFormValidation(form, summary) {
  if (form === els.restaurantForm && restaurantInvalidField) {
    const descriptions = (restaurantInvalidField.getAttribute("aria-describedby") ?? "")
      .split(/\s+/).filter(id => id && id !== summary.id);
    if (descriptions.length) restaurantInvalidField.setAttribute("aria-describedby", descriptions.join(" "));
    else restaurantInvalidField.removeAttribute("aria-describedby");
    restaurantInvalidField = null;
    summary.classList.remove("restaurant-field-error");
    els.restaurantEditorBody.prepend(summary);
  }
  summary.hidden = true;
  summary.innerHTML = "";
  form.querySelectorAll('[aria-invalid="true"]').forEach((field) => field.removeAttribute("aria-invalid"));
}

let mapsResolutionTimer = null;
let mapsResolutionController = null;
let restaurantLocationSequence = 0;
const additionalRestaurantLocations = document.querySelector("#additionalRestaurantLocations");
const addRestaurantLocation = document.querySelector("#addRestaurantLocation");
const firstRestaurantLocationHeading = document.querySelector("#firstRestaurantLocationHeading");
const restaurantPrimaryAreaLabel = document.querySelector("#restaurantPrimaryAreaLabel");

function readRestaurantLocationRow({ input, maps, lookup }) {
  return { location: input.value.trim(), maps: maps.value, confirmedLocation: lookup.confirmedNewValue };
}

function updateRestaurantLocationRows() {
  const hasAdditionalLocations = restaurantLocationRows.size > 0;
  firstRestaurantLocationHeading.hidden = !hasAdditionalLocations;
  restaurantPrimaryAreaLabel.textContent = hasAdditionalLocations ? "Area" : "Location";
  const primary = lookupComboboxes.get(els.locationSelect);
  if (primary) syncMobileLookupTrigger(primary);
  let number = 2;
  for (const [card, { remove, heading }] of restaurantLocationRows) {
    heading.textContent = `Location ${number}`;
    remove.setAttribute("aria-label", `Remove location ${number}`);
    card.setAttribute("aria-labelledby", heading.id);
    renderRestaurantLocationSummary(card);
    number += 1;
  }
}

function renderRestaurantLocationSummary(card) {
  const { input, maps, heading } = restaurantLocationRows.get(card);
  const area = input.value.trim();
  const hasLink = Boolean(maps.value.trim());
  card.querySelector("[data-location-summary]").textContent = area || (hasLink ? heading.textContent.replace("Location", "Maps link") : heading.textContent);
  card.querySelector("[data-location-link-note]").hidden = !area || !hasLink;
}

function removeRestaurantLocationRow(card) {
  if (card.contains(restaurantInvalidField)) clearFormValidation(els.restaurantForm, els.restaurantErrorSummary);
  const row = restaurantLocationRows.get(card);
  row.stopMapsCheck();
  closeLookupOptions(row.lookup, { immediate: true });
  row.listeners.abort();
  restaurantLocationRows.delete(card);
  card.remove();
  updateRestaurantLocationRows();
}

function resetAdditionalRestaurantLocations() {
  for (const card of restaurantLocationRows.keys()) removeRestaurantLocationRow(card);
}

function addRestaurantLocationRow(entry = {}, { expanded = true, reveal = false } = {}) {
  const card = document.querySelector("#restaurantLocationTemplate").content.firstElementChild.cloneNode(true);
  if (reveal) card.classList.add("restaurant-location-entry--added");
  const prefix = `restaurantLocation-${++restaurantLocationSequence}`;
  const input = card.querySelector("[data-location-input]");
  const maps = card.querySelector("[data-location-maps]");
  const heading = card.querySelector("[data-location-heading]");
  const editor = card.querySelector("details");
  editor.open = expanded;
  const remove = card.querySelector(".location-remove");
  const list = card.querySelector("[role='listbox']");
  const status = card.querySelector(".lookup-match-status");
  const mapsStatus = card.querySelector(".branch-maps-field .inline-status");
  const retry = card.querySelector(".maps-retry-action");
  heading.id = `${prefix}-title`;
  input.id = `${prefix}-area`;
  maps.id = `${prefix}-maps`;
  list.id = `${prefix}-options`;
  status.id = `${prefix}-match`;
  mapsStatus.id = `${prefix}-maps-status`;
  card.querySelector("[data-location-label]").htmlFor = input.id;
  card.querySelector("[data-maps-label]").htmlFor = maps.id;
  input.setAttribute("aria-controls", list.id);
  input.setAttribute("aria-describedby", status.id);
  maps.setAttribute("aria-describedby", mapsStatus.id);
  input.value = canonicalLookupValue(entry?.location, lookupCatalog("location"));
  maps.value = entry?.maps ?? "";
  additionalRestaurantLocations.append(card);

  const listeners = new AbortController();
  maps.addEventListener("focus", () => {
    if (phoneChoiceLayout.matches) followRestaurantMapsFieldViewport(maps, listeners.signal);
  }, { signal: listeners.signal });
  const lookup = initLookupCombobox(input, list, status, "location", listeners.signal);
  lookup.confirmedNewValue = entry?.confirmedLocation ?? "";
  updateLookupCombobox(input, "location", mergedLookupOptions("location"));
  let timer;
  let request;
  let checkedUrl = "";
  const stopMapsCheck = () => {
    clearTimeout(timer);
    request?.abort();
  };
  const checkMapsLink = async () => {
    const value = maps.value.trim();
    const parsed = parseGoogleMapsUrl(value);
    if (!parsed || parsed.source !== "google-short-link" || value === checkedUrl) return;
    checkedUrl = value;
    request = new AbortController();
    const { signal } = request;
    mapsStatus.textContent = "Expanding short link…";
    repositionRestaurantLookups();
    try {
      const result = await resolveParsedMapsLink(parsed, value, signal);
      if (signal.aborted) return;
      maps.value = result.finalUrl ?? value;
      checkedUrl = maps.value.trim();
      mapsStatus.textContent = "";
      saveRestaurantDraft();
    } catch {
      if (signal.aborted) return;
      mapsStatus.textContent = "Couldn’t expand the short link. You can still save it.";
      retry.hidden = false;
    } finally {
      if (!signal.aborted) repositionRestaurantLookups();
    }
  };
  maps.addEventListener("input", () => {
    stopMapsCheck();
    checkedUrl = "";
    retry.hidden = true;
    mapsStatus.textContent = "";
    maps.setCustomValidity("");
    timer = setTimeout(checkMapsLink, 500);
  });
  card.addEventListener("input", () => renderRestaurantLocationSummary(card));
  maps.addEventListener("blur", () => {
    clearTimeout(timer);
    if (timer !== undefined) void checkMapsLink();
  });
  retry.addEventListener("click", () => {
    retry.hidden = true;
    checkedUrl = "";
    void checkMapsLink();
  });
  remove.addEventListener("click", () => {
    removeRestaurantLocationRow(card);
    addRestaurantLocation.focus();
    addRestaurantLocation.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const row = { input, maps, lookup, heading, remove, listeners, stopMapsCheck };
  restaurantLocationRows.set(card, row);
  updateRestaurantLocationRows();
  return card;
}

function restaurantFieldScrollDistance(field, inset = 0) {
  const viewport = window.visualViewport;
  const viewportTop = viewport?.offsetTop ?? 0;
  const scrollport = els.restaurantEditorBody.getBoundingClientRect();
  const bounds = field.getBoundingClientRect();
  const top = Math.max(scrollport.top, viewportTop) + inset;
  const bottom = Math.min(scrollport.bottom, viewportTop + (viewport?.height ?? window.innerHeight)) - inset;
  const label = field.matches("[data-location-maps]") && field.labels[0];
  const fieldTop = label ? label.getBoundingClientRect().top : bounds.top;
  if (fieldTop < top || bounds.bottom - fieldTop > bottom - top) return fieldTop - top;
  return Math.max(0, bounds.bottom - bottom);
}

function followRestaurantMapsFieldViewport(field, rowSignal) {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const editor = els.restaurantEditorBody;
  const listeners = new AbortController();
  const { signal } = listeners;
  let timer;
  const stop = () => {
    clearTimeout(timer);
    listeners.abort();
    editor.style.removeProperty("--restaurant-keyboard-overlap");
  };
  const reposition = () => {
    clearTimeout(timer);
    // Keyboard opening can emit several viewport changes before the final position.
    timer = setTimeout(() => {
      if (!phoneChoiceLayout.matches || !els.restaurantModal.open || document.activeElement !== field) return stop();
      const bottom = viewport.offsetTop + viewport.height;
      const overlap = Math.max(0, editor.getBoundingClientRect().bottom - bottom);
      editor.style.setProperty("--restaurant-keyboard-overlap", `${overlap}px`);
      const distance = restaurantFieldScrollDistance(field, 20);
      if (distance) editor.scrollBy({ top: distance, behavior: prefersReducedMotion() ? "instant" : "smooth" });
    }, 80);
  };
  viewport.addEventListener("resize", reposition, { signal });
  viewport.addEventListener("scroll", reposition, { signal });
  field.addEventListener("blur", stop, { signal });
  rowSignal.addEventListener("abort", stop, { signal });
  reposition();
}

function updatePrimaryMapsKeepingBranchInView(update) {
  const field = document.activeElement;
  const branch = field?.closest(".restaurant-location-entry");
  const target = field?.matches(".restaurant-location-editor[open] > summary") ? branch : field;
  const inView = branch && !restaurantFieldScrollDistance(target);
  const entering = !inView && branch?.getAnimations().length > 0;
  update();
  // Status and preview changes above a branch can push its focused control out of view.
  if (inView || entering) {
    const distance = restaurantFieldScrollDistance(target, 12);
    if (distance) els.restaurantEditorBody.scrollBy({ top: distance, behavior: inView ? "instant" : "smooth" });
  }
}

addRestaurantLocation.addEventListener("pointerdown", (event) => {
  // Keep the button in place until the click moves focus and starts link checking.
  if (event.pointerType === "mouse" && document.activeElement?.matches("#mapsInput, [data-location-maps]")) {
    event.preventDefault();
  }
});
addRestaurantLocation.addEventListener("click", (event) => {
  const reveal = event.detail > 0 && !prefersReducedMotion();
  const card = addRestaurantLocationRow({}, { reveal });
  card.querySelector("summary").focus({ preventScroll: true });
  const distance = restaurantFieldScrollDistance(card, 12);
  if (distance) {
    els.restaurantEditorBody.scrollBy({ top: distance, behavior: reveal ? "smooth" : "instant" });
  }
});
document.querySelector("#removeFirstRestaurantLocation").addEventListener("click", () => {
  const [card, row] = restaurantLocationRows.entries().next().value;
  const next = readRestaurantLocationRow(row);
  setRestaurantOption(els.locationSelect, els.locationInput, "location", next.location);
  lookupComboboxes.get(els.locationSelect).confirmedNewValue = next.confirmedLocation;
  els.mapsInput.value = next.maps;
  resetMapsResolution();
  scheduleMapsResolution();
  removeRestaurantLocationRow(card);
  addRestaurantLocation.focus();
  scheduleRestaurantDuplicateCheck();
  addRestaurantLocation.dispatchEvent(new Event("input", { bubbles: true }));
});

function repositionRestaurantLookups() {
  requestAnimationFrame(() => {
    const additionalInputs = [...restaurantLocationRows.values()].map(row => row.input);
    for (const input of [els.locationSelect, els.cuisineSelect, ...additionalInputs]) {
      const controller = lookupComboboxes.get(input);
      if (controller && input.getAttribute('aria-expanded') === 'true') positionLookupOptions(controller);
    }
  });
}

function cancelMapsResolution() {
  clearTimeout(mapsResolutionTimer);
  mapsResolutionTimer = null;
  mapsResolutionController?.abort();
  mapsResolutionController = null;
  state.mapsResolutionRequest += 1;
  state.mapsResolutionValue = "";
  state.mapsResolution = null;
}

function resetMapsResolution() {
  cancelMapsResolution();
  els.mapsResolvePreview.hidden = true;
  els.mapsResolvePreview.innerHTML = "";
  els.mapsResolveStatus.textContent = "";
  els.retryMapsButton.hidden = true;
  repositionRestaurantLookups();
}

function scheduleMapsResolution({ immediate = false } = {}) {
  const value = els.mapsInput.value.trim();
  if (value === state.mapsResolutionValue) return;
  resetMapsResolution();
  const parsed = value ? parseGoogleMapsUrl(value) : null;
  // Only expand Google short links silently for map-pin coordinates; full URLs need no extra UI.
  if (!parsed || parsed.source !== "google-short-link") return;
  mapsResolutionTimer = setTimeout(() => {
    if (els.restaurantModal.open && !els.restaurantEditorBody.hidden) void resolveMapsLink();
  }, immediate ? 0 : 500);
}

async function resolveMapsLink() {
  const value = els.mapsInput.value.trim();
  const direct = parseGoogleMapsUrl(value);
  if (!direct || direct.source !== "google-short-link") {
    resetMapsResolution();
    return;
  }
  updatePrimaryMapsKeepingBranchInView(() => {
    resetMapsResolution();
    els.mapsResolveStatus.textContent = "Expanding short link…";
  });
  const request = state.mapsResolutionRequest;
  state.mapsResolutionValue = value;
  mapsResolutionController = new AbortController();
  try {
    const result = await resolveParsedMapsLink(direct, value, mapsResolutionController.signal);
    if (request !== state.mapsResolutionRequest) return;
    state.mapsResolution = result;
    els.mapsInput.value = result.finalUrl ?? value;
    state.mapsResolutionValue = els.mapsInput.value.trim();
    updatePrimaryMapsKeepingBranchInView(() => {
      els.mapsResolveStatus.textContent = "";
      els.mapsResolvePreview.hidden = true;
      els.mapsResolvePreview.innerHTML = "";
    });
    saveRestaurantDraft();
  } catch (error) {
    if (request !== state.mapsResolutionRequest) return;
    updatePrimaryMapsKeepingBranchInView(() => {
      els.mapsResolveStatus.textContent = `${error.message} Your link is still in the form. Save now or retry the link.`;
      els.retryMapsButton.hidden = false;
    });
  } finally {
    if (request === state.mapsResolutionRequest) {
      mapsResolutionController = null;
      repositionRestaurantLookups();
    }
  }
}

async function resolveParsedMapsLink(parsed, value, signal) {
  if (parsed.source !== "google-short-link") return parsed;
  const response = await fetch("/api/maps/resolve", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: value }),
    signal
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "This link could not be resolved.");
  return body;
}

function openRestaurantModal(id = null, options = {}) {
  if (!requireEditor()) return;
  if (!id) {
    const savedId = readRestaurantDraft()?.savedRestaurantId;
    if (savedId && restaurantById(savedId)) id = savedId;
  }
  const requestedRestaurant = id ? restaurantById(id) : null;
  if (requestedRestaurant && !canManageRestaurant(requestedRestaurant)) {
    showToast("You can edit only restaurants you added.");
    return;
  }
  prepareOverlayOpen(els.restaurantModal);
  const addButtonBounds = options.addButton?.getBoundingClientRect();
  clearFabSheetMotion(els.restaurantModal);
  restaurantGuide.reset();
  const photoOwner = id || 'new';
  if (restaurantQueueOwner !== photoOwner) releasePhotoQueue(restaurantPhotoQueue);
  restaurantQueueOwner = photoOwner;
  renderQueuedPhotos(restaurantPhotoQueue, document.querySelector('#restaurantCapturePreview'));
  updatePhotoUploadProgress(document.querySelector('#restaurantUploadProgress'));

  const restaurant = state.data.find((item) => item.id === id);
  state.editingRestaurantId = id;
  state.lastSavedRestaurantId = null;
  els.restaurantEditorBody.hidden = false;
  els.restaurantModalActions.hidden = false;
  clearFormValidation(els.restaurantForm, els.restaurantErrorSummary);
  resetMapsResolution();

  const draft = !restaurant ? readRestaurantDraft() : null;
  const initial = draft ?? {};
  const initialSection = restaurant
    ? restaurantSection(restaurant)
    : normalizeJournalSection(options.section ?? initial.journalSection ?? state.section);
  els.modalEyebrow.textContent = restaurant ? "Edit place" : "New place";
  els.modalTitle.textContent = restaurant
    ? (initialSection === "order_in" ? "Edit order-in place" : "Edit restaurant")
    : (initialSection === "order_in" ? "Add order-in place" : "Add restaurant");
  els.nameInput.value = restaurant
    ? restaurant.name ?? ""
    : initial.name || options.name || "";
  syncRestaurantLiveCover();
  if (els.restaurantFastFood) {
    els.restaurantFastFood.checked = restaurant ? restaurantIsFastFood(restaurant) : Boolean(initial.isFastFood);
  }
  resetOrderChannels();
  const existingChannels = restaurant
    ? restaurantOrderChannels(restaurant)
    : Array.isArray(initial.orderChannels) ? initial.orderChannels : [];
  if (existingChannels.length) {
    existingChannels.forEach((channel) => addOrderChannelRow(channel));
  } else {
    addOrderChannelRow();
  }
  setRestaurantFormSection(initialSection);
  setRestaurantOption(
    els.locationSelect,
    els.locationInput,
    "location",
    restaurant?.location ?? initial.location ?? ""
  );
  setRestaurantOption(
    els.cuisineSelect,
    els.cuisineInput,
    "cuisine",
    restaurant?.cuisine ?? initial.cuisine ?? ""
  );
  for (const [key, input] of [['location', els.locationSelect], ['cuisine', els.cuisineSelect]]) {
    const controller = lookupComboboxes.get(input);
    if (controller && initial.confirmedLookups?.[key] === lookupKey(input.value)) {
      controller.confirmedNewValue = initial.confirmedLookups[key];
      renderLookupCombobox(controller, { open: false });
    }
  }
  const activeFilterPlaylist = activePlaylistFilterValue();
  const defaultPlaylists = restaurant
    ? restaurant.playlists ?? []
    : initial.playlists ?? (activeFilterPlaylist ? [activeFilterPlaylist] : []);
  els.playlistInput.value = defaultPlaylists.join(", ");
  renderPlaylistPicker(els.playlistPicker, defaultPlaylists, els.playlistInput);
  setRestaurantPrice(restaurant?.price ?? initial.price ?? "");
  setRatingValue(
    restaurant
      ? myRatingFor(restaurant)
      : initial.rating && initial.rating !== "none"
        ? Number(initial.rating)
        : null
  );
  els.restaurantReviewInput.value = restaurant
    ? myRestaurantRatingEntry(restaurant)?.notes ?? ""
    : initial.ratingNotes ?? "";
  els.mapsInput.value = restaurant
    ? restaurant.maps ?? ""
    : initial.maps || options.maps || "";
  resetAdditionalRestaurantLocations();
  const locationEntries = restaurant?.additionalLocations ?? initial.additionalLocations;
  for (const entry of Array.isArray(locationEntries) ? locationEntries : []) addRestaurantLocationRow(entry, { expanded: !restaurant });
  els.notesInput.value = restaurant?.notes ?? initial.notes ?? "";
  // Earlier typed names are retained verbatim, never parsed or linked to accounts.
  const visited = restaurant?.visited ?? initial.visited ?? [];
  state.restaurantFormVisited = Array.isArray(visited) ? [...visited] : [];
  const orderedBy = restaurant ? restaurantOrderedBy(restaurant) : (Array.isArray(initial.orderedBy) ? initial.orderedBy : []);
  state.restaurantFormOrderedBy = [...orderedBy];

  state.restaurantBookmarkTouched = Boolean(draft) || Boolean(restaurant);
  els.restaurantIntentFieldset.hidden = Boolean(restaurant);
  setRestaurantIntent(initial.intent ?? "want", { resetWantToGo: !draft });
  els.restaurantWantToGo.checked = restaurant
    ? isWantToGo(restaurant)
    : draft
      ? Boolean(initial.wantToGo)
      : restaurantIntentValue() === "want";
  els.restaurantWantToGo.closest("label").hidden = Boolean(restaurant);
  setAccordionOpen(document.querySelector("#restaurantMoreDetails"), Boolean(initial.moreOpen || initial.planOpen || initial.visitOpen));
  els.restaurantDangerDetails.hidden = !restaurant;
  els.discardRestaurantDraft.hidden = Boolean(restaurant) || !draft;
  if (draft) {
    showDraftStatus(
      els.restaurantDraftStatus,
      "Draft restored",
      "Your unsaved entries are back. Checking this device for selected photos…"
    );
  } else {
    hideDraftStatus(els.restaurantDraftStatus);
  }

  duplicateWarningSignature = "";
  els.restaurantDuplicateOverride.checked = false;
  setFormPending(els.restaurantForm, false, "");
  syncRestaurantFormSectionUI();
  renderRestaurantDuplicateWarning();
  els.restaurantModal.showModal();
  els.restaurantEditorBody.scrollTop = 0;
  // Sync segmented thumbs before starting the FAB entry animation to avoid extra style recalcs.
  syncSegmentedPills(["captureSection", "captureIntent"], { immediate: true });
  // Measure the settled layout once. The entry transform never moves the form's hit targets.
  startFabSheetOpen(els.restaurantModal, addButtonBounds, options.addButton);
  if (!restaurant && initialSection === "dine_in" && els.mapsInput.value) scheduleMapsResolution();
  if (options.focusOrderChannels) {
    requestAnimationFrame(() => {
      const firstChannel = els.orderChannelsList?.querySelector(".order-channel-value");
      firstChannel?.scrollIntoView({ block: "center" });
      firstChannel?.focus({ preventScroll: true });
    });
  }
  void hydrateQueuedPhotos(
    restaurantPhotoQueue,
    document.querySelector('#restaurantCapturePreview'),
    { kind: 'restaurant', restaurantId: id ?? '' },
    { ownerMatches: () => restaurantQueueOwner === photoOwner }
  ).then((restored) => {
    if (restaurantQueueOwner !== photoOwner) return;
    if (restored) {
      showDraftStatus(
        els.restaurantDraftStatus,
        "Draft restored",
        `${restored} selected photo${restored === 1 ? '' : 's'} restored from this device.`
      );
    } else if (draft) {
      showDraftStatus(
        els.restaurantDraftStatus,
        "Draft restored",
        "Your unsaved entries are back in the form."
      );
    }
  });
  if (window.innerWidth > 680) requestAnimationFrame(() => {
    if (els.restaurantModal.open) els.nameInput.focus({ preventScroll: true });
  });
}

function closeRestaurantModal({ clearDraft = false, returnToAddButton = false, swipeOffset = 0 } = {}) {
  if (!els.restaurantModal.open) return false;
  const returningToAddButton = canReturnFabSheet(els.restaurantModal, {
    returnToTrigger: returnToAddButton,
    phoneLayout: phoneChoiceLayout.matches,
    reducedMotion: prefersReducedMotion()
  });
  if (swipeOffset && !returningToAddButton) return false;
  captureChoiceSheet.close();
  if (!clearDraft && !state.editingRestaurantId) {
    saveRestaurantDraft();
  }
  if (clearDraft) clearRestaurantDraft();
  clearTimeout(duplicateWarningTimer);
  duplicateWarningSignature = "";
  state.restaurantDuplicateMatches = [];
  cancelMapsResolution();
  dirtyForms.delete(els.restaurantForm);
  state.editingRestaurantId = null;
  if (returningToAddButton) {
    prepareFabSheetClose(els.restaurantModal, { swipeOffset });
  }
  els.restaurantModal.close();
  afterOverlayExit(els.restaurantModal, () => {
    clearFabSheetMotion(els.restaurantModal);
    els.restaurantForm.reset();
    els.restaurantDuplicateWarning.hidden = true;
    els.restaurantDuplicateList.replaceChildren();
    els.restaurantDuplicateOverride.checked = false;
    clearFormValidation(els.restaurantForm, els.restaurantErrorSummary);
    resetMapsResolution();
    resetAdditionalRestaurantLocations();
    resetOrderChannels();
    setFormPending(els.restaurantForm, false, "");
  });
  return true;
}

async function saveRestaurant(event) {
  event.preventDefault();
  clearFormValidation(els.restaurantForm, els.restaurantErrorSummary);
  const name = els.nameInput.value.trim();
  if (!name) {
    showRestaurantFieldError(els.nameInput, "Enter the restaurant name.");
    return;
  }
  const selectedSection = restaurantSectionValue();
  const isOrderIn = selectedSection === "order_in";
  for (const { maps } of restaurantLocationRows.values()) {
    maps.setCustomValidity(!isOrderIn && maps.value.trim() && !safeMapsLink(maps.value) ? "Enter a link starting with https://." : "");
  }
  const validatedChannels = [];
  for (const { kindSelect, valueInput, labelInput } of orderChannelRows.values()) {
    const check = validateOrderChannelInput({
      kind: kindSelect.value,
      label: labelInput.value,
      value: valueInput.value
    });
    if (isOrderIn && !check.empty && !check.valid) {
      valueInput.setCustomValidity(check.error);
    } else {
      valueInput.setCustomValidity("");
      if (check.channel) validatedChannels.push(check.channel);
    }
  }
  if (!showFormValidation(els.restaurantForm, els.restaurantErrorSummary, isOrderIn ? "Place name is required." : "Restaurant name is required.")) return;
  const existing = state.data.find((item) => item.id === (state.editingRestaurantId || state.lastSavedRestaurantId));
  if (existing && !canManageRestaurant(existing)) {
    showToast("You can edit only restaurants you added.");
    closeRestaurantModal();
    return;
  }
  const lookupChoices = [
    isOrderIn ? { valid: true, value: getRestaurantOption(els.locationSelect, els.locationInput), entry: null } : resolveLookupValue(els.locationSelect, { requireDecision: true }),
    resolveLookupValue(els.cuisineSelect, { requireDecision: true }),
    ...(isOrderIn ? [] : [...restaurantLocationRows.values()].map(({ input }) => resolveLookupValue(input, { requireDecision: true })))
  ];
  const unresolvedLookup = lookupChoices.find((choice) => !choice.valid);
  if (unresolvedLookup) {
    const { controller } = unresolvedLookup;
    controller.input.closest(".restaurant-location-editor")?.setAttribute("open", "");
    controller.input.setAttribute("aria-invalid", "true");
    controller.phoneTrigger.setAttribute("aria-invalid", "true");
    els.restaurantErrorSummary.textContent = `${unresolvedLookup.suggestion ? `Choose ${unresolvedLookup.suggestion}, or ` : "Please "}confirm that “${unresolvedLookup.value}” is a new ${lookupLabel(unresolvedLookup.controller.key)}.`;
    els.restaurantErrorSummary.hidden = false;
    if (openMobileLookup(controller, { reviewValue: true })) return;
    requestAnimationFrame(() => {
      controller.status.querySelector("[data-lookup-use], [data-lookup-confirm]")?.focus();
    });
    return;
  }
  els.locationSelect.removeAttribute("aria-invalid");
  els.cuisineSelect.removeAttribute("aria-invalid");
  const ratingValue = els.ratingInput.value === "none" ? null : Number(els.ratingInput.value);
  const ratingNotes = els.restaurantReviewInput.value.trim();
  if (!existing && restaurantIntentValue() !== 'visited' && (ratingValue !== null || ratingNotes)) {
    els.restaurantErrorSummary.textContent = isOrderIn
      ? 'Your rating and review are still in this draft. Select Ordered to save them, or clear them before saving as Not ordered.'
      : 'Your rating and review are still in this draft. Select Visited to save them, or clear them before saving as Not visited.';
    els.restaurantErrorSummary.hidden = false;
    updateRestaurantVisitFields();
    els.restaurantForm.querySelector('input[name="restaurantIntent"][value="visited"]').focus();
    return;
  }
  if (ratingValue === null && ratingNotes) {
    showRestaurantFieldError(els.ratingStarsRow, "Choose a rating for your review, or clear the review text.");
    return;
  }
  const wantToGo = !existing && els.restaurantWantToGo.checked;
  const visited = [...(existing?.visited ?? state.restaurantFormVisited)];
  const orderedBy = [...(existing ? restaurantOrderedBy(existing) : state.restaurantFormOrderedBy)];
  if (!existing && restaurantIntentValue() === "visited") {
    const actor = currentRaterIdentity().name || (isOrderIn ? "Ordered" : "Visited");
    if (isOrderIn) {
      if (!orderedBy.some((entry) => String(entry).toLowerCase() === actor.toLowerCase())) orderedBy.push(actor);
    } else if (!visited.some((entry) => String(entry).toLowerCase() === actor.toLowerCase())) {
      visited.push(actor);
    }
  }
  const orderChannels = normalizeOrderChannels(validatedChannels);
  const previousSection = existing ? restaurantSection(existing) : selectedSection;
  const movedSection = Boolean(existing && previousSection !== selectedSection);
  const payload = {
    name,
    journalSection: selectedSection,
    isFastFood: isOrderIn ? Boolean(els.restaurantFastFood?.checked) : Boolean(existing?.isFastFood ?? false),
    orderChannels: isOrderIn ? orderChannels : restaurantOrderChannels(existing),
    orderedBy,
    location: lookupChoices[0].value,
    cuisine: lookupChoices[1].value,
    locationId: lookupChoices[0].entry?.id ?? (lookupChoices[0].value ? `local:location:${lookupKey(lookupChoices[0].value)}` : null),
    cuisineId: lookupChoices[1].entry?.id ?? (lookupChoices[1].value ? `local:cuisine:${lookupKey(lookupChoices[1].value)}` : null),
    playlists: [...state.restaurantFormPlaylists],
    price: els.priceInput.value,
    maps: normalizeUrl(els.mapsInput.value),
    notes: els.notesInput.value.trim(),
    visited,
    updatedAt: Date.now()
  };
  const branches = isOrderIn
    ? (existing?.additionalLocations ?? [])
    : additionalLocations([...restaurantLocationRows.values()].map(({ maps }, index) => ({
        location: lookupChoices[index + 2].value,
        maps: safeMapsLink(normalizeUrl(maps.value))
      })));
  if (!isOrderIn && !payload.location && !payload.maps && branches.length) {
    const first = branches.shift();
    Object.assign(payload, first, { locationId: exactLookupEntry(first.location, lookupCatalog("location"))?.id ?? null });
  }
  if (branches.length || existing?.additionalLocations?.length) payload.additionalLocations = branches;
  for (const row of restaurantLocationRows.values()) row.stopMapsCheck();

  let restaurantSaved = false;
  let savedToCloud = false;
  try {
    await withSubmission("restaurant", els.restaurantForm, async () => {
      const savedDraftId = state.lastSavedRestaurantId ?? readRestaurantDraft()?.savedRestaurantId;
      const duplicateMatches = await authoritativeRestaurantDuplicateMatches(payload, existing?.id ?? savedDraftId);
      renderRestaurantDuplicateWarning(duplicateMatches);
      if (duplicateMatches.length && !els.restaurantDuplicateOverride.checked) {
        els.restaurantDuplicateWarning.focus();
        throw new Error("Review the possible duplicate below, then open the existing place or confirm that this is separate.");
      }

      let savedOnlyOnDevice = false;
      const canAttemptCloudSave = Boolean(
        canUseSupabase &&
        client &&
        state.session &&
        state.canEdit &&
        navigator.onLine
      );
      if (canAttemptCloudSave) {
        const stableRestaurantId = existing?.id ?? savedDraftId ?? crypto.randomUUID();
        const reliableOperation = queueReliableSave({
          kind: "restaurant",
          entityId: stableRestaurantId,
          create: !existing || existing.pendingSyncMode === "create",
          payload: restaurantToRow(payload),
          rating: ratingValue,
          ratingNotes,
          wantToGo
        });
        state.lastSavedRestaurantId = stableRestaurantId;
        saveRestaurantDraft();
        const id = await executeReliableSave(reliableOperation);
        acknowledgeReliableSave(reliableOperation);
        state.selectedId = id;
        state.lastSavedRestaurantId = id;
        const cachedAfterSave = state.data.find((restaurant) => restaurant.id === id);
        if (cachedAfterSave) {
          Object.assign(cachedAfterSave, payload);
          applyMyRatingLocal(cachedAfterSave, ratingValue, ratingNotes);
          saveLocalData();
        } else {
          const cachedRestaurant = {
            id,
            userId: state.session?.user?.id ?? "",
            ...payload,
            ratings: [],
            photos: [],
            dishes: [],
            wantToGo,
            wantToGoCount: wantToGo ? 1 : 0
          };
          applyMyRatingLocal(cachedRestaurant, ratingValue, ratingNotes);
          state.data.unshift(cachedRestaurant);
          saveLocalData();
        }
        restaurantSaved = true;
        savedToCloud = true;
      } else if (existing) {
        const previous = structuredClone(existing);
        Object.assign(existing, payload, canUseSupabase ? {
          pendingSync: true,
          pendingSyncMode: existing.pendingSyncMode === "create" ? "create" : "edit"
        } : {});
        applyMyRatingLocal(existing, ratingValue, ratingNotes);
        queueReliableSave({
          kind: "restaurant",
          entityId: existing.id,
          create: existing.pendingSyncMode === "create",
          payload: restaurantToRow(payload),
          rating: ratingValue,
          ratingNotes,
          wantToGo: existing.wantToGo ?? false
        });
        if (!saveLocalData() && !canUseSupabase) {
          state.data[state.data.indexOf(existing)] = previous;
          throw new Error("Couldn’t save changes. Free some device storage and retry.");
        }
        state.lastSavedRestaurantId = existing.id;
        savedOnlyOnDevice = canUseSupabase;
        restaurantSaved = true;
      } else {
        const restaurant = {
          id: crypto.randomUUID(),
          userId: state.session?.user?.id ?? "",
          ...payload,
          ratings: [],
          photos: [],
          dishes: [],
          wantToGo,
          wantToGoCount: wantToGo ? 1 : 0,
          ...(canUseSupabase ? { pendingSync: true, pendingSyncMode: "create" } : {})
        };
        applyMyRatingLocal(restaurant, ratingValue, ratingNotes);
        queueReliableSave({
          kind: "restaurant",
          entityId: restaurant.id,
          create: true,
          payload: restaurantToRow(payload),
          rating: ratingValue,
          ratingNotes,
          wantToGo
        });
        state.data.unshift(restaurant);
        if (!saveLocalData() && !canUseSupabase) {
          state.data.shift();
          throw new Error("Free some device storage and retry. Your entry is still here.");
        }
        state.selectedId = restaurant.id;
        state.lastSavedRestaurantId = restaurant.id;
        recordLocalActivity("create", "restaurant", restaurant.id, { intent: restaurantIntentValue(), wantToGo });
        savedOnlyOnDevice = canUseSupabase;
        restaurantSaved = true;
      }

      void registerLookupValues(payload.location, payload.cuisine, payload.playlists).catch((lookupError) => {
        console.warn("Place saved, but lookup choices could not refresh", lookupError.message);
      });
      if (existing && !canAttemptCloudSave) recordLocalActivity("edit", "restaurant", existing.id);
      const savedRestaurant = restaurantById(state.lastSavedRestaurantId);
      const queuedPhotos = await queueSavedPhotosInBackground(restaurantPhotoQueue, savedRestaurant);
      renderQueuedPhotos(restaurantPhotoQueue, document.querySelector('#restaurantCapturePreview'));
      clearRestaurantDraft();
      if (state.section !== selectedSection) {
        state.section = selectedSection;
        if (selectedSection === "order_in") {
          state.activeSurface = "places";
          state.panelView = "list";
        }
        syncPrimaryNavUI();
        saveFilterPrefs();
      }
      if (existing) {
        render();
        closeRestaurantModal({ clearDraft: true });
        const movedLabel = movedSection ? `Moved to ${journalSectionLabel(selectedSection)}` : "Place updated";
        showToast(queuedPhotos ? `${movedLabel}. Uploading ${queuedPhotos} photo${queuedPhotos === 1 ? '' : 's'}…` : movedLabel);
      } else {
        closeRestaurantModal({ clearDraft: true });
        const createdId = savedRestaurant?.id ?? state.lastSavedRestaurantId;
        if (createdId) {
          pendingRestaurantOpen = null;
          detailRecentlyClosedUntil = 0;
          setDetailCloseCommitted(false);
          mobileListScrollY = window.scrollY;
          state.selectedId = createdId;
          // A new place opens on Dishes so its first dish is one tap away.
          chooseDetailSection(detailSectionState(), "dishes");
          state.activeSurface = "places";
          state.panelView = "list";
          if (window.innerWidth <= 980) {
            if (!state.mobileDetailOpen) writeBrowseHistory({ push: false });
            state.mobileDetailOpen = true;
            updatePlaceUrl(createdId);
            queueDetailOpenAnimation();
          } else {
            if (state.desktopLayout === "grid") state.desktopDetailOpen = true;
            updatePlaceUrl(createdId);
          }
        }
        const openIntent = detailNavigation.current();
        render();
        if (createdId && window.innerWidth <= 980) {
          requestAnimationFrame(detailNavigation.guard(openIntent, () => {
            window.scrollTo({ top: mobileListScrollY, behavior: "auto" });
            playDetailOpenAnimation();
            els.detailPanel.focus({ preventScroll: true });
          }));
        }
        const placeLabel = savedRestaurant?.name ? `Added ${savedRestaurant.name}` : "Place added";
        if (savedOnlyOnDevice) {
          showToast(queuedPhotos
            ? `Saved on this device. Uploading ${queuedPhotos} photo${queuedPhotos === 1 ? '' : 's'}…`
            : "Saved on this device — will sync when online");
        } else if (queuedPhotos) {
          showToast(`${placeLabel}. Uploading ${queuedPhotos} photo${queuedPhotos === 1 ? '' : 's'}…`);
        } else {
          showToast(placeLabel);
        }
      }
      if (savedToCloud) void loadRemoteData({ reason: "restaurant-save" });
    });
  } catch (error) {
    console.error("Restaurant save failed", error);
    saveRestaurantDraft();
    if (restaurantSaved && state.lastSavedRestaurantId && restaurantPhotoQueue.length) {
      restaurantQueueOwner = state.lastSavedRestaurantId;
      sessionStorage.setItem(restaurantDraftKey(), JSON.stringify({ ...restaurantDraftPayload(), savedRestaurantId:state.lastSavedRestaurantId }));
    }
    if (restaurantSaved && restaurantPhotoQueue.length) {
      const photoLabel = restaurantPhotoQueue.length === 1 ? "photo" : "photos";
      const recovery = restaurantPhotoQueue.some((photo) => photo.persisted === false)
        ? 'Keep this form open until Retry succeeds; this device has no recovery copy.'
        : 'Your selection is still on this device.';
      els.restaurantErrorSummary.innerHTML = `<strong>Place saved</strong><p>${escapeHtml(error.message)} ${recovery} Tap Retry ${photoLabel}.</p>`;
      els.saveRestaurantButton.textContent = `Retry ${photoLabel}`;
      setFormPending(els.restaurantForm, false, `Place saved. ${photoLabel === "photo" ? "Photo is" : "Photos are"} waiting to upload.`);
    } else if (error.parentSaved) {
      els.restaurantErrorSummary.innerHTML = `<strong>Place saved; review waiting</strong><p>${escapeHtml(error.message)} Your review is kept on this device and will retry when connected.${restaurantPhotoQueue.length ? " Selected photos remain in this form." : ""}</p>`;
    } else {
      setFormPending(els.restaurantForm, false);
      els.restaurantErrorSummary.innerHTML = `<strong>Could not save this place</strong><p>${escapeHtml(error.message)}</p>`;
    }
    els.restaurantErrorSummary.hidden = false;
  }
}

async function deleteRestaurant() {
  if (!state.editingRestaurantId) return;
  const restaurant = state.data.find((item) => item.id === state.editingRestaurantId);
  if (!restaurant) return;
  if (!(await confirmAction({
    title: "Move restaurant to Trash",
    message: `Move "${restaurant.name}" and its dishes, photos, and reviews to Trash? Nothing will be permanently deleted.`,
    confirmLabel: "Move to Trash"
  }))) return;

  try {
    if (state.remoteReady) {
      const { error } = await client
        .from("restaurants")
        .update({ deleted_at: new Date().toISOString(), deleted_by: editorEmail() })
        .eq("id", state.editingRestaurantId)
        .is("deleted_at", null);
      if (error) throw error;
      closeRestaurantModal();
      await loadRemoteData();
      showToast("Place moved to Trash");
      return;
    }

    Object.assign(restaurant, trashRecord(restaurant, currentRaterIdentity().email));
    recordLocalActivity("trash", "restaurant", restaurant.id);
    const closeGridPlace = state.desktopDetailOpen && state.selectedId === restaurant.id;
    if (!closeGridPlace) state.selectedId = activeSectionRestaurants()[0]?.id ?? null;
    saveLocalData();
    closeRestaurantModal();
    if (closeGridPlace) closeDesktopDetail();
    else render();
    showToast("Place moved to Trash");
  } catch (error) {
    showToast(`Could not move place to Trash: ${error.message}`);
  }
}

function dishDraftKey() {
  return captureDraftKey(`${DISH_DRAFT_PREFIX}${state.dishEditorContext?.restaurantId ?? "unknown"}`);
}

function setVerdictPickerValue(picker, input, value) {
  const normalized = normalizeDishVerdict(value);
  if (input) input.value = normalized;
  if (!picker) return;
  picker.querySelectorAll("[data-verdict-choice]").forEach((button) => {
    const selected = button.dataset.verdictChoice === normalized;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  if (picker === els.dishVerdictPicker) syncSegmentedPills(["dishVerdict"]);
  if (picker === els.dishDetailsVerdictPicker) syncSegmentedPills(["dishDetailsVerdict"]);
}

function bindVerdictPicker(picker, input, onChange = null) {
  picker?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-verdict-choice]");
    if (!button || button.disabled) return;
    const choice = normalizeDishVerdict(button.dataset.verdictChoice);
    const current = normalizeDishVerdict(input?.value);
    const next = current === choice ? "" : choice;
    setVerdictPickerValue(picker, input, next);
    if (event.detail !== 0) triggerHaptic("light", { event });
    if (!current && next && event.detail !== 0) animateChipPop(button);
    onChange?.(next);
  });
}

function syncDishSheetVerdictButtons(dishId, verdict) {
  if (!els.dishReviewsBody) return;
  const bar = els.dishReviewsBody.querySelector(".dish-sheet-verdict-bar");
  if (!bar) return;
  const normalized = normalizeDishVerdict(verdict);
  bar.querySelectorAll(`[data-action="quick-dish-verdict"][data-dish-id="${dishId}"]`).forEach((btn) => {
    const selected = normalizeDishVerdict(btn.dataset.verdict) === normalized;
    btn.classList.toggle("is-selected", selected);
    btn.setAttribute("aria-pressed", String(selected));
  });
  syncSegmentedSlot("dishSheetVerdict", bar, {
    itemSelector: ".verdict-choice",
    variant: "tonal"
  });
}

async function quickUpdateDishVerdict(dishId, choice) {
  if (!requireEditor()) return;
  const dish = dishById(dishId);
  const restaurant = currentRestaurant();
  if (!dish || !restaurant || !canManageDish(dish)) return;
  const remoteActive = Boolean(canUseSupabase && client && state.session && state.canEdit);
  if (remoteActive && !state.dishVerdictReady) {
    showToast("Dish tags need the latest database update before saving online.");
    return;
  }
  const normalizedChoice = normalizeDishVerdict(choice);
  const previous = normalizeDishVerdict(dish.verdict);
  const next = previous === normalizedChoice ? "" : normalizedChoice;
  const seq = (dishVerdictSeq.get(dish.id) ?? 0) + 1;
  dishVerdictSeq.set(dish.id, seq);

  dish.verdict = next;
  dish.updatedAt = Date.now();
  restaurant.updatedAt = Date.now();
  saveLocalData();
  syncDishSheetVerdictButtons(dish.id, next);
  skipDishSheetRebuildForId = dish.id;
  try {
    render();
  } finally {
    skipDishSheetRebuildForId = null;
  }
  const label = dishVerdictLabel(next);
  if (!remoteActive) {
    showToast(label ? `Tagged as ${label}` : "Dish tag cleared");
    return;
  }

  const bar = els.dishReviewsBody?.querySelector(".dish-sheet-verdict-bar");
  if (bar) bar.setAttribute("aria-busy", "true");
  let operation = null;
  try {
    const payload = {
      verdict: next,
      updated_at: new Date().toISOString(),
      updated_by: editorDisplayName()
    };
    operation = queueReliableSave({
      kind: "dish-details",
      restaurantId: restaurant.id,
      entityId: dish.id,
      payload,
      create: false
    });
    if (!navigator.onLine) {
      if (dishVerdictSeq.get(dish.id) === seq) {
        showToast("Saved offline — will sync when connected.");
      }
      return;
    }
    if (operation) {
      await executeReliableSave(operation);
      acknowledgeReliableSave(operation);
    }
    if (dishVerdictSeq.get(dish.id) === seq) {
      showToast(label ? `Tagged as ${label}` : "Dish tag cleared");
    }
  } catch (error) {
    console.warn("Could not sync dish verdict", error);
    if (error?.code === "FOODLOG_VERDICT_COLUMN_MISSING" || isMissingColumnError(error, "verdict")) {
      state.dishVerdictReady = false;
      if (operation) acknowledgeReliableSave(operation);
      if (dishVerdictSeq.get(dish.id) === seq) {
        dish.verdict = previous;
        saveLocalData();
        syncDishSheetVerdictButtons(dish.id, previous);
        skipDishSheetRebuildForId = dish.id;
        try {
          render();
        } finally {
          skipDishSheetRebuildForId = null;
        }
        showToast("Dish tags need the latest database update before saving online.");
      }
    } else if (dishVerdictSeq.get(dish.id) === seq) {
      showToast("Could not sync dish tag yet — saved to retry.");
    }
  } finally {
    if (bar && dishVerdictSeq.get(dish.id) === seq) {
      bar.removeAttribute("aria-busy");
    }
  }
}

function dishDraftPayload() {
  return {
    name: els.dishNameInput.value,
    verdict: normalizeDishVerdict(els.dishVerdictInput?.value),
    rating: els.dishRatingInput.value,
    likedBy: splitPeople(els.dishLikedByInput.value),
    notes: els.dishNotesInput.value,
    hadPhoto: Boolean(state.pendingPhotoFile),
    savedAt: Date.now()
  };
}

function saveDishDraft() {
  if (state.editingDishId || !state.dishEditorContext || !els.dishModal.open) return;
  const draft = dishDraftPayload();
  const hasContent = Boolean(
    draft.name.trim() ||
    draft.verdict ||
    draft.rating !== "none" ||
    draft.likedBy.length ||
    draft.notes.trim() ||
    draft.hadPhoto
  );
  if (hasContent) sessionStorage.setItem(dishDraftKey(), JSON.stringify(draft));
}

function readDishDraft() {
  try {
    const value = JSON.parse(sessionStorage.getItem(dishDraftKey()) ?? "null");
    return value && typeof value === "object" ? value : null;
  } catch {
    sessionStorage.removeItem(dishDraftKey());
    return null;
  }
}

function clearDishDraft() {
  sessionStorage.removeItem(dishDraftKey());
  hideDraftStatus(els.dishDraftStatus);
  els.discardDishDraft.hidden = true;
}

function renderDishDuplicateWarning(matches = null) {
  const signature = JSON.stringify([els.dishNameInput.value.trim(), state.editingDishId]);
  if (signature !== dishDuplicateWarningSignature) els.dishDuplicateOverride.checked = false;
  dishDuplicateWarningSignature = signature;
  const restaurant = restaurantById(state.dishEditorContext?.restaurantId);
  const resolved = matches ?? findSimilarDishes(
    els.dishNameInput.value,
    restaurant?.dishes ?? [],
    { excludeId: state.editingDishId }
  );
  state.dishDuplicateMatches = resolved;
  els.dishDuplicateWarning.hidden = !resolved.length;
  els.dishDuplicateList.innerHTML = resolved.map((match) => `
    <li class="duplicate-match">
      <div>
        <strong>${escapeHtml(match.dish.name)}</strong>
        <span>${match.exactName ? "Same name" : "Similar name"}</span>
      </div>
      <button class="secondary-action compact" type="button" data-dish-duplicate-open-id="${escapeHtml(match.dish.id)}">Open existing</button>
    </li>
  `).join("");
  return resolved;
}

function scheduleDishDuplicateCheck() {
  clearTimeout(dishDuplicateWarningTimer);
  dishDuplicateWarningTimer = setTimeout(renderDishDuplicateWarning, 120);
}

async function authoritativeDishDuplicateMatches(restaurantId, candidateName, excludeId) {
  let dishes = restaurantById(restaurantId)?.dishes ?? [];
  if (canUseSupabase && client && navigator.onLine) {
    const { data, error } = await client
      .from("dishes")
      .select("id,name,deleted_at")
      .eq("restaurant_id", restaurantId)
      .is("deleted_at", null);
    if (error) throw new Error(`Could not check this restaurant for duplicate dishes. ${error.message}`);
    dishes = data ?? [];
  }
  return findSimilarDishes(candidateName, dishes, { excludeId });
}

function resetDishFields({ keepStatus = false } = {}) {
  dishGuide.reset();
  els.saveDishButton.textContent = "Save dish";
  updatePhotoUploadProgress(document.querySelector('#dishUploadProgress'));
  clearPhotoQueue(dishPhotoQueue);
  state.editingDishId = null;
  els.dishNameInput.value = "";
  setVerdictPickerValue(els.dishVerdictPicker, els.dishVerdictInput, "");
  setDishRatingValue(null);
  els.dishLikedByInput.value = "";
  els.dishNotesInput.value = "";
  els.dishPhotoInput.value = "";
  els.dishCameraInput.value = "";
  state.pendingPhoto = "";
  state.pendingPhotoFile = null;
  state.originalDishPhoto = "";
  dishDuplicateWarningSignature = "";
  state.dishDuplicateMatches = [];
  els.dishDuplicateWarning.hidden = true;
  els.dishDuplicateList.innerHTML = "";
  els.dishDuplicateOverride.checked = false;
  clearFormValidation(els.dishForm, els.dishErrorSummary);
  renderPhotoPreview();
  if (!keepStatus) hideDraftStatus(els.dishDraftStatus);
}

let dishDetailsContext = null;
function openDishDetails(dishId, opener = document.activeElement) {
  if (!requireEditor()) return;
  const restaurant = currentRestaurant();
  const dish = dishById(dishId, restaurant);
  if (!dish || !canManageDish(dish)) return;
  dishDetailsContext = { dishId, opener, restaurantId: restaurant.id };
  const form = document.querySelector('#dishDetailsForm');
  form.reset();
  document.querySelector('#dishDetailsName').value = dish.name;
  setVerdictPickerValue(els.dishDetailsVerdictPicker, els.dishDetailsVerdictInput, dish.verdict ?? "");
  document.querySelector('#dishDetailsContext').textContent = restaurant.name;
  document.querySelector('#dishDetailsDuplicate').hidden = true;
  clearFormValidation(form, document.querySelector('#dishDetailsError'));
  document.querySelector('#dishDetailsModal').showModal();
  syncSegmentedPills(["dishDetailsVerdict"], { immediate: true });
  if (window.innerWidth > 680) requestAnimationFrame(() => document.querySelector('#dishDetailsName').focus());
}
function closeDishDetails() {
  if (state.submitting.has('dish-details')) return;
  const context = dishDetailsContext;
  dishDetailsContext = null;
  document.querySelector('#dishDetailsModal').close();
  afterDialogFocusRestore(() => liveDishControl(context?.dishId, 'open-dish-actions', context?.opener)?.focus({ preventScroll: true }));
}
async function saveDishDetails(event) {
  event.preventDefault();
  if (!requireEditor() || state.submitting.has('dish-details')) return;
  const form = document.querySelector('#dishDetailsForm');
  const summary = document.querySelector('#dishDetailsError');
  clearFormValidation(form, summary);
  if (!showFormValidation(form, summary, 'Dish name is required.')) return;
  const context = dishDetailsContext;
  const restaurant = restaurantById(context?.restaurantId);
  const dish = dishById(context?.dishId, restaurant);
  if (!dish) { summary.textContent = 'This dish is no longer available.'; summary.hidden = false; summary.focus(); return; }
  if (!canManageDish(dish)) return;
  const name = document.querySelector('#dishDetailsName').value.trim();
  if (!name) { summary.textContent = 'Enter a dish name.'; summary.hidden = false; summary.focus(); return; }
  let saved = false;
  try {
    await withSubmission('dish-details', form, async () => {
      const matches = await withTimeout(authoritativeDishDuplicateMatches(restaurant.id, name, dish.id), 15000, 'Could not check for similar dishes. Please retry.');
      document.querySelector('#dishDetailsDuplicate').hidden = !matches.length;
      document.querySelector('#dishDetailsDuplicateText').textContent = `Similar dish: ${matches.map(item => item.dish.name).join(', ')}. Keep its name or confirm this is separate.`;
      if (matches.length && !document.querySelector('#dishDetailsSeparate').checked) throw new Error('Check the similar dish before saving.');
      const verdict = normalizeDishVerdict(els.dishDetailsVerdictInput?.value);
      const verdictChanged = verdict !== normalizeDishVerdict(dish.verdict);
      const payload = {
        name,
        ...(verdictChanged && state.dishVerdictReady !== false ? { verdict } : {}),
        updated_at: new Date().toISOString(),
        updated_by: editorDisplayName()
      };
      const operation = queueReliableSave({ kind: 'dish-details', restaurantId: restaurant.id, entityId: dish.id, payload, create: false });
      if (operation && navigator.onLine) {
        await executeReliableSave(operation);
        acknowledgeReliableSave(operation);
      }
      Object.assign(dishById(dish.id, restaurantById(restaurant.id)) ?? dish, { name, verdict, updatedAt: Date.now(), ...(operation && !navigator.onLine ? { pendingSync: true } : {}) });
      restaurant.updatedAt = Date.now();
      recordLocalActivity('edit', 'dish', dish.id, { restaurantId: restaurant.id });
      saveLocalData();
      render();
      saved = true;
    });
    if (saved) { closeDishDetails(); showToast(navigator.onLine || !canUseSupabase ? 'Dish details updated' : 'Details saved on this device. Waiting to sync'); }
  } catch (error) { summary.textContent = `Could not save details: ${error.message}`; summary.hidden = false; summary.focus(); }
}

function openDishModal(id = null, { fresh = false, restaurantId = currentRestaurant()?.id, addButton = null } = {}) {
  if (!requireEditor()) return;
  const restaurant = restaurantById(restaurantId);
  if (!restaurant) return;
  const dishes = activeRecords(restaurant.dishes ?? []);
  const editor = { restaurantId: restaurant.id };
  state.dishEditorContext = editor;
  if (!id && !fresh) {
    const savedId = readDishDraft()?.savedDishId;
    if (savedId && dishes.some(dish => dish.id === savedId)) id = savedId;
  }
  const dish = dishes.find(item => item.id === id);
  if (id && (!dish || !canManageDish(dish))) {
    state.dishEditorContext = null;
    if (!dish) { showToast("This dish is no longer available."); return; }
    showToast("You can edit only dishes you added.");
    return;
  }
  prepareOverlayOpen(els.dishModal);
  const addButtonBounds = addButton?.getBoundingClientRect();
  clearFabSheetMotion(els.dishModal);
  dishGuide.reset();
  els.saveDishButton.textContent = "Save dish";
  updatePhotoUploadProgress(document.querySelector('#dishUploadProgress'));

  const queueKey = `${restaurant.id}:${id || 'new'}`;
  if (dishQueueOwner !== queueKey) releasePhotoQueue(dishPhotoQueue);
  dishQueueOwner = queueKey;
  state.editingDishId = id;
  const draft = !dish ? readDishDraft() : null;
  state.pendingPhoto = dish?.photo ?? "";
  state.originalDishPhoto = dish?.photo ?? "";
  state.pendingPhotoFile = null;

  els.dishModalEyebrow.textContent = restaurant?.name ?? "Dish";
  els.dishModalTitle.textContent = dish ? "Edit dish" : "Add dish";
  els.dishModalEyebrow.hidden = false;
  els.saveDishAndAnotherButton.hidden = Boolean(dish);
  els.dishNameInput.value = dish?.name ?? draft?.name ?? "";
  syncDishLiveCover();
  setVerdictPickerValue(els.dishVerdictPicker, els.dishVerdictInput, dish ? dish.verdict : draft?.verdict ?? "");
  setDishRatingValue(
    dish
      ? myDishRatingFor(dish)
      : draft?.rating && draft.rating !== "none"
        ? Number(draft.rating)
        : null
  );
  const likedBy = dish?.likedBy ?? draft?.likedBy ?? [];
  els.dishLikedByInput.value = likedBy.join(", ");
  els.dishNotesInput.value = dish ? myDishReviewFor(dish) : draft?.notes ?? "";
  els.dishPhotoInput.value = "";
  els.dishCameraInput.value = "";
  els.dishDangerDetails.hidden = !dish;
  els.discardDishDraft.hidden = Boolean(dish) || !draft;
  if (draft?.hadPhoto) {
    showDraftStatus(
      els.dishDraftStatus,
      "Draft restored",
      "Your unsaved entries are back. Checking this device for selected photos…"
    );
  } else if (draft) {
    showDraftStatus(
      els.dishDraftStatus,
      "Draft restored",
      "Your unsaved entries are back in the form."
    );
  } else {
    hideDraftStatus(els.dishDraftStatus);
  }
  clearFormValidation(els.dishForm, els.dishErrorSummary);
  setFormPending(els.dishForm, false, "");
  dishDuplicateWarningSignature = "";
  els.dishDuplicateOverride.checked = false;
  renderDishDuplicateWarning();
  renderPhotoPreview();
  els.dishModal.showModal();
  startFabSheetOpen(els.dishModal, addButtonBounds, addButton);
  syncSegmentedPills(["dishVerdict"], { immediate: true });
  void hydrateQueuedPhotos(
    dishPhotoQueue,
    els.photoPreview,
    { kind: 'dish', restaurantId: restaurant?.id ?? '', dishId: id ?? '' },
    { ownerMatches: () => state.dishEditorContext === editor && dishQueueOwner === queueKey }
  ).then((restored) => {
    if (state.dishEditorContext !== editor || dishQueueOwner !== queueKey) return;
    if (restored) {
      state.pendingPhotoFile = dishPhotoQueue[0]?.file ?? null;
      renderPhotoPreview();
      showDraftStatus(
        els.dishDraftStatus,
        "Draft restored",
        `${restored} selected photo${restored === 1 ? '' : 's'} restored from this device.`
      );
    } else if (draft?.hadPhoto) {
      showDraftStatus(
        els.dishDraftStatus,
        "Draft restored",
        "The earlier photo selection is no longer stored on this device."
      );
    }
  });
  if (window.innerWidth > 680) requestAnimationFrame(() => {
    if (els.dishModal.open && state.dishEditorContext === editor) els.dishNameInput.focus({ preventScroll: true });
  });
}

function closeDishModal({ clearDraft = false, returnToAddButton = false, swipeOffset = 0 } = {}) {
  if (!els.dishModal.open) return false;
  const returningToAddButton = canReturnFabSheet(els.dishModal, {
    returnToTrigger: returnToAddButton,
    phoneLayout: phoneChoiceLayout.matches,
    reducedMotion: prefersReducedMotion()
  });
  if (swipeOffset && !returningToAddButton) return false;
  if (!clearDraft && !state.editingDishId) saveDishDraft();
  if (clearDraft) clearDishDraft();
  clearTimeout(dishDuplicateWarningTimer);
  dirtyForms.delete(els.dishForm);
  state.editingDishId = null;
  state.dishEditorContext = null;
  state.pendingPhoto = "";
  state.originalDishPhoto = "";
  state.pendingPhotoFile = null;
  dishDuplicateWarningSignature = "";
  state.dishDuplicateMatches = [];
  if (returningToAddButton) {
    prepareFabSheetClose(els.dishModal, { swipeOffset });
  }
  els.dishModal.close();
  afterOverlayExit(els.dishModal, () => {
    clearFabSheetMotion(els.dishModal);
    els.dishForm.reset();
    clearFormValidation(els.dishForm, els.dishErrorSummary);
    setFormPending(els.dishForm, false, "");
  });
  return true;
}

els.dishModal.addEventListener("cancel", (event) => {
  if (state.submitting.has("dish")) { event.preventDefault(); return; }
  event.preventDefault();
  closeDishModal();
});

function syncRestaurantLiveCover() {
  const card = document.querySelector("#restaurantCoverCard");
  const photo = document.querySelector("#restaurantCoverPhoto");
  const label = document.querySelector("#restaurantCoverPhotoLabel");
  const required = document.querySelector("#restaurantCoverRequired");
  const removeButton = document.querySelector("#restaurantCoverRemoveButton");
  if (!card || !photo || !label) return;
  const restaurant = state.editingRestaurantId ? restaurantById(state.editingRestaurantId) : null;
  const seed = state.editingRestaurantId || els.nameInput.value.trim() || "new";
  card.dataset.cover = String(coverTone(seed));
  const queued = restaurantPhotoQueue[0]?.preview ?? "";
  const existing = restaurant ? displayPhotoSrc(restaurantPrimaryMedia(restaurant), "thumb") : "";
  const src = queued || existing;
  const n = restaurantPhotoQueue.length;
  card.classList.toggle("has-photo", Boolean(src));
  card.classList.toggle("has-queued-photo", n > 0);
  if (src) {
    if (photo.getAttribute("src") !== src) photo.src = src;
    photo.hidden = false;
  } else {
    photo.hidden = true;
    photo.removeAttribute("src");
  }
  label.textContent = n > 1 ? `${n} ready` : "Gallery";
  if (required) required.hidden = n > 0;
  if (removeButton) {
    removeButton.hidden = n === 0;
    removeButton.setAttribute("aria-label", n > 1 ? "Remove cover photo" : "Remove selected photo");
  }
}

function syncDishLiveCover() {
  const card = document.querySelector("#dishCoverCard");
  const photo = document.querySelector("#dishCoverPhoto");
  const label = document.querySelector("#dishCoverPhotoLabel");
  if (!card || !photo || !label) return;
  const seed = state.dishEditorContext?.restaurantId || els.dishNameInput.value.trim() || "dish";
  card.dataset.cover = String(coverTone(seed));
  const queued = dishPhotoQueue[0]?.preview ?? "";
  const src = queued || state.pendingPhoto || "";
  card.classList.toggle("has-photo", Boolean(src));
  if (src) {
    if (photo.getAttribute("src") !== src) photo.src = src;
    photo.hidden = false;
  } else {
    photo.hidden = true;
    photo.removeAttribute("src");
  }
  const n = dishPhotoQueue.length;
  label.textContent = n ? `${n} ready` : "Gallery";
}

function renderPhotoPreview() {
  syncDishLiveCover();
  if (dishPhotoQueue.length) {
    els.photoPreview.hidden = false;
    els.photoPreview.classList.add('pending-photo-strip');
    renderQueuedPhotos(dishPhotoQueue, els.photoPreview);
    return;
  }
  els.photoPreview.hidden = !state.pendingPhoto;
  if (!state.pendingPhoto) {
    els.photoPreview.innerHTML = `<p class="photo-empty-state">No photo selected yet.</p>`;
    return;
  }
  const canRemoveSelection = Boolean(state.pendingPhotoFile);
  els.photoPreview.innerHTML = `
    <figure>
      <img src="${state.pendingPhoto}" alt="Dish photo preview" width="640" height="480" />
      <figcaption>
        <button class="secondary-action compact" type="button" data-photo-action="change">Change</button>
        ${canRemoveSelection ? '<button class="text-action" type="button" data-photo-action="remove">Remove selection</button>' : ""}
      </figcaption>
    </figure>
  `;
}

async function handleDishPhotoFiles(files, extras = {}) {
  const editor = state.dishEditorContext;
  if (!files.length || !editor) return;
  await queuePhotos(files, dishPhotoQueue, els.photoPreview, {
    kind: 'dish',
    restaurantId: editor.restaurantId,
    dishId: state.editingDishId ?? '',
    userId: photoQueueUserId(),
    ...extras
  });
  if (state.dishEditorContext !== editor) return;
  state.pendingPhotoFile = dishPhotoQueue[0]?.file ?? null;
  renderPhotoPreview();
  saveDishDraft();
}

function openPhotoLightbox(src) {
  if (!src) return;
  els.lightboxImage.src = src;
  els.photoLightbox.showModal();
  syncThemeColor();
}

function closePhotoLightbox() {
  els.photoLightbox.close();
  syncThemeColor();
}

async function saveDish(event) {
  event.preventDefault();
  if (state.dishEditorContext?.loadingSourcePhoto) {
    showToast("Wait for the selected photo to load before saving.");
    return;
  }
  clearFormValidation(els.dishForm, els.dishErrorSummary);
  if (!showFormValidation(els.dishForm, els.dishErrorSummary, "Dish name is required.")) return;
  const restaurant = restaurantById(state.dishEditorContext?.restaurantId);
  if (!restaurant) {
    els.dishErrorSummary.textContent = "This restaurant is no longer available.";
    els.dishErrorSummary.hidden = false;
    return;
  }

  const saveMode = event.submitter?.dataset.saveMode === "another" ? "another" : "done";
  const existing = activeRecords(restaurant.dishes).find((item) => item.id === state.editingDishId);
  if (state.editingDishId && !existing) {
    els.dishErrorSummary.textContent = "This dish is no longer available.";
    els.dishErrorSummary.hidden = false;
    return;
  }
  if (existing && !canManageDish(existing)) {
    showToast("You can edit only dishes you added.");
    closeDishModal();
    return;
  }
  const ratingValue = els.dishRatingInput.value === "none" ? null : Number(els.dishRatingInput.value);
  const reviewNotes = els.dishNotesInput.value.trim();
  if (reviewNotes && ratingValue === null) {
    dishGuide.go(1);
    els.dishErrorSummary.innerHTML = '<strong>Add a rating to save your review</strong><p>Choose a rating, or clear your review to save just the dish and photos.</p>';
    els.dishErrorSummary.hidden = false;
    document.querySelector('#dishRatingStarsRow').focus();
    return;
  }
  const payload = {
    name: els.dishNameInput.value.trim(),
    verdict: normalizeDishVerdict(els.dishVerdictInput?.value),
    likedBy: splitPeople(els.dishLikedByInput.value),
    photo: state.pendingPhoto,
    photoPath: existing?.photoPath ?? ""
  };

  let dishAndReviewSaved = false;
  try {
    await withSubmission("dish", els.dishForm, async () => {
    const duplicateMatches = await authoritativeDishDuplicateMatches(
      restaurant.id,
      payload.name,
      state.editingDishId
    );
    renderDishDuplicateWarning(duplicateMatches);
    if (duplicateMatches.length && !els.dishDuplicateOverride.checked) {
      dishGuide.go(0);
      els.dishDuplicateWarning.focus();
      throw new Error("Review the similar dish, then open it or confirm that this is separate.");
    }

    const canAttemptCloudSave = Boolean(
      canUseSupabase && client && state.session && state.canEdit && navigator.onLine
    );
    if (canAttemptCloudSave) {
      const reliableOperation = queueReliableSave({
        kind: "dish",
        restaurantId: restaurant.id,
        entityId: existing?.id ?? crypto.randomUUID(),
        create: !existing || existing.pendingSyncMode === "create",
        payload: dishToRow(payload, restaurant.id, existing?.photoPath ?? ""),
        rating: ratingValue,
        reviewNotes
      });
      const savedDishId = await executeReliableSave(reliableOperation);
      acknowledgeReliableSave(reliableOperation);
      dishAndReviewSaved = true;
      state.editingDishId = savedDishId;
      const cachedRestaurant = state.data.find((item) => item.id === restaurant.id) ?? restaurant;
      cachedRestaurant.dishes ??= [];
      let cachedDish = cachedRestaurant.dishes.find((item) => item.id === savedDishId);
      if (!cachedDish) {
        cachedDish = {
          id: savedDishId,
          userId: state.session?.user?.id ?? "",
          ...payload,
          ratings: []
        };
        cachedRestaurant.dishes.unshift(cachedDish);
      } else {
        Object.assign(cachedDish, payload);
      }
      applyMyDishRatingLocal(cachedDish, ratingValue, reviewNotes);
      const queuedPhotos = await queueSavedPhotosInBackground(dishPhotoQueue, cachedRestaurant, cachedDish);
      cachedRestaurant.updatedAt = Date.now();
      saveLocalData();
      render();
      clearDishDraft();
      if (!existing && saveMode === "another") {
        resetDishFields({ keepStatus: true });
        showDraftStatus(
          els.dishDraftStatus,
          "Dish saved",
          "Add another dish for the same restaurant."
        );
        dirtyForms.delete(els.dishForm);
        if (window.innerWidth > 680) els.dishNameInput.focus();
      } else {
        closeDishModal({ clearDraft: true });
      }
      showToast(queuedPhotos ? `Dish saved. Uploading ${queuedPhotos} photo${queuedPhotos === 1 ? '' : 's'}…` : existing ? "Dish updated" : "Dish added");
      void loadRemoteData({ reason: 'dish-save' });
      return;
    }

    const previousDish = existing && structuredClone(existing);
    if (existing) {
      Object.assign(existing, payload, canUseSupabase ? {
        pendingSync: true,
        pendingSyncMode: existing.pendingSyncMode === "create" ? "create" : "edit"
      } : {});
      applyMyDishRatingLocal(existing, ratingValue, reviewNotes);
    } else {
      const dish = {
        id: crypto.randomUUID(),
        userId: state.session?.user?.id ?? "",
        ...payload,
        ratings: [],
        ...(canUseSupabase ? { pendingSync: true, pendingSyncMode: "create" } : {})
      };
      applyMyDishRatingLocal(dish, ratingValue, reviewNotes);
      restaurant.dishes.unshift(dish);

    }

    const pendingDish = existing ?? restaurant.dishes[0];
    queueReliableSave({
      kind: "dish",
      restaurantId: restaurant.id,
      entityId: pendingDish.id,
      create: !existing || existing.pendingSyncMode === "create",
      payload: dishToRow(payload, restaurant.id, existing?.photoPath ?? ""),
      rating: ratingValue,
      reviewNotes
    });
    const previousTime = restaurant.updatedAt;
    restaurant.updatedAt = Date.now();
    if (!saveLocalData() && !canUseSupabase) {
      restaurant.updatedAt = previousTime;
      if (existing) restaurant.dishes[restaurant.dishes.indexOf(existing)] = previousDish;
      else restaurant.dishes.shift();
      throw new Error("Couldn’t save this dish. Free some device storage and retry.");
    }
    dishAndReviewSaved = true;
    state.editingDishId = pendingDish.id;
    recordLocalActivity(existing ? "edit" : "create", "dish", pendingDish.id, { restaurantId: restaurant.id });
    const queuedPhotos = await queueSavedPhotosInBackground(dishPhotoQueue, restaurant, pendingDish);
    render();
    clearDishDraft();
    if (!existing && saveMode === "another") {
      resetDishFields({ keepStatus: true });
      showDraftStatus(
        els.dishDraftStatus,
        "Dish saved",
        "Add another dish for the same restaurant."
      );
      dirtyForms.delete(els.dishForm);
      if (window.innerWidth > 680) els.dishNameInput.focus();
    } else {
      closeDishModal({ clearDraft: true });
    }
    showToast(queuedPhotos ? `Dish saved. Uploading ${queuedPhotos} photo${queuedPhotos === 1 ? '' : 's'}…` : existing ? "Dish updated" : "Dish added");
    });
  } catch (error) {
    console.error("Dish save failed", error);
    if (state.editingDishId && dishPhotoQueue.length) {
      dishQueueOwner = `${restaurant.id}:${state.editingDishId}`;
      sessionStorage.setItem(dishDraftKey(), JSON.stringify({...dishDraftPayload(),savedDishId:state.editingDishId}));
    }
    if (dishAndReviewSaved && dishPhotoQueue.length) {
      const photoLabel = dishPhotoQueue.length === 1 ? "photo" : "photos";
      const recovery = dishPhotoQueue.some((photo) => photo.persisted === false)
        ? 'Keep this form open until Retry succeeds; this device has no recovery copy.'
        : 'Your selection is still on this device.';
      els.dishErrorSummary.innerHTML = `<strong>Dish and review saved</strong><p>Your ${photoLabel} could not upload. ${recovery} Tap Retry photos.</p>`;
      els.saveDishButton.textContent = "Retry photos";
      setFormPending(els.dishForm, false, "Dish saved. Photos are waiting to upload.");
    } else {
      els.dishErrorSummary.innerHTML = `<strong>Could not save this dish</strong><p>${escapeHtml(error.message)}</p>`;
    }
    els.dishErrorSummary.hidden = false;
  }
}

async function addRestaurantPhotos(files, targetRestaurantId = null) {
  if (!files.length || !requireEditor()) return;

  const restaurant = targetRestaurantId ? restaurantById(targetRestaurantId) : currentRestaurant();
  if (!restaurant) return;

  try {
    const queued = await saveRestaurantPhotosRemote(restaurant, files);
    restaurant.updatedAt = Date.now();
    saveLocalData();
    render();
    if (queued) showToast(`Uploading ${queued} photo${queued === 1 ? '' : 's'}…`);
  } catch (error) {
    showToast(`Photo upload failed: ${error.message}`);
  }
}

async function setRestaurantCoverPhoto(photoId, { restaurantId, rethrow = false } = {}) {
  if (!requireEditor()) return;

  const submissionKey = "restaurant-cover-photo";
  if (state.submitting.has(submissionKey)) return;

  const restaurant = restaurantById(restaurantId);
  if (restaurant && !canManageRestaurant(restaurant)) {
    if (rethrow) throw new Error("Only the contributor or Dany can change this restaurant’s main photo.");
    showToast("Only the contributor or Dany can change this restaurant’s main photo.");
    return;
  }
  const photo = activeRecords(restaurant?.photos ?? []).find((item) => item.id === photoId);
  if (!restaurant || !photo || photo.isCover) return;

  state.submitting.add(submissionKey);
  render();
  try {
    if (state.remoteReady) {
      const { error } = await client.rpc("set_restaurant_cover_photo", {
        p_restaurant_id: restaurant.id,
        p_photo_id: photoId
      });
      if (error) throw error;
      await loadRemoteData();
      showToast("Main restaurant photo updated");
      return;
    }

    restaurant.photos = (restaurant.photos ?? []).map((item) => ({
      ...item,
      isCover: item.id === photoId
    }));
    recordLocalActivity("edit", "restaurant", restaurant.id, { coverPhotoId: photoId });
    restaurant.updatedAt = Date.now();
    saveLocalData();
    render();
    showToast("Main restaurant photo updated");
  } catch (error) {
    if (rethrow) throw error;
    showToast(`Could not update the main photo: ${error.message}`);
  } finally {
    state.submitting.delete(submissionKey);
    render();
  }
}

async function deleteRestaurantPhoto(photoId, { confirmed = false, rethrow = false, restaurantId = '', quiet = false } = {}) {
  if (!requireEditor()) return;

  const restaurant = restaurantId ? restaurantById(restaurantId) : currentRestaurant();
  const photo = restaurant?.photos?.find((item) => item.id === photoId);
  if (!restaurant || !photo) return;
  if (!canManageRestaurantPhoto(photo)) {
    if (rethrow) throw new Error("You can move only photos you added to Trash.");
    showToast("You can move only photos you added to Trash.");
    return;
  }
  if (!confirmed && !(await confirmAction({
    title: "Move photo to Trash",
    message: "Move this photo to Trash? The stored image will be retained indefinitely.",
    confirmLabel: "Move to Trash"
  }))) return;

  try {
    if (state.remoteReady) {
      const { error } = await client
        .from("restaurant_photos")
        .update({ deleted_at: new Date().toISOString(), deleted_by: editorEmail() })
        .eq("id", photoId)
        .is("deleted_at", null);
      if (error) throw error;
      await loadRemoteData();
      if (!quiet) showToast("Photo moved to Trash");
      return;
    }

    restaurant.photos = (restaurant.photos ?? []).map((item) =>
      item.id === photoId
        ? { ...trashRecord(item, currentRaterIdentity().email), isCover: false }
        : item
    );
    recordLocalActivity("trash", "restaurant_photo", photoId, { restaurantId: restaurant.id });
    restaurant.updatedAt = Date.now();
    saveLocalData();
    render();
    if (!quiet) showToast("Photo moved to Trash");
  } catch (error) {
    if (rethrow) throw error;
    showToast(`Could not move photo to Trash: ${error.message}`);
  }
}

async function deleteDish() {
  return trashDish(state.editingDishId, { fromEditor: true });
}

async function trashDish(dishId, { fromEditor = false } = {}) {
  const restaurant = fromEditor ? restaurantById(state.dishEditorContext?.restaurantId) : currentRestaurant();
  if (!restaurant || !dishId) return;
  const dish = restaurant.dishes.find((item) => item.id === dishId);
  if (!dish) return;
  if (!canManageDish(dish)) {
    showToast("You can move only dishes you added to Trash.");
    return;
  }
  if (!(await confirmAction({
    title: "Move dish to Trash",
    message: `Move "${dish.name}", all its photos, and all its reviews to Trash? Restore them together from Account menu → Trash. Nothing is permanently deleted.`,
    confirmLabel: "Move to Trash"
  }))) return;

  if (canUseSupabase && !state.remoteReady) {
    showToast('Reconnect to Cloud before moving a dish to Trash.');
    return false;
  }
  try {
    if (state.remoteReady) {
      const { error } = await client
        .from("dishes")
        .update({ deleted_at: new Date().toISOString(), deleted_by: editorEmail() })
        .eq("id", dishId)
        .is("deleted_at", null);
      if (error) throw error;
      if (fromEditor) closeDishModal();
      await loadRemoteData();
      showToast("Dish moved to Trash");
      return true;
    }

    restaurant.dishes = restaurant.dishes.map((item) =>
      item.id === dishId ? trashRecord(item, currentRaterIdentity().email) : item
    );
    recordLocalActivity("trash", "dish", dish.id, { restaurantId: restaurant.id });
    restaurant.updatedAt = Date.now();
    saveLocalData();
    if (fromEditor) closeDishModal();
    render();
    showToast("Dish moved to Trash");
    return true;
  } catch (error) {
    showToast(`Could not move dish to Trash: ${error.message}`);
  }
}

function collectLocalTrashItems() {
  const items = [...state.localTrash];
  for (const restaurant of state.data) {
    if (!restaurant?.deletedAt) {
      for (const dish of restaurant.dishes ?? []) {
        if (dish.deletedAt) {
          items.push({ id: dish.id, type: "dish", name: dish.name, parentId: restaurant.id, deletedAt: dish.deletedAt, deletedBy: dish.deletedBy });
        }
        for (const photo of dish.photoRemovals ?? []) {
          if (canManageRecord(photo)) items.push({id:`${dish.id}:${photo.photoPath}`, type:'dish_photo', name:`Photo from ${dish.name}`, parentId:restaurant.id, dishId:dish.id, photoPath:photo.photoPath, deletedAt:photo.deletedAt, deletedBy:photo.deletedBy});
        }
        for (const rating of dish.ratings ?? []) {
          if (rating.deletedAt) items.push({
            id: `${dish.id}:${rating.email}`,
            type: "dish_rating",
            name: `${ratingLabelFor(rating)} · ${dish.name}`,
            parentId: restaurant.id,
            dishId: dish.id,
            email: rating.email,
            deletedAt: rating.deletedAt,
            deletedBy: rating.deletedBy
          });
        }
      }
      for (const photo of restaurant.photos ?? []) {
        if (photo.deletedAt) items.push({
          id: photo.id,
          type: "restaurant_photo",
          name: `Photo from ${restaurant.name}`,
          parentId: restaurant.id,
          deletedAt: photo.deletedAt,
          deletedBy: photo.deletedBy
        });
      }
      for (const rating of restaurant.ratings ?? []) {
        if (rating.deletedAt) items.push({
          id: `${restaurant.id}:${rating.email}`,
          type: "restaurant_rating",
          name: `${ratingLabelFor(rating)} · ${restaurant.name}`,
          parentId: restaurant.id,
          email: rating.email,
          deletedAt: rating.deletedAt,
          deletedBy: rating.deletedBy
        });
      }
    }
    if (restaurant.deletedAt) {
      items.push({
        id: restaurant.id,
        type: "restaurant",
        name: restaurant.name,
        deletedAt: restaurant.deletedAt,
        deletedBy: restaurant.deletedBy
      });
    }
  }
  return items.sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));
}

async function loadTrashItems() {
  if (!state.remoteReady || !client) {
    state.trashItems = collectLocalTrashItems();
    return;
  }
  const queries = await Promise.all([
    client.from("restaurants").select("id,name,deleted_at,deleted_by").not("deleted_at", "is", null),
    client.from("dishes").select("id,name,restaurant_id,deleted_at,deleted_by").not("deleted_at", "is", null),
    client.from("restaurant_photos").select("id,restaurant_id,deleted_at,deleted_by").not("deleted_at", "is", null),
    client.from("restaurant_ratings").select("restaurant_id,rater_email,rater_name,deleted_at,deleted_by").not("deleted_at", "is", null),
    client.from("dish_ratings").select("dish_id,rater_email,rater_name,deleted_at,deleted_by").not("deleted_at", "is", null),
    client.from("playlists").select("name,member_restaurant_ids,deleted_at,deleted_by").not("deleted_at", "is", null),
    client.from("dish_photo_removals").select("dish_id,photo_path,user_id,deleted_at,deleted_by")
  ]);
  const firstError = queries.find((result) => result.error)?.error;
  if (firstError) throw firstError;
  const [restaurants, dishes, photos, restaurantRatingsRows, dishRatingsRows, playlists, dishPhotos] = queries.map((result) => result.data ?? []);
  state.trashItems = [
    ...dishPhotos.filter(row => canManageRecord({userId:row.user_id})).map(row => ({id:`${row.dish_id}:${row.photo_path}`, type:"dish_photo", name:"Dish photo", dishId:row.dish_id, photoPath:row.photo_path, deletedAt:row.deleted_at, deletedBy:row.deleted_by})),
    ...restaurants.map((row) => ({ id: row.id, type: "restaurant", name: row.name, deletedAt: row.deleted_at, deletedBy: row.deleted_by })),
    ...dishes.map((row) => ({ id: row.id, type: "dish", name: row.name, parentId: row.restaurant_id, deletedAt: row.deleted_at, deletedBy: row.deleted_by })),
    ...photos.map((row) => ({ id: row.id, type: "restaurant_photo", name: "Restaurant photo", parentId: row.restaurant_id, deletedAt: row.deleted_at, deletedBy: row.deleted_by })),
    ...restaurantRatingsRows.map((row) => ({ id: `${row.restaurant_id}:${row.rater_email}`, type: "restaurant_rating", name: `${row.rater_name || emailLocalPart(row.rater_email)}’s restaurant rating`, parentId: row.restaurant_id, email: row.rater_email, deletedAt: row.deleted_at, deletedBy: row.deleted_by })),
    ...dishRatingsRows.map((row) => ({ id: `${row.dish_id}:${row.rater_email}`, type: "dish_rating", name: `${row.rater_name || emailLocalPart(row.rater_email)}’s dish review`, dishId: row.dish_id, email: row.rater_email, deletedAt: row.deleted_at, deletedBy: row.deleted_by })),
    ...playlists.map((row) => ({ id: row.name, type: "playlist", name: row.name, memberRestaurantIds: row.member_restaurant_ids ?? [], deletedAt: row.deleted_at, deletedBy: row.deleted_by }))
  ].sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));
}

function renderTrash() {
  if (!els.trashList) return;
  if (!state.trashItems.length) {
    els.trashList.innerHTML = '<div class="empty-state">Trash is empty.</div>';
    return;
  }
  els.trashList.innerHTML = state.trashItems.map((item) => `
    <article class="trash-item">
      <div>
        <span class="eyebrow">${escapeHtml(item.type.replaceAll("_", " "))}</span>
        <strong>${escapeHtml(item.name)}</strong>
        <small>${item.deletedAt ? new Date(item.deletedAt).toLocaleString() : ""}</small>
      </div>
      <button class="secondary-action compact" type="button" data-restore-type="${escapeHtml(item.type)}" data-restore-id="${escapeHtml(item.id)}">Restore</button>
    </article>
  `).join("");
}

async function openTrash() {
  if (!requireEditor()) return;
  els.trashList.innerHTML = '<div class="empty-state">Loading recoverable items…</div>';
  els.trashModal.showModal();
  try {
    await loadTrashItems();
    renderTrash();
  } catch (error) {
    els.trashList.innerHTML = `<div class="empty-state">Could not load Trash: ${escapeHtml(error.message)}</div>`;
  }
}

async function restoreTrashItem(type, id) {
  const item = state.trashItems.find((entry) => entry.type === type && String(entry.id) === String(id));
  if (!item) return;
  if (canUseSupabase && !state.remoteReady) { showToast("Reconnect to Cloud to restore this item."); return; }
  try {
    if (state.remoteReady) {
      if (type === "dish_photo") {
        const {error} = await client.from('dish_photo_removals').delete().eq('dish_id',item.dishId).eq('photo_path',item.photoPath).select('photo_path').single();
        if (error) throw error;
      } else if (type === "playlist") {
        const { error } = await client.rpc("restore_foodlog_playlist", { p_name: item.name });
        if (error) throw error;
      } else if (type === "restaurant_rating") {
        const { error } = await client.from("restaurant_ratings").update({ deleted_at: null, deleted_by: null }).eq("restaurant_id", item.parentId).eq("rater_email", item.email);
        if (error) throw error;
      } else if (type === "dish_rating") {
        const { error } = await client.from("dish_ratings").update({ deleted_at: null, deleted_by: null }).eq("dish_id", item.dishId).eq("rater_email", item.email);
        if (error) throw error;
      } else {
        const table = { restaurant: "restaurants", dish: "dishes", restaurant_photo: "restaurant_photos" }[type];
        const { error } = await client.from(table).update({ deleted_at: null, deleted_by: null }).eq("id", item.id);
        if (error) throw error;
      }
      await loadRemoteData();
    } else if (type === "playlist") {
      saveLocalPlaylistCatalog([...getKnownPlaylists(), item.name]);
      for (const snapshot of item.affected ?? []) {
        const restaurant = state.data.find((entry) => entry.id === snapshot.id);
        if (restaurant) restaurant.playlists = [...snapshot.playlists];
      }
      state.localTrash = state.localTrash.filter((entry) => entry.id !== item.id);
      saveLocalTrash();
      recordLocalActivity("restore", "playlist", item.name);
      saveLocalData();
    } else {
      const restaurant = state.data.find((entry) => entry.id === (type === "restaurant" ? item.id : item.parentId));
      if (type === "restaurant" && restaurant) Object.assign(restaurant, restoreRecord(restaurant));
      if (type === "dish") {
        const dish = restaurant?.dishes.find((entry) => entry.id === item.id);
        if (dish) Object.assign(dish, restoreRecord(dish));
      }
      if (type === "dish_photo") {
        const dish = restaurant?.dishes?.find(entry => entry.id === item.dishId);
        if (dish) dish.photoRemovals = (dish.photoRemovals ?? []).filter(photo => photo.photoPath !== item.photoPath);
      }
      if (type === "restaurant_photo") {
        const photo = restaurant?.photos?.find((entry) => entry.id === item.id);
        if (photo) Object.assign(photo, restoreRecord(photo));
      }
      if (type === "restaurant_rating") {
        const rating = restaurant?.ratings?.find((entry) => entry.email === item.email);
        if (rating) Object.assign(rating, restoreRecord(rating));
      }
      if (type === "dish_rating") {
        const dish = restaurant?.dishes?.find((entry) => entry.id === item.dishId);
        const rating = dish?.ratings.find((entry) => entry.email === item.email);
        if (rating) Object.assign(rating, restoreRecord(rating));
      }
      recordLocalActivity("restore", type, item.id);
      saveLocalData();
    }
    await loadTrashItems();
    renderTrash();
    render();
    showToast("Restored");
  } catch (error) {
    showToast(`Restore failed: ${error.message}`);
  }
}

function collectMissingThumbJobs() {
  const jobs = [];
  for (const restaurant of state.data) {
    for (const photo of restaurant.photos ?? []) {
      if (photo.photoPath && !(photo.thumbPath || "").trim()) {
        jobs.push({ table: "restaurant_photos", id: photo.id, path: photo.photoPath, url: photo.photo });
      }
    }
    for (const dish of restaurant.dishes ?? []) {
      if (dish.photoPath && !(dish.thumbPath || "").trim()) {
        jobs.push({ table: "dishes", id: dish.id, path: dish.photoPath, url: dish.photo });
      }
      for (const photo of dish.photos ?? []) {
        if (photo.photoPath && !(photo.thumbPath || "").trim()) {
          jobs.push({ table: "dish_photos", id: photo.id, path: photo.photoPath, url: photo.photo });
        }
      }
    }
  }
  return jobs;
}

async function createMissingPhotoThumbs() {
  if (!isSuperuser() || !requireEditor()) return;
  const status = document.querySelector("#photoThumbsStatus");
  const button = document.querySelector("#createPhotoThumbsButton");
  if (!(await thumbsAreReady())) {
    if (status) {
      status.hidden = false;
      status.textContent = "Small copies need the database update first. Existing photos still work.";
    }
    return;
  }
  const jobs = collectMissingThumbJobs();
  if (!jobs.length) {
    if (status) {
      status.hidden = false;
      status.textContent = "Every saved photo already has a small copy.";
    }
    return;
  }
  if (button) button.disabled = true;
  let completed = 0;
  try {
    for (const job of jobs) {
      if (status) {
        status.hidden = false;
        status.textContent = `Creating small copy ${completed + 1} of ${jobs.length}…`;
      }
      const response = await fetch(job.url);
      if (!response.ok) throw new Error("A photo could not be downloaded.");
      const blob = await response.blob();
      const file = new File([blob], "photo.jpg", { type: blob.type || "image/jpeg" });
      const thumbPath = siblingThumbPath(job.path);
      const thumb = await compressImage(file, THUMB_MAX_DIMENSION, THUMB_QUALITY);
      await uploadStorageObject(thumbPath, thumb);
      const { error } = await client.from(job.table).update({ thumb_path: thumbPath }).eq("id", job.id);
      if (error) throw error;
      completed += 1;
    }
    await loadRemoteData({ reason: "thumb-backfill" });
    if (status) status.textContent = `Created ${completed} small photo ${completed === 1 ? "copy" : "copies"}.`;
    showToast("Small photo copies are ready");
  } catch (error) {
    if (status) {
      status.hidden = false;
      status.textContent = `Stopped after ${completed} of ${jobs.length}. ${error.message}`;
    }
    showToast(`Could not finish small photo copies: ${error.message}`);
  } finally {
    if (button) button.disabled = false;
  }
}

function exportData() {
  if (!isSuperuser()) {
    showToast("Only the owner account can export Savour data.");
    return;
  }

  const blob = new Blob([JSON.stringify(state.data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "plate-log-export.json";
  link.click();
  URL.revokeObjectURL(url);
}

async function dataUrlToFile(dataUrl, filename = "import.jpg") {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  return new File([blob], filename, { type: blob.type || "image/jpeg" });
}

async function importToSupabase(restaurants) {
  const batchId = crypto.randomUUID();
  const uploadedPaths = [];
  const prepared = structuredClone(restaurants);
  setSync("Preparing import", "Uploading referenced photos before the database transaction…");
  try {
    for (const restaurant of prepared) {
      if (restaurant.additionalLocations) {
        restaurant.additionalLocations = additionalLocations(restaurant.additionalLocations);
      }
      if (restaurant.journalSection !== undefined || restaurant.journal_section !== undefined) {
        restaurant.journalSection = normalizeJournalSection(restaurant.journalSection ?? restaurant.journal_section);
      }
      if (restaurant.orderChannels !== undefined || restaurant.order_channels !== undefined) {
        restaurant.orderChannels = normalizeOrderChannels(restaurant.orderChannels ?? restaurant.order_channels);
      }
      if (restaurant.orderedBy !== undefined || restaurant.ordered_by !== undefined) {
        restaurant.orderedBy = restaurantOrderedBy(restaurant);
      }
    }
    if (prepared.some(restaurant => restaurant.additionalLocations?.length)) {
      await requireAdditionalLocationsStorage();
    }
    if (prepared.some(restaurant =>
      restaurantIsOrderIn(restaurant)
      || restaurantIsFastFood(restaurant)
      || restaurantOrderChannels(restaurant).length > 0
      || restaurantOrderedBy(restaurant).length > 0
    )) {
      await requireOrderInStorage();
    }
    for (const restaurant of prepared) {
      restaurant.location ??= '';
      restaurant.cuisine ??= '';
      restaurant.photos = Array.isArray(restaurant.photos) ? restaurant.photos : [];
      restaurant.dishes = Array.isArray(restaurant.dishes) ? restaurant.dishes : [];
      for (const photo of restaurant.photos) {
        if (photo.photo?.startsWith("data:")) {
          const file = await dataUrlToFile(photo.photo, "gallery.jpg");
          photo.photoPath = await uploadRestaurantPhoto(file);
          uploadedPaths.push(photo.photoPath);
        }
        delete photo.photo;
      }
      for (const dish of restaurant.dishes) {
        dish.likedBy = importedDishLikeNames(dish);
        dish.photos = Array.isArray(dish.photos) ? dish.photos.filter(photo => !photo.deletedAt) : [];
        for (const photo of dish.photos) {
          photo.isCover = photo.id === dish.coverPhotoId;
          let file;
          if (photo.photo?.startsWith('data:')) {
            file = await dataUrlToFile(photo.photo, 'dish-gallery.jpg');
          } else if (photo.photoPath) {
            const { data, error } = await client.storage.from(PHOTO_BUCKET).download(photo.photoPath);
            if (error) throw error;
            file = new File([data], 'dish-gallery.jpg', { type: data.type });
          } else {
            throw new Error('A dish photo has no importable image. The import has not been saved.');
          }
          photo.photoPath = await uploadDishPhoto(file);
          uploadedPaths.push(photo.photoPath);
          delete photo.photo;
        }
        if (dish.photo?.startsWith("data:")) {
          const file = await dataUrlToFile(dish.photo, `${dish.name || "dish"}.jpg`);
          dish.photoPath = await uploadDishPhoto(file);
          uploadedPaths.push(dish.photoPath);
        }
        delete dish.photo;
      }
    }
    setSync("Importing", "Writing the checked batch in one database transaction…");
    const { data, error } = await client.rpc("import_foodlog_batch", {
      p_batch_id: batchId,
      p_payload: prepared
    });
    if (error) throw error;
    recordLocalActivity("create", "import_batch", batchId, { restaurantCount: restaurants.length });
    return { batchId, importedCount: Number(data ?? restaurants.length) };
  } catch (error) {
    if (uploadedPaths.length) {
      const cleanup = await client.storage.from(PHOTO_BUCKET).remove(uploadedPaths);
      if (cleanup.error) console.warn("Import orphan cleanup failed", cleanup.error.message);
    }
    throw error;
  }
}

function sessionIdentity(session) {
  const meta = session?.user?.user_metadata ?? {};
  return {
    email: session.user.email.toLowerCase(),
    displayName: meta.full_name || meta.name || meta.display_name || "",
    provider: session.user.app_metadata?.provider || session.user.identities?.[0]?.provider || ""
  };
}

async function loadEditorProfiles() {
  if (!client) {
    state.editorDisplayNames = {};
    return;
  }

  const accountId = state.session?.user?.id ?? '';
  const { data, error } = await client.from("editor_profiles").select("email,display_name");
  if (accountId !== (state.session?.user?.id ?? '')) return;

  if (error) {
    console.warn("editor_profiles load failed", error.message);
    return;
  }

  const before = JSON.stringify(state.editorDisplayNames);
  state.editorDisplayNames = Object.fromEntries(
    (data ?? [])
      .filter((row) => row.display_name?.trim())
      .map((row) => [row.email.toLowerCase(), row.display_name.trim()])
  );
  if (before !== JSON.stringify(state.editorDisplayNames)) {
    lastPaintFingerprint.detail = '';
    render();
  }
}

async function upsertEditorProfile(session) {
  if (!client || !session?.user?.email) return;

  const { email, displayName } = sessionIdentity(session);
  const name = displayName.trim();
  if (!name) return;

  const { error } = await client.from("editor_profiles").upsert(
    { email, display_name: name },
    { onConflict: "email" }
  );

  if (error) {
    console.warn("editor_profiles upsert failed", error.message);
    return;
  }

  state.editorDisplayNames[email] = name;
}

async function registerPendingApproval(session) {
  if (!client || !session?.user?.email || isSuperuser()) return;

  const { email, displayName, provider } = sessionIdentity(session);
  const lastSeenAt = new Date().toISOString();
  const row = {
    email,
    display_name: displayName,
    provider,
    last_seen_at: lastSeenAt
  };

  const { data: existing, error: readError } = await client
    .from("pending_approvals")
    .select("email")
    .eq("email", email)
    .maybeSingle();

  if (readError) {
    console.warn("pending_approvals read failed", readError.message);
    return;
  }

  const write = existing
    ? await client.from("pending_approvals").update(row).eq("email", email)
    : await client.from("pending_approvals").insert(row);

  if (write.error) {
    console.warn("pending_approvals write failed", write.error.message);
  }

  await upsertEditorProfile(session);
}

async function clearPendingApproval(email) {
  if (!client || !email) return;
  await client.from("pending_approvals").delete().eq("email", email.toLowerCase());
}

async function loadAdminData() {
  if (!client || !isSuperuser()) return;

  await loadEditorProfiles();

  const [approvedResult, pendingResult] = await Promise.all([
    client.from("approved_users").select("email,note,created_at").order("created_at", { ascending: true }),
    client.from("pending_approvals").select("email,display_name,provider,requested_at,last_seen_at").order("requested_at", { ascending: false })
  ]);

  if (approvedResult.error || pendingResult.error) {
    setSync("Admin error", approvedResult.error?.message || pendingResult.error?.message);
    return;
  }

  state.approvedUsers = approvedResult.data ?? [];
  state.pendingApprovals = pendingResult.data ?? [];
  renderAdminPanel();
}

function renderAdminPanel() {
  renderPendingApprovals();
  renderApprovedUsers();
}

function renderPendingApprovals() {
  if (!els.pendingList) return;

  if (!state.pendingApprovals.length) {
    els.pendingList.innerHTML = `<li class="muted">No one waiting. New sign-up attempts appear here automatically (even if Google did not finish on their phone).</li>`;
    return;
  }

  els.pendingList.innerHTML = state.pendingApprovals
    .map((row) => {
      const provider = row.provider ? ` · ${escapeHtml(row.provider)}` : "";
      const name = row.display_name ? `${escapeHtml(row.display_name)} · ` : "";
      return `
        <li>
          <span>${name}${escapeHtml(row.email)}${provider}</span>
          <div class="pending-actions">
            <button class="tiny-action" type="button" data-approve-pending="${escapeHtml(row.email)}">Approve</button>
            <button class="tiny-action" type="button" data-deny-pending="${escapeHtml(row.email)}">Deny</button>
          </div>
        </li>`;
    })
    .join("");
}

function renderApprovedUsers() {
  if (!els.approvedList) return;

  if (!state.approvedUsers.length) {
    els.approvedList.innerHTML = `<li class="muted">No approved editors yet.</li>`;
    return;
  }

  els.approvedList.innerHTML = state.approvedUsers
    .map((row) => {
      const isOwner = row.email.toLowerCase() === SUPERUSER_EMAIL;
      const displayName = state.editorDisplayNames[row.email.toLowerCase()];
      const identity = displayName
        ? `<strong>${escapeHtml(displayName)}</strong> <span class="muted">${escapeHtml(row.email)}</span>`
        : `<span>${escapeHtml(row.email)}</span>`;
      return `
        <li>
          <span>${identity}${row.note ? ` · ${escapeHtml(row.note)}` : ""}</span>
          ${
            isOwner
              ? ""
              : `<button class="tiny-action" type="button" data-revoke="${escapeHtml(row.email)}">Remove</button>`
          }
        </li>`;
    })
    .join("");
}

async function grantEditorAccess(email, note = "Approved from Savour") {
  const normalized = email.trim().toLowerCase();

  if (client) {
    const { data: pending } = await client
      .from("pending_approvals")
      .select("display_name")
      .eq("email", normalized)
      .maybeSingle();

    if (pending?.display_name?.trim()) {
      await client.from("editor_profiles").upsert(
        { email: normalized, display_name: pending.display_name.trim() },
        { onConflict: "email" }
      );
      state.editorDisplayNames[normalized] = pending.display_name.trim();
    }
  }

  const { error } = await client.from("approved_users").upsert({ email: normalized, note }, { onConflict: "email" });
  if (error) throw error;
  await clearPendingApproval(normalized);
}

async function addToWaitingList() {
  if (!isSuperuser()) return;

  const email = els.approveEmail.value.trim().toLowerCase();
  if (!email) {
    setFormPending(els.approveForm, false, "Enter an email to add to the waiting list.");
    return;
  }

  const note = els.approveNote.value.trim();
  const { error } = await client.from("pending_approvals").upsert(
    {
      email,
      display_name: note || "",
      provider: "manual",
      last_seen_at: new Date().toISOString()
    },
    { onConflict: "email" }
  );

  if (error) {
    setFormPending(els.approveForm, false, error.message);
    return;
  }

  els.approveForm.reset();
  await loadAdminData();
  showToast(`${email} added to waiting list`);
}

async function approveUser(event) {
  event.preventDefault();
  if (!isSuperuser()) return;

  const email = els.approveEmail.value.trim().toLowerCase();
  if (!email) {
    setFormPending(els.approveForm, false, "Enter an email to pre-approve, or use Approve below.");
    return;
  }

  const note = els.approveNote.value.trim() || "Pre-approved by owner";

  try {
    await grantEditorAccess(email, note);
    els.approveForm.reset();
    await loadAdminData();
    showToast(`${email} can now edit`);
  } catch (error) {
    setFormPending(els.approveForm, false, error.message);
  }
}

async function approvePending(email) {
  if (!isSuperuser()) return;

  try {
    await grantEditorAccess(email, "Approved after sign-in request");
    await loadAdminData();
    showToast(`${email} approved`);
  } catch (error) {
    showToast(`Approval failed: ${error.message}`);
  }
}

async function denyPending(email) {
  if (!isSuperuser()) return;
  if (!(await confirmAction({
    title: "Deny access",
    message: `Deny access for ${email}? They can sign in again to request later.`,
    confirmLabel: "Deny access"
  }))) return;

  const { error } = await client.from("pending_approvals").delete().eq("email", email.toLowerCase());

  if (error) {
    showToast(`Could not deny access: ${error.message}`);
    return;
  }

  await loadAdminData();
  showToast(`${email} denied`);
}

async function revokeUser(email) {
  if (!isSuperuser()) return;
  if (!(await confirmAction({
    title: "Remove edit access",
    message: `Remove edit access for ${email}?`,
    confirmLabel: "Remove access"
  }))) return;

  const { error } = await client.from("approved_users").delete().eq("email", email.toLowerCase());

  if (error) {
    showToast(`Could not remove access: ${error.message}`);
    return;
  }

  await loadAdminData();
  showToast(`${email} removed`);
}

function importData(file) {
  if (!isSuperuser()) {
    showToast("Only the owner account can import Savour data.");
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const raw = JSON.parse(String(reader.result));
      const validation = validateImportPayload(raw);
      const lookupImport = validation.valid ? normalizeImportedLookups(raw, { location: lookupCatalog('location'), cuisine: lookupCatalog('cuisine') }) : null;
      const parsed = lookupImport?.restaurants ?? raw;
      const duplicates = Array.isArray(parsed) ? findRestaurantDuplicates(parsed, activeRecords(state.data)) : [];
      state.pendingImport = { restaurants: parsed, validation, duplicates };
      const destinationOptions = canUseSupabase && state.canEdit
        ? `<label class="import-choice"><input type="radio" name="importDestination" value="cloud" checked /> Add to the shared staging/cloud log transactionally</label>
           <label class="import-choice"><input type="radio" name="importDestination" value="local-merge" /> Merge into this browser only</label>
           <label class="import-choice"><input type="radio" name="importDestination" value="local-replace" /> Replace this browser’s local log (existing import behavior)</label>`
        : `<label class="import-choice"><input type="radio" name="importDestination" value="local-merge" checked /> Merge into this browser</label>
           <label class="import-choice"><input type="radio" name="importDestination" value="local-replace" /> Replace this browser’s local log (existing import behavior)</label>`;
      els.importPreviewBody.innerHTML = `
        <div class="import-summary">
          <strong>${Array.isArray(parsed) ? parsed.length : 0} restaurants</strong>
          <span>${validation.errors.length} validation ${validation.errors.length === 1 ? "issue" : "issues"}</span>
          <span>${duplicates.length} possible ${duplicates.length === 1 ? "duplicate" : "duplicates"}</span>
        </div>
        ${lookupImport?.changes.length ? `<p>${lookupImport.changes.length} location/cuisine spellings will use existing names. No fuzzy matches are merged.</p><ul>${lookupImport.changes.map(change => `<li>${escapeHtml(change.from)} → ${escapeHtml(change.to)}</li>`).join('')}</ul>` : ''}
        ${validation.errors.length ? `<div class="import-errors" role="alert"><h3>Fix these issues first</h3><ul>${validation.errors.map((error) => `<li>${escapeHtml(error)}</li>`).join("")}</ul></div>` : ""}
        ${duplicates.length ? `<div class="import-duplicates"><h3>Possible duplicates</h3><ul>${duplicates.map((duplicate) => `<li>${escapeHtml(duplicate.name)} · ${escapeHtml(duplicate.location)}</li>`).join("")}</ul><label class="import-choice"><input id="importAcknowledgeDuplicates" type="checkbox" /> I reviewed these duplicates and want to continue.</label></div>` : ""}
        <fieldset><legend>Import destination</legend>${destinationOptions}</fieldset>
      `;
      els.confirmImportButton.disabled = !validation.valid;
      els.importPreviewModal.showModal();
    } catch (error) {
      state.pendingImport = null;
      showToast(error?.message || "That file does not look like a Savour export.");
    }
  };
  reader.readAsText(file);
}

async function confirmImport() {
  const pending = state.pendingImport;
  if (!pending?.validation.valid) return;
  if (pending.duplicates.length && !document.querySelector("#importAcknowledgeDuplicates")?.checked) {
    showToast("Review and acknowledge the possible duplicates first.");
    return;
  }
  const destination = document.querySelector('input[name="importDestination"]:checked')?.value;
  if (!destination) return;
  els.confirmImportButton.disabled = true;
  els.confirmImportButton.setAttribute("aria-busy", "true");
  try {
    if (destination === "cloud") {
      await importToSupabase(pending.restaurants);
      await loadRemoteData();
    } else if (destination === "local-replace") {
      state.data = structuredClone(pending.restaurants);
      state.selectedId = activeRecords(state.data)[0]?.id ?? null;
      state.data.forEach(canonicalizeRestaurantLookups);
      saveLocalData();
      recordLocalActivity("update", "local_import", "replace", { restaurantCount: state.data.length });
    } else {
      const existingIds = new Set(state.data.map((restaurant) => restaurant.id));
      const incoming = structuredClone(pending.restaurants).map((restaurant) => ({
        ...restaurant,
        id: restaurant.id && !existingIds.has(restaurant.id) ? restaurant.id : crypto.randomUUID()
      }));
      state.data = [...incoming, ...state.data];
      state.data.forEach(canonicalizeRestaurantLookups);
      state.selectedId = incoming[0]?.id ?? state.selectedId;
      saveLocalData();
      recordLocalActivity("create", "local_import", crypto.randomUUID(), { restaurantCount: incoming.length });
    }
    state.pendingImport = null;
    els.importPreviewModal.close();
    render();
    showToast("Import completed");
  } catch (error) {
    showToast(`Import failed: ${error.message}`);
  } finally {
    els.confirmImportButton.disabled = false;
    els.confirmImportButton.removeAttribute("aria-busy");
  }
}

let authMode = 'signin';
let authBusy = false;
let authReturnFocus = null;
let confirmationEmail = '';
let confirmationSentAt = 0;
function authStatus(message = '', error = false) {
  const status = document.querySelector('#authStatus');
  status.textContent = message;
  status.hidden = !message;
  status.classList.toggle('auth-error', error);
  status.setAttribute('role', error ? 'alert' : 'status');
}
function setAuthMode(mode) {
  if (authBusy) return;
  authMode = mode;
  const signup = mode === 'signup';
  document.querySelector('#authTitle').textContent = signup ? 'Create your account' : 'Sign in to Savour';
  document.querySelector('#authSignInMode').setAttribute('aria-pressed', String(!signup));
  document.querySelector('#authSignUpMode').setAttribute('aria-pressed', String(signup));
  document.querySelector('#authSubmitButton').textContent = signup ? 'Create account' : 'Sign in';
  els.passwordInput.autocomplete = signup ? 'new-password' : 'current-password';
  els.passwordInput.minLength = signup ? 8 : 1;
  els.passwordInput.value = '';
  els.passwordInput.type = 'password';
  document.querySelector('#showAuthPassword').textContent = 'Show';
  document.querySelector('#showAuthPassword').setAttribute('aria-label', 'Show password');
  document.querySelector('#showAuthPassword').setAttribute('aria-pressed', 'false');
  document.querySelector('#authPasswordHint').hidden = !signup;
  document.querySelector('#resendSignupEmail').hidden = true;
  authStatus();
}
function openAuthModal() {
  if (!client || state.session) return;
  if (!document.querySelector('#authModal').open) authReturnFocus = document.activeElement;
  closeAccountMenu();
  els.settingsModal?.close();
  const dialog = document.querySelector('#authModal');
  if (!dialog.open) dialog.showModal();
  syncSegmentedPills(["authMode"], { immediate: true });
  const modalGoogleSlot = document.querySelector('#googleSignInSlot');
  if (googleAuth?.isEnabled() && modalGoogleSlot) {
    void googleAuth.mountButton(modalGoogleSlot, els.googleSignInButton);
  }
}
function closeAuthModal() {
  document.querySelector('#authModal').close();
}
function authPending(pending) {
  authBusy = pending;
  document.querySelector('#authModal').setAttribute('aria-busy', String(pending));
  document.querySelectorAll('#authModal button:not(#closeAuthModal), #authModal input, #guestGoogleSignInButton').forEach(control => { control.disabled = pending; });
}
function friendlyEmailAuthError(error) {
  if (error?.code === 'invalid_credentials') return 'Email or password is incorrect. Try again, or choose Create account if you are new.';
  if (error?.code === 'email_not_confirmed') return 'Confirm your email before signing in. You can resend the confirmation below.';
  if (/rate.*limit|too many/i.test(error?.message || '')) return 'Too many attempts. Please wait a little before trying again.';
  if (error?.code === 'signup_disabled') return 'Account creation is currently unavailable. Please contact the owner.';
  return error?.message || 'Could not connect. Please try again.';
}
async function signIn(event) {
  event.preventDefault();
  if (!client || authBusy) return;
  const email = els.emailInput.value.trim().toLowerCase();
  const password = els.passwordInput.value;
  const signup = authMode === 'signup';
  authPending(true);
  authStatus(signup ? 'Creating your account…' : 'Signing in…');
  try {
    const result = await withTimeout(signup
      ? client.auth.signUp({ email, password, options: { emailRedirectTo: getAuthRedirectUrl() } })
      : client.auth.signInWithPassword({ email, password }), 15000, 'This is taking too long. Check your connection and try again.');
    if (result.error) throw result.error;
    els.passwordInput.value = '';
    if (result.data?.session) {
      await refreshAccess(result.data.session);
      void loadRemoteData();
      closeAuthModal();
      showToast(state.canEdit ? 'Signed in. Editing access is ready' : 'Signed in. Waiting for editing approval');
    } else if (signup) {
      confirmationEmail = email;
      confirmationSentAt = Date.now();
      authStatus(`Check your email. If an account can be created for ${email}, you will receive a confirmation link. Open it in this browser, then sign in. Editing still needs owner approval.`);
      document.querySelector('#resendSignupEmail').hidden = false;
      document.querySelector('#authStatus').focus();
    } else throw new Error('Sign-in did not complete. Please try again.');
  } catch (error) {
    authStatus(friendlyEmailAuthError(error), true);
    if (error?.code === 'email_not_confirmed') {
      confirmationEmail = email;
      document.querySelector('#resendSignupEmail').hidden = false;
    }
    document.querySelector('#authStatus').focus();
  } finally { authPending(false); }
}
async function resendConfirmation() {
  if (!client || authBusy || !confirmationEmail) return;
  if (Date.now() - confirmationSentAt < 60000) { authStatus('Please wait one minute before requesting another confirmation email.'); return; }
  authPending(true);
  try {
    const { error } = await withTimeout(client.auth.resend({ type: 'signup', email: confirmationEmail, options: { emailRedirectTo: getAuthRedirectUrl() } }), 15000, 'Could not send the email. Check your connection and try again.');
    if (error) throw error;
    confirmationSentAt = Date.now();
    authStatus('If confirmation is needed, a new link is on its way. Check your inbox and spam folder.');
  } catch (error) { authStatus(friendlyEmailAuthError(error), true); }
  finally { authPending(false); }
}
async function handleGoogleIdToken(token, nonce) {
  if (!client || authBusy || !token) return;
  const opener = document.querySelector('#authModal').open ? authReturnFocus : document.activeElement;
  authPending(true);
  setSync('Signing in with Google', 'Checking your editing access…');
  authStatus('Signing in with Google…');
  try {
    const { data, error } = await withTimeout(
      client.auth.signInWithIdToken({ provider: 'google', token, nonce }),
      15000,
      'Google sign-in timed out. Check your connection and try again.'
    );
    if (error) throw error;
    if (data?.session) {
      await refreshAccess(data.session);
      void loadRemoteData();
      closeAuthModal();
      showToast(state.canEdit ? 'Signed in. Editing access is ready' : 'Signed in. Waiting for editing approval');
    } else {
      throw new Error('Google sign-in did not complete. Please try again.');
    }
  } catch (error) {
    openAuthModal();
    authReturnFocus = opener;
    authStatus(error.message || 'Could not sign in with Google. Please try again.', true);
    document.querySelector('#authStatus').focus();
  } finally {
    authPending(false);
    void googleAuth?.refreshButtons?.({ rotateNonce: true });
  }
}

async function signInWithGoogle() {
  if (!client || authBusy) return;
  const opener = document.querySelector('#authModal').open ? authReturnFocus : document.activeElement;
  if (googleAuth?.isEnabled() && typeof client.auth.signInWithIdToken === 'function') {
    const prompted = await googleAuth.promptOneTap();
    if (prompted.handled) return;
  }
  authPending(true);
  setSync('Opening Google', 'New accounts still need owner approval to edit.');
  authStatus('Opening Google…');
  try {
    const { error } = await withTimeout(client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: getAuthRedirectUrl(), queryParams: { prompt: 'select_account' } } }), 15000, 'Google did not open. Check your connection and try again.');
    if (error) throw error;
  } catch (error) {
    openAuthModal();
    authReturnFocus = opener;
    authStatus(error.message || 'Could not open Google. Please try again.', true);
    document.querySelector('#authStatus').focus();
  } finally { authPending(false); }
}

async function signOut() {
  if (!client) return;

  setSync("Signing out", "Clearing your session…");
  const { error } = await client.auth.signOut();

  if (error) {
    setSync("Sign out failed", error.message);
    return;
  }

  googleAuth?.resetNonce?.();
  await refreshAccess(null);
  await loadRemoteData();
}

async function refreshAccess(session) {
  const accessGeneration = ++refreshAccessGeneration;
  const previousEmail = editorEmail();
  const previousCanEdit = state.canEdit;
  const nextEmail = session?.user?.email?.toLowerCase() ?? "";
  const accessUserId = session?.user?.id ?? "";
  const changedAccount = (state.session?.user?.id ?? "") !== accessUserId || previousEmail !== nextEmail;
  const keepVerifiedAccess = previousCanEdit && !changedAccount;
  if (changedAccount && canUseSupabase) {
    recentSearches = [];
    hideRecentSearches();
    state.remoteReady = false;
    state.data = loadLocalData();
    state.dataVersion += 1;
    state.pendingApprovals = [];
    if (!state.data.some(row => row.id === state.selectedId)) {
      state.selectedId = null;
      state.desktopDetailOpen = state.mobileDetailOpen = false;
    }
  }
  state.authResolved = true;
  if (previousEmail !== nextEmail) state.accessResolved = false;
  if ((state.session?.user?.id ?? '') !== (session?.user?.id ?? '')) optionalLikesController?.abort();
  state.session = session;
  void refreshPhotoRecoveryStatus({ announce: Boolean(session) });
  state.canEdit = keepVerifiedAccess;
  state.checkingAccess = Boolean(session?.user?.email);

  if (!client || !session?.user?.email) {
    state.accessResolved = true;
    state.checkingAccess = false;
    state.accessError = null;
    state.pendingApprovals = [];
    render();
    return { ok: true, canEdit: false };
  }

  render();

  const email = session.user.email.toLowerCase();
  let result;
  const controller = new AbortController();
  try {
    result = await withTimeout(
      abortableQuery(client.from("approved_users").select("email").eq("email", email).maybeSingle(), controller.signal),
      ACCESS_CHECK_TIMEOUT_MS,
      "The edit-access check timed out."
    );
  } catch (error) {
    controller.abort();
    if (accessGeneration !== refreshAccessGeneration || state.session?.user?.id !== accessUserId) {
      return { ok: false, canEdit: state.canEdit, stale: true };
    }
    state.checkingAccess = false;
    state.accessError = `${error.message} Tap Refresh log to try again.`;
    state.accessResolved = true;
    render();
    return { ok: false, canEdit: state.canEdit, error: error.message };
  }

  if (accessGeneration !== refreshAccessGeneration || state.session?.user?.id !== accessUserId) {
    return { ok: false, canEdit: state.canEdit, stale: true };
  }

  const { data, error } = result;

  state.checkingAccess = false;
  state.accessResolved = true;

  if (error) {
    state.accessError = `${error.message} Tap Refresh log to try again.`;
    render();
    return { ok: false, canEdit: state.canEdit, error: error.message };
  }

  state.accessError = null;
  state.lastAccessCheckedAt = Date.now();
  if (data) {
    state.canEdit = true;
    if (!keepVerifiedAccess && accessUserId) restoreEditorCache();
    void clearPendingApproval(email);
    void upsertEditorProfile(session);
    void syncPendingOperations();
  } else {
    if (state.canEdit) {
      state.data = loadLocalData();
      state.dataVersion += 1;
    }
    state.canEdit = false;
    void registerPendingApproval(session);
  }

  render();
  if (isSuperuser()) void loadAdminData();
  return { ok: true, canEdit: state.canEdit };
}

async function refreshLog({ announce = true } = {}) {
  if (state.refreshing) return;
  const hadEditAccess = state.canEdit;
  state.refreshing = true;
  render();
  if (announce) closeAccountMenu();

  try {
    const accessResult = canUseSupabase
      ? await refreshAccess(state.session)
      : { ok: true, canEdit: true };
    const dataResult = canUseSupabase
      ? await loadRemoteData({ reason: "manual" })
      : (() => {
          const cached = loadLocalData();
          if (JSON.stringify(cached) !== JSON.stringify(state.data)) {
            state.data = cached;
            state.dataVersion += 1;
            render();
          }
          return { ok: true };
        })();

    if (announce) browseOrder.accept();
    if (!announce) return;
    if (!accessResult.ok || !dataResult.ok) {
      showToast("Refresh could not finish. Check your connection and try again.");
    } else if (!hadEditAccess && accessResult.canEdit) {
      showToast("Editing access is ready");
    } else {
      showToast("Log is up to date");
    }
  } finally {
    state.refreshing = false;
    render();
  }
}

function refreshAccessWhenStale() {
  if (
    !canUseSupabase ||
    !state.session ||
    state.refreshing ||
    (state.lastAccessCheckedAt && Date.now() - state.lastAccessCheckedAt < ACCESS_RECHECK_INTERVAL_MS)
  ) return;
  void refreshLog({ announce: false });
}

async function establishSession() {
  const { code, error, errorCode, errorDescription } = authParamsFromUrl();

  if (error || errorDescription) {
    throw new Error(friendlyAuthError(errorDescription || error, errorCode));
  }

  if (code) {
    // detectSessionInUrl exchanges the PKCE code when getSession runs (code must still be in the URL).
    const { data, error: sessionError } = await withTimeout(
      client.auth.getSession(),
      20000,
      "Google sign-in timed out. Please try again."
    );
    if (sessionError) throw sessionError;
    if (data.session) return data.session;

    throw new Error(
      "Google sign-in did not complete. Tap Continue with Google again in this browser (same tab, not a shared link)."
    );
  }

  const { data, error: sessionError } = await withTimeout(
    client.auth.getSession(),
    8000,
    "Could not restore your session."
  );
  if (sessionError) throw sessionError;
  return data.session;
}

function queueAuthEvent(event, session) {
  // Never await Supabase auth calls inside onAuthStateChange — it can deadlock getSession.
  setTimeout(() => {
    void handleAuthEvent(event, session);
  }, 0);
}

async function handleAuthEvent(event, session) {
  if (!authBootDone) return;

  if (event === "SIGNED_OUT") {
    await refreshAccess(null);
    if (initialLoadDone) void loadRemoteData();
    return;
  }

  if (event === "INITIAL_SESSION") return;

  await refreshAccess(session);
  maybeOpenSharedRestaurant();

  if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
    void loadRemoteData();
  }
}

function startRealtimeSync() {
  if (!client || realtimeChannel) return;

  const watch = (table) => ({
    event: "*",
    schema: "public",
    table
  });

  realtimeChannel = client
    .channel("plate-log-changes")
    .on("postgres_changes", watch("restaurants"), (payload) => queueRemoteLoad("realtime", payload, "restaurants"))
    .on("postgres_changes", watch("dishes"), (payload) => queueRemoteLoad("realtime", payload, "dishes"))
    .on("postgres_changes", watch("restaurant_photos"), (payload) => queueRemoteLoad("realtime", payload, "restaurant_photos"))
    .on("postgres_changes", watch("dish_photos"), (payload) => queueRemoteLoad("realtime", payload, "dish_photos"))
    .on("postgres_changes", watch("dish_photo_removals"), (payload) => queueRemoteLoad("realtime", payload, "dish_photo_removals"))
    .on("postgres_changes", watch("restaurant_ratings"), (payload) => queueRemoteLoad("realtime", payload, "restaurant_ratings"))
    .on("postgres_changes", watch("restaurant_want_to_go"), (payload) => queueRemoteLoad("realtime", payload, "restaurant_want_to_go"))
    .on("postgres_changes", watch("dish_like_changes"), (payload) => queueRemoteLoad("realtime", payload, "dish_like_changes"))
    .on("postgres_changes", watch("dish_ratings"), (payload) => queueRemoteLoad("realtime", payload, "dish_ratings"))
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "pending_approvals" },
      () => {
        if (isSuperuser()) loadAdminData();
      }
    )
    .subscribe();
}

async function boot() {
  const { error: urlAuthError } = readAuthCallbackFromUrl();
  const finishingOAuth = hasOAuthCallbackInUrl();
  startNavigation();
  void restoreQueuedPhotos();

  render();
  if (urlAuthError) {
    setSync("Sign-in failed", urlAuthError);
    if (canUseSupabase) { openAuthModal(); authStatus(urlAuthError, true); }
    stripAuthParamsFromUrl();
  } else if (finishingOAuth && canUseSupabase) {
    setSync("Signing in", "Finishing sign-in…");
  }

  if (!canUseSupabase) {
    void resumeQueuedPhotoUploads();
    maybeOpenSharedRestaurant();
    return;
  }

  client.auth.onAuthStateChange((event, session) => {
    queueAuthEvent(event, session);
  });

  let bootPrefetch = null;
  try {
    if (urlAuthError) {
      authBootDone = true;
      state.authResolved = true;
      state.loading = false;
      initialPlacePending = false;
      render();
      return;
    }

    // Overlap public-read collection and want-to-go totals with session/access checks
    // when not returning from an OAuth callback. Edit/access UI still waits for
    // refreshAccess() before exposing any account controls (DATA-01).
    if (!finishingOAuth) {
      const prefetchController = new AbortController();
      const restaurantsPromise = fetchRestaurantCollection(null, prefetchController.signal);
      // Wrap Supabase PostgrestFilterBuilder thenable in a real Promise so it starts immediately and supports .catch().
      const wantTotalsPromise = Promise.resolve(abortableQuery(client.rpc("get_want_to_go_totals"), prefetchController.signal));
      restaurantsPromise.catch(() => {});
      wantTotalsPromise.catch(() => {});
      bootPrefetch = { controller: prefetchController, restaurantsPromise, wantTotalsPromise };
    }

    const session = await establishSession();
    stripAuthParamsFromUrl();

    await refreshAccess(session);
    authBootDone = true;
    maybeOpenSharedRestaurant();

    if (!initialLoadDone) {
      initialLoadDone = true;
      const prefetched = bootPrefetch;
      bootPrefetch = null;
      void loadRemoteData({ prefetched });
    } else if (bootPrefetch) {
      bootPrefetch.controller.abort();
      bootPrefetch = null;
    }

    startRealtimeSync();
  } catch (error) {
    bootPrefetch?.controller.abort();
    bootPrefetch = null;
    stripAuthParamsFromUrl();
    authBootDone = true;
    state.authResolved = true;
    state.loading = false;
    initialPlacePending = false;
    const recoveryMessage = await recoverExpiredSession(client.auth, error);
    if (recoveryMessage) {
      await refreshAccess(null);
      state.remoteReady = false;
      render();
      setSync("Session expired", recoveryMessage);
    } else {
      render();
      setSync("Sign-in failed", friendlySessionError(error));
    }
  }
}

document.querySelector("#quickAddButton").addEventListener("click", () => openRestaurantModal());
els.dockAddButton?.addEventListener("click", (event) => {
  const addButton = event.detail > 0 && phoneChoiceLayout.matches && !prefersReducedMotion()
    ? event.currentTarget
    : null;
  openRestaurantModal(null, { addButton });
});
document.querySelector("#exportButton").addEventListener("click", exportData);
document.querySelector("#createPhotoThumbsButton")?.addEventListener("click", () => void createMissingPhotoThumbs());
document.querySelector("#closeRestaurantModal").addEventListener("click", (event) => {
  closeRestaurantModal({ returnToAddButton: event.detail > 0 });
});
bindFabSheetLifecycle(els.restaurantModal);
bindFabSheetLifecycle(els.dishModal);
bindFabSheetLifecycle(els.restaurantRatingModal);
document.querySelector("#deleteRestaurantButton").addEventListener("click", deleteRestaurant);
// Theme choices stay open so the change is visible, like a segmented control.
els.accountMenu?.addEventListener("click", (event) => {
  const choice = event.target.closest("[data-theme-choice]");
  if (choice) {
    if (themePreference() !== choice.dataset.themeChoice) triggerHaptic("selection", { event });
    setThemePreference(choice.dataset.themeChoice);
  }
  const layout = event.target.closest("[data-mobile-layout]");
  if (layout) setMobileLayout(layout.dataset.mobileLayout, { animate: event.detail !== 0, event });
});
els.accountSignOutButton?.addEventListener("click", () => {
  closeAccountMenu();
  els.signOutButton?.click();
});
document.querySelector('#applyBrowseOrder').addEventListener('click', () => {
  browseOrder.accept();
  render();
  document.querySelector('.restaurant-row .restaurant-card-open')?.focus({ preventScroll: true });
});
els.refreshLogButton?.addEventListener("click", () => void refreshLog());
els.accountMenu?.addEventListener("beforetoggle", (event) => {
  els.accountMenuButton?.setAttribute("aria-expanded", String(event.newState === "open"));
});
els.accountMenu?.addEventListener("toggle", (event) => {
  if (event.newState !== "open") return;
  syncSegmentedPills(["themeChoice", "mobileLayoutMenu"], { immediate: true });
  requestAnimationFrame(() => els.accountMenu?.querySelector('[role="menuitem"]:not([hidden])')?.focus());
});
els.accountMenu?.addEventListener("keydown", (event) => {
  const items = Array.from(els.accountMenu.querySelectorAll('[role^="menuitem"]:not([hidden])')).filter((el) => el.getClientRects().length > 0);
  if (!items.length) return;
  const currentIndex = items.indexOf(document.activeElement);
  let nextIndex = currentIndex;
  if (event.key === "ArrowDown") nextIndex = (currentIndex + 1 + items.length) % items.length;
  else if (event.key === "ArrowUp") nextIndex = (currentIndex - 1 + items.length) % items.length;
  else if (event.key === "Home") nextIndex = 0;
  else if (event.key === "End") nextIndex = items.length - 1;
  else return;
  event.preventDefault();
  items[nextIndex]?.focus();
});
document.querySelector('#dishDetailsForm').addEventListener('submit', saveDishDetails);
document.querySelector('#closeDishDetails').addEventListener('click', closeDishDetails);
document.querySelector('#dishDetailsModal').addEventListener('cancel', event => { event.preventDefault(); closeDishDetails(); });
bindBackdropDismiss(document.querySelector('#dishDetailsModal'), closeDishDetails);
document.querySelector('#dishDetailsName').addEventListener('input', () => {
  document.querySelector('#dishDetailsSeparate').checked = false;
  document.querySelector('#dishDetailsDuplicate').hidden = true;
});
document.querySelector("#closeDishModal").addEventListener("click", (event) => {
  closeDishModal({ returnToAddButton: event.detail > 0 });
});
document.querySelector("#deleteDishButton").addEventListener("click", deleteDish);
document.querySelector("#closeRestaurantRatingModal")?.addEventListener("click", (event) => {
  closeRestaurantRatingModal({ returnToAddButton: event.detail > 0 });
});
els.restaurantRatingForm?.addEventListener("submit", saveRestaurantRating);
els.restaurantRatingForm?.addEventListener('input', saveRestaurantReviewDraft);
els.restaurantRatingForm?.addEventListener('change', saveRestaurantReviewDraft);
document.querySelector('#discardRestaurantReviewDraft').addEventListener('click', () => {
  const id = restaurantRatingRestaurantId;
  clearRestaurantReviewDraft();
  openRestaurantRatingModal(id);
});

const reviewActionSheet = document.querySelector('#reviewActionSheet');
reviewActionSheet.addEventListener('cancel', event => { event.preventDefault(); closeOwnReviewActions(); });
bindBackdropDismiss(reviewActionSheet, closeOwnReviewActions);
document.querySelector('#cancelReviewActions').addEventListener('click', closeOwnReviewActions);
document.querySelector('#editOwnReview').addEventListener('click', () => {
  const context = closeOwnReviewActions({ restoreFocus: false });
  if (!ownReviewRecord(context)) return;
  if (context.type === 'dish') openDishReviewModal(context.id);
  else openRestaurantRatingModal(context.id);
});
document.querySelector('#trashOwnReview').addEventListener('click', async event => {
  const context = reviewActionContext;
  if (!context) return;
  const button = event.currentTarget;
  button.disabled = true;
  try {
    if (context.moderation) {
      if (reviewActionSheet.open) closeOwnReviewActions({ restoreFocus: false });
      if (context.type === 'dish') await removeDishRating(context.id, context.email);
      else await removeRating(context.email);
      return;
    }
    await trashOwnReview(context);
    if (context.type === 'dish') closeDishReviewsSheet({ restoreFocus: false });
    if (reviewActionSheet.open) closeOwnReviewActions();
    const key = context.type === 'dish' ? dishReviewDraftKey(context.id, context.email) : `foodlog-restaurant-review-draft-v1:${context.email.toLowerCase()}:${context.id}`;
    sessionStorage.removeItem(key);
  } catch (error) { showToast(`Could not move review to Trash: ${error.message}`); }
  finally { button.disabled = false; }
});
[els.detailPanel, els.dishReviewsBody].forEach(root => bindOwnReviewPress(root, openOwnReviewActions));
els.trashMyRestaurantRating?.addEventListener("click", trashMyRestaurantRating);
document.querySelector("#closeDishReviewModal")?.addEventListener("click", closeDishReviewModal);
els.dishReviewForm?.addEventListener("submit", saveDishReview);
els.trashMyDishReview?.addEventListener("click", trashMyDishReview);
document.querySelectorAll("[data-nav]").forEach((button) => {
  button.addEventListener("click", () => {
    const nav = button.dataset.nav;
    if (nav === "grid" || nav === "split") setDesktopLayout(nav);
    else setActiveSurface(nav);
  });
});
els.desktopDetailScrim?.addEventListener("click", () => closeDesktopDetail());
els.trashButton?.addEventListener("click", () => {
  closeAccountMenu();
  openTrash();
});
els.closeTrashModal?.addEventListener("click", () => els.trashModal.close());
els.trashModal?.addEventListener("click", (event) => {
  if (event.target === els.trashModal) {
    els.trashModal.close();
    return;
  }
  const restore = event.target.closest("[data-restore-type]");
  if (restore) void restoreTrashItem(restore.dataset.restoreType, restore.dataset.restoreId);
});
els.closeImportPreviewModal?.addEventListener("click", () => {
  state.pendingImport = null;
  els.importPreviewModal.close();
});
els.confirmImportButton?.addEventListener("click", confirmImport);
document.querySelector('#guestEmailSignInButton').addEventListener('click', openAuthModal);
document.querySelector('#settingsSignInButton').addEventListener('click', openAuthModal);
document.querySelector('#guestGoogleSignInButton').addEventListener('click', signInWithGoogle);
document.querySelector('#guestRefreshAccessButton').addEventListener('click', () => { void refreshLog(); });
document.querySelector('#authSignInMode').addEventListener('click', () => setAuthMode('signin'));
document.querySelector('#authSignUpMode').addEventListener('click', () => setAuthMode('signup'));
document.querySelector('#resendSignupEmail').addEventListener('click', resendConfirmation);
document.querySelector('#closeAuthModal').addEventListener('click', closeAuthModal);
bindBackdropDismiss(document.querySelector('#authModal'), () => { if (!authBusy) closeAuthModal(); });
document.querySelector('#authModal').addEventListener('close', () => {
  els.passwordInput.value = '';
  afterDialogFocusRestore(() => {
    const target = authReturnFocus?.isConnected && authReturnFocus.getClientRects().length ? authReturnFocus : els.accountMenuButton;
    target?.focus({ preventScroll: true });
  });
});
document.querySelector('#showAuthPassword').addEventListener('click', event => {
  const show = els.passwordInput.type === 'password';
  els.passwordInput.type = show ? 'text' : 'password';
  event.currentTarget.textContent = show ? 'Hide' : 'Show';
  event.currentTarget.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  event.currentTarget.setAttribute('aria-pressed', String(show));
});
els.authForm.addEventListener("submit", signIn);
els.googleSignInButton.addEventListener("click", signInWithGoogle);
els.signOutButton.addEventListener("click", signOut);
els.syncPanelToggle?.addEventListener("click", () => {
  const open = !els.syncPanel?.classList.contains("sync-panel--expanded");
  setSyncPanelExpanded(open);
});
els.mobileSignInButton?.addEventListener("click", () => {
  openAuthModal();
});
els.retryMapButton?.addEventListener("click", () => {
  if (els.mapHint) els.mapHint.textContent = "Loading the map…";
  els.retryMapButton.hidden = true;
  void renderMapView();
});
let resizeRenderTimer = null;
window.addEventListener("resize", () => {
  // Mobile browsers fire "resize" whenever the URL bar shows/hides while scrolling — that only
  // changes the height. Re-rendering on those events rebuilt the list mid-scroll and made the
  // page jump. Only re-render when the width actually changes, and debounce to stay smooth.
  const width = window.innerWidth;
  if (width === lastLayoutWidth) return;
  const changedLayout = (width <= 980) !== (lastLayoutWidth <= 980);
  if (changedLayout) {
    const detailOpen = state.mobileDetailOpen || state.desktopDetailOpen;
    state.mobileDetailOpen = width <= 980 && detailOpen;
    state.desktopDetailOpen = width > 980 && detailOpen && state.desktopLayout === "grid" && state.activeSurface === "places";
  }
  lastLayoutWidth = width;
  clearTimeout(resizeRenderTimer);
  // Keep dock visibility and its reserved space in sync with the CSS breakpoint.
  if (changedLayout) render();
  else resizeRenderTimer = setTimeout(render, 150);
});

buildStarInputs();
[els.restaurantForm, els.dishForm, els.restaurantRatingForm, els.dishReviewForm, els.playlistManageForm, els.playlistCreateForm].forEach((form) => {
  form?.addEventListener("input", () => dirtyForms.add(form));
});
window.addEventListener("beforeunload", (event) => {
  if (!dirtyForms.size) return;
  event.preventDefault();
  event.returnValue = "";
});
els.restaurantForm.addEventListener("submit", saveRestaurant);
els.restaurantForm.addEventListener("input", () => {
  clearFormValidation(els.restaurantForm, els.restaurantErrorSummary);
  saveRestaurantDraft();
});
els.restaurantForm.addEventListener("change", saveRestaurantDraft);
els.restaurantForm.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
});
els.nameInput.addEventListener("input", () => {
  scheduleRestaurantDuplicateCheck();
  syncRestaurantLiveCover();
});
document.querySelector("#restaurantCoverCameraButton")?.addEventListener("click", () => {
  document.querySelector("#restaurantCameraPhotos")?.click();
});
document.querySelector("#restaurantCoverPhotoButton")?.addEventListener("click", () => {
  document.querySelector("#restaurantCapturePhotos")?.click();
});
document.querySelector("#restaurantCoverRemoveButton")?.addEventListener("click", async () => {
  const active = restaurantPhotoQueue[0];
  if (!active) return;
  await removeQueuedPhoto(restaurantPhotoQueue, active, document.querySelector("#restaurantCapturePreview"));
  if (!restaurantPhotoQueue.length) {
    document.querySelector("#restaurantCoverPhotoButton")?.focus({ preventScroll: true });
  }
});
els.locationSelect.addEventListener("input", scheduleRestaurantDuplicateCheck);
els.locationInput.addEventListener("input", scheduleRestaurantDuplicateCheck);
els.restaurantDuplicateList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-duplicate-open-id]");
  if (!button) return;
  const restaurantId = button.dataset.duplicateOpenId;
  const restaurant = state.data.find((item) => item.id === restaurantId);
  if (!restaurant) {
    showToast("Refresh the log, then open the existing place");
    return;
  }
  closeRestaurantModal();
  pendingRestaurantOpen = null;
  detailRecentlyClosedUntil = 0;
  setDetailCloseCommitted(false);
  mobileListScrollY = window.scrollY;
  const targetSection = restaurantSection(restaurant);
  if (state.section !== targetSection) {
    state.section = targetSection;
    state.activeSurface = "places";
    state.panelView = "list";
    syncPrimaryNavUI();
  }
  if (window.innerWidth > 980 && state.desktopLayout === "grid") {
    state.activeSurface = "places";
    state.panelView = "list";
    syncPrimaryNavUI();
    openRestaurantFromList(restaurantId);
    return;
  }
  state.selectedId = restaurantId;
  const opensMobileDetail = window.innerWidth <= 980;
  if (opensMobileDetail && !state.mobileDetailOpen) writeBrowseHistory({ push: false });
  state.mobileDetailOpen = opensMobileDetail;
  updatePlaceUrl(restaurantId);
  if (opensMobileDetail) queueDetailOpenAnimation();
  const openIntent = detailNavigation.current();
  render();
  if (opensMobileDetail) {
    requestAnimationFrame(detailNavigation.guard(openIntent, () => {
      window.scrollTo({ top: mobileListScrollY, behavior: "auto" });
      playDetailOpenAnimation();
      els.detailPanel.focus({ preventScroll: true });
    }));
  }
});
els.dishForm.addEventListener("submit", saveDish);
els.dishForm.addEventListener("input", () => {
  clearFormValidation(els.dishForm, els.dishErrorSummary);
  saveDishDraft();
});
els.dishForm.addEventListener("change", saveDishDraft);
els.dishForm.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !["TEXTAREA", "BUTTON"].includes(event.target.tagName)) event.preventDefault();
});
els.dishReviewForm?.addEventListener("input", () => {
  clearFormValidation(els.dishReviewForm, els.dishReviewErrorSummary);
  saveDishReviewDraft();
});
els.dishReviewForm?.addEventListener("change", saveDishReviewDraft);
els.dishNameInput.addEventListener("input", () => {
  scheduleDishDuplicateCheck();
  syncDishLiveCover();
});
document.querySelector("#dishCoverCameraButton")?.addEventListener("click", () => {
  els.dishCameraInput?.click();
});
document.querySelector("#dishCoverPhotoButton")?.addEventListener("click", () => {
  els.dishPhotoInput?.click();
});
els.dishDuplicateList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-dish-duplicate-open-id]");
  if (!button) return;
  const id = button.dataset.dishDuplicateOpenId;
  const restaurantId = state.dishEditorContext?.restaurantId;
  closeDishModal();
  openDishModal(id, { restaurantId });
});
els.locationSelect.addEventListener("change", () => {
  toggleCustomRestaurantOption(els.locationSelect, els.locationInput);
  scheduleRestaurantDuplicateCheck();
});
els.cuisineSelect.addEventListener("change", () => toggleCustomRestaurantOption(els.cuisineSelect, els.cuisineInput));
els.restaurantForm.querySelectorAll('input[name="restaurantIntent"]').forEach((input) => {
  input.addEventListener("change", () => {
    setRestaurantIntent(input.value, { resetWantToGo: !state.restaurantBookmarkTouched });
    saveRestaurantDraft();
  });
});
els.restaurantForm.querySelectorAll('input[name="restaurantPrice"]').forEach((input) => {
  input.addEventListener("change", () => {
    if (input.checked) els.priceInput.value = input.value;
    saveRestaurantDraft();
  });
});
els.restaurantWantToGo.addEventListener('change', () => { state.restaurantBookmarkTouched = true; });
document.querySelector("#ratingDecrease")?.addEventListener("click", () => adjustRating(restaurantStarPicker, -0.5));
document.querySelector("#ratingIncrease")?.addEventListener("click", () => adjustRating(restaurantStarPicker, 0.5));
document.querySelector("#dishRatingDecrease")?.addEventListener("click", () => adjustRating(dishStarPicker, -0.5));
document.querySelector("#dishRatingIncrease")?.addEventListener("click", () => adjustRating(dishStarPicker, 0.5));
document.querySelector("#dishReviewRatingDecrease")?.addEventListener("click", () => adjustRating(dishReviewStarPicker, -0.5));
document.querySelector("#dishReviewRatingIncrease")?.addEventListener("click", () => adjustRating(dishReviewStarPicker, 0.5));
document.querySelector("#restaurantRatingDecrease")?.addEventListener("click", () => adjustRating(restaurantRatingStarPicker, -0.5));
document.querySelector("#restaurantRatingIncrease")?.addEventListener("click", () => adjustRating(restaurantRatingStarPicker, 0.5));
els.retryMapsButton.addEventListener("click", resolveMapsLink);
els.mapsInput.addEventListener('input', () => scheduleMapsResolution());
els.mapsInput.addEventListener('blur', () => scheduleMapsResolution({ immediate: true }));
els.discardRestaurantDraft?.addEventListener("click", () => {
  clearPhotoQueue(restaurantPhotoQueue);
  clearRestaurantDraft();
  closeRestaurantModal({ clearDraft: true });
  openRestaurantModal();
});
els.discardDishDraft?.addEventListener("click", () => {
  clearDishDraft();
  resetDishFields();
  els.discardDishDraft.hidden = true;
  els.dishNameInput.focus();
});
els.discardDishReviewDraft?.addEventListener("click", () => {
  const dish = dishById(dishReviewDishId, restaurantById(dishReviewReturnContext?.restaurantId));
  clearDishReviewDraft();
  setDishReviewRatingValue(myDishRatingFor(dish));
  els.dishReviewNotesInput.value = myDishReviewFor(dish);
  clearDishReviewDraft();
  dirtyForms.delete(els.dishReviewForm);
  els.dishReviewStarsRow.focus();
});
els.createPlaylistButton.addEventListener('click', openPlaylistCreateModal);
document.querySelector('#closePlaylistCreateModal').addEventListener('click', closePlaylistCreateModal);
bindBackdropDismiss(els.playlistCreateModal, closePlaylistCreateModal);
els.playlistCreateModal.addEventListener('cancel', event => {
  event.preventDefault();
  closePlaylistCreateModal();
});
els.playlistCreateInput.addEventListener('input', () => {
  els.playlistCreateInput.removeAttribute('aria-invalid');
  setFormPending(els.playlistCreateForm, false, '');
});
els.playlistCreateForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (state.submitting.has('playlist-create')) return;
  const name = els.playlistCreateInput.value;
  try {
    await withSubmission('playlist-create', els.playlistCreateForm, () => createPlaylist(name));
  } catch (error) {
    if (error.field === 'playlistName') els.playlistCreateInput.setAttribute('aria-invalid', 'true');
    els.playlistCreateInput.focus();
  }
});

els.playlistManageButton?.addEventListener("click", () => {
  if (isEditablePlaylist(state.playlistFilter)) {
    openPlaylistManageModal(state.playlistFilter);
  }
});

els.playlistManageForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const oldName = state.managingPlaylistName || els.playlistManageForm?.dataset.originalName;
  if (!oldName) return;
  try {
    await withSubmission("playlist", els.playlistManageForm, () =>
      renamePlaylist(oldName, els.playlistRenameInput.value)
    );
  } catch {
    // withSubmission already surfaces the error on the form.
  }
});

els.deletePlaylistButton?.addEventListener("click", async () => {
  const name = state.managingPlaylistName;
  if (!name || state.submitting.has("playlist")) return;
  try {
    await withSubmission("playlist", els.playlistManageForm, () => deletePlaylist(name));
  } catch {
    // withSubmission already surfaces the error on the form.
  }
});

els.closePlaylistManageModal?.addEventListener("click", () => closePlaylistManageModal());
bindBackdropDismiss(els.playlistManageModal, () => closePlaylistManageModal());
els.playlistManageModal?.addEventListener("cancel", (event) => {
  event.preventDefault();
  closePlaylistManageModal();
});

function clearPlaylistLongPress() {
  clearTimeout(playlistLongPressTimer);
  playlistLongPressTimer = null;
  playlistLongPressOrigin = null;
}

els.playlistSwitcher?.addEventListener("pointerdown", (event) => {
  suppressedPlaylistChip = null;
  clearPlaylistLongPress();
  if (event.button !== 0 || event.isPrimary === false) return;
  const chip = event.target.closest("[data-playlist]");
  if (!chip || !(state.canEdit || !canUseSupabase)) return;
  if (!isEditablePlaylist(chip.dataset.playlist)) return;

  const origin = { x: event.clientX, y: event.clientY, chip, pointerId: event.pointerId };
  playlistLongPressOrigin = origin;
  playlistLongPressTimer = setTimeout(() => {
    if (playlistLongPressOrigin !== origin || !chip.isConnected) return;
    suppressedPlaylistChip = chip;
    openPlaylistManageModal(chip.dataset.playlist);
    clearPlaylistLongPress();
  }, RESTAURANT_LONG_PRESS_MS);
});

els.playlistSwitcher?.addEventListener("pointermove", (event) => {
  if (!playlistLongPressOrigin || event.pointerId !== playlistLongPressOrigin.pointerId) return;
  const rect = playlistLongPressOrigin.chip.getBoundingClientRect();
  const outsideChip = event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  if (outsideChip || Math.hypot(event.clientX - playlistLongPressOrigin.x, event.clientY - playlistLongPressOrigin.y) > RESTAURANT_LONG_PRESS_MOVE_PX) {
    clearPlaylistLongPress();
  }
});

els.playlistSwitcher?.addEventListener("pointerup", (event) => {
  if (playlistLongPressOrigin?.pointerId === event.pointerId) clearPlaylistLongPress();
});

els.playlistSwitcher?.addEventListener("pointercancel", (event) => {
  if (playlistLongPressOrigin?.pointerId === event.pointerId) clearPlaylistLongPress();
});

els.playlistSwitcher?.addEventListener("pointerout", (event) => {
  if (playlistLongPressOrigin?.pointerId === event.pointerId && !playlistLongPressOrigin.chip.contains(event.relatedTarget)) {
    clearPlaylistLongPress();
  }
});

els.playlistSwitcher?.addEventListener("pointerleave", (event) => {
  if (playlistLongPressOrigin?.pointerId === event.pointerId) clearPlaylistLongPress();
});

els.playlistSwitcher?.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    suppressedPlaylistChip = null;
    clearPlaylistLongPress();
  }
});

els.playlistSwitcher?.addEventListener("click", (event) => {
  const chip = event.target.closest("[data-playlist]");
  const heldChip = suppressedPlaylistChip;
  suppressedPlaylistChip = null;
  if (!chip || chip === heldChip) return;
  if (chip.dataset.playlist === state.playlistFilter) {
    revealBrowseChip(chip, event.detail !== 0);
    return;
  }
  triggerHaptic("selection", { event });
  setPlaylistFilter(chip.dataset.playlist);
});
els.visitFilter?.addEventListener("click", (event) => {
  const chip = event.target.closest("[data-visit]");
  if (!chip) return;
  if (chip.dataset.visit === state.visitFilter) revealBrowseChip(chip, event.detail !== 0);
  else triggerHaptic("selection", { event });
  setVisitFilter(chip.dataset.visit);
});
els.wantToGoFilterButton?.addEventListener("click", () => {
  setWantToGoFilter(!state.wantToGoFilter);
});
// Reveal focused controls within this rail only; scrollIntoView can move Places.
document.querySelector('.browse-results')?.addEventListener('focusin', (event) => {
  const rail = event.currentTarget;
  const control = event.target.closest('button');
  if (!control) return;
  const bounds = rail.getBoundingClientRect();
  const target = control.getBoundingClientRect();
  if (target.left < bounds.left) rail.scrollLeft -= bounds.left - target.left;
  else if (target.right > bounds.right) rail.scrollLeft += target.right - bounds.right;
});
els.appliedFilters?.addEventListener("click", (event) => {
  const chip = event.target.closest("[data-clear-filter]");
  if (!chip) return;
  const needsFocus = document.activeElement === chip;
  const next = chip.nextElementSibling ?? chip.previousElementSibling;
  clearAppliedFilter(chip.dataset.clearFilter);
  if (needsFocus) {
    (next?.isConnected ? next : window.innerWidth > 980 ? els.desktopFilterButton : els.filterButton)?.focus({ preventScroll: true });
  }
});
els.playlistShowAllButton?.addEventListener("click", () => {
  const needsFocus = document.activeElement === els.playlistShowAllButton;
  const playlistName = state.playlistFilter;
  const counts = playlistCounts(state.section, state.wantToGoFilter && isWantToGoVisible());
  const totalCount = counts[playlistName] ?? counts.all;
  clearNarrowingBrowseFilters();
  saveFilterPrefs();
  render();
  if (needsFocus) (window.innerWidth > 980 ? els.desktopFilterButton : els.filterButton)?.focus({ preventScroll: true });
  showToast(
    playlistName === "all"
      ? `Showing all ${placeCountText(totalCount)}`
      : `Showing all ${placeCountText(totalCount)} in ${playlistName === "__none__" ? "Unsorted" : playlistName}`
  );
});

[els.locationFilter, els.cuisineFilter, els.priceFilter, els.ratingFilter].forEach((input) => {
  input.addEventListener("change", () => {
    saveFilterPrefs();
    render();
  });
});

// Quick filter chips write through the same selects as the Filters sheet.
filterBar = createFilterBar({
  root: document.querySelector("#filterBar"),
  menu: document.querySelector("#filterChoiceMenu"),
  filters: [
    { key: "sort", label: "Sort", defaultValue: "recent", select: els.sortFilter },
    { key: "location", label: "Area", defaultValue: "all", select: els.locationFilter },
    { key: "cuisine", label: "Cuisine", defaultValue: "all", select: els.cuisineFilter },
    { key: "price", label: "Price", defaultValue: "all", select: els.priceFilter },
    { key: "rating", label: "Rating", defaultValue: "0", select: els.ratingFilter }
  ].filter((filter) => filter.select),
  onSelect(filter, value) {
    filter.select.value = value;
    filter.select.dispatchEvent(new Event("change", { bubbles: true }));
  }
});
syncFilterBar();

// Only remember queries that led to a place, in memory until this account leaves.
const recentPanel = document.querySelector("#recentSearches");
const searchField = els.searchInput.closest(".search-field");
function hideRecentSearches() {
  recentPanel.hidden = true;
  recentPanel.replaceChildren();
}
function showRecentSearches() {
  if (els.searchInput.value || !recentSearches.length) return;
  recentPanel.innerHTML = `<div><strong>Recent searches</strong><button type="button" data-forget>Clear</button></div>` +
    recentSearches.map(term => `<button type="button" data-query>${escapeHtml(term)}</button>`).join("");
  recentPanel.hidden = false;
}
els.searchInput.addEventListener("focus", showRecentSearches);
els.searchInput.addEventListener("input", hideRecentSearches);
searchField.addEventListener("focusout", event => {
  if (!searchField.contains(event.relatedTarget)) hideRecentSearches();
});
searchField.addEventListener("keydown", event => {
  if (recentPanel.hidden || event.key !== "Escape") return;
  event.preventDefault();
  event.stopPropagation();
  els.searchInput.focus({ preventScroll: true });
  hideRecentSearches();
});
recentPanel.addEventListener("mousedown", event => event.preventDefault());
recentPanel.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.hasAttribute("data-forget")) recentSearches = [];
  else {
    els.searchInput.value = button.textContent;
    els.searchInput.dispatchEvent(new Event("search"));
  }
  els.searchInput.focus({ preventScroll: true });
  hideRecentSearches();
});

function applyBrowseSearch() {
  clearPendingSearchDebounce();
  saveFilterPrefs();
  showFirstBrowseResult();
  render();
}

// Debounce typing, but submit and clear immediately.
els.searchInput?.addEventListener("input", () => {
  syncSearchClearButton();
  clearPendingSearchDebounce();
  searchDebounceTimer = setTimeout(applyBrowseSearch, 110);
});
els.searchInput?.addEventListener("search", () => {
  syncSearchClearButton();
  applyBrowseSearch();
});
els.searchClearButton?.addEventListener("pointerdown", (event) => {
  event.preventDefault();
});
els.searchClearButton?.addEventListener("mousedown", (event) => {
  event.preventDefault();
});
els.searchClearButton?.addEventListener("click", () => {
  clearPendingSearchDebounce();
  els.searchInput.value = "";
  const keepFocus = document.activeElement === els.searchInput && !searchKeyboardDismissed;
  if (keepFocus) els.searchInput.focus({ preventScroll: true });
  else els.searchInput.blur();
  syncSearchClearButton();
  applyBrowseSearch();
});

document.querySelectorAll("[data-sort]").forEach((button) => {
  button.addEventListener("click", () => {
    state.sort = button.dataset.sort;
    document.querySelectorAll("[data-sort]").forEach((item) => item.classList.toggle("active", item === button));
    saveFilterPrefs();
    render();
  });
});

document.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => {
    setPanelView(button.dataset.view);
    saveFilterPrefs();
  });
});

els.sortFilter?.addEventListener("change", () => {
  state.sort = els.sortFilter.value;
  document.querySelectorAll("[data-sort]").forEach((item) => item.classList.toggle("active", item.dataset.sort === state.sort));
  saveFilterPrefs();
  render();
});

// Catalog writes are owner-authorized on the server as well as hidden in this UI.
let adminLookupEntries = [];
let adminLookupSelectedId = null;
let adminLookupBusy = false;
let adminLookupLoadRevision = 0;
const adminLookupPanel = document.querySelector('#lookupManagement');
const adminLookupStatus = document.querySelector('#adminLookupStatus');
const adminLookupList = document.querySelector('#adminLookupList');
const adminLookupEdit = document.querySelector('#adminLookupEdit');
const adminLookupDelete = document.querySelector('#adminLookupDelete');

function renderAdminLookups() {
  const kind = document.querySelector('#adminLookupKind').value;
  const query = lookupKey(document.querySelector('#adminLookupSearch').value);
  const entries = adminLookupEntries.filter(entry => entry.kind === kind && lookupKey(entry.name).includes(query));
  adminLookupList.innerHTML = entries.map(entry => `<li class="admin-lookup-row">
    <div><strong>${escapeHtml(entry.name)}</strong><small>${entry.usageCount} restaurant${entry.usageCount === 1 ? '' : 's'}${entry.retired ? ' · Deleted from suggestions' : ''}</small></div>
    <div class="admin-lookup-actions">${entry.retired
      ? `<button type="button" class="secondary-action" data-lookup-admin="restore" data-id="${escapeHtml(entry.id)}">Restore</button>`
      : `<button type="button" class="secondary-action" data-lookup-admin="rename" data-id="${escapeHtml(entry.id)}">Edit</button><button type="button" class="text-action" data-lookup-admin="delete" data-id="${escapeHtml(entry.id)}">Delete</button>`}
    </div></li>`).join('') || '<li class="muted">No matching entries.</li>';
  adminLookupPanel.querySelectorAll('button,input,select').forEach(control => { control.disabled = adminLookupBusy; });
}

function closeAdminLookupEditor() {
  adminLookupEdit.hidden = true;
  adminLookupDelete.hidden = true;
  adminLookupSelectedId = null;
}

async function loadAdminLookups() {
  if (!isSuperuser()) { adminLookupEntries = []; closeAdminLookupEditor(); return; }
  const actor = state.session.user.id;
  const revision = ++adminLookupLoadRevision;
  adminLookupBusy = true;
  adminLookupStatus.textContent = 'Loading catalog…';
  document.querySelector('#retryAdminLookups').hidden = true;
  renderAdminLookups();
  try {
    if (!client || !state.remoteReady) throw new Error('Connect to Cloud to manage the catalog.');
    const { data, error } = await withTimeout(client.rpc('foodlog_admin_lookup_catalog'), REMOTE_LOAD_TIMEOUT_MS, 'Catalog is taking too long. Retry loading it.');
    if (error) throw new Error(error.message);
    if (!Array.isArray(data)) throw new Error('Catalog is unavailable. Retry loading it.');
    if (actor !== state.session?.user?.id || revision !== adminLookupLoadRevision) return;
    adminLookupEntries = data;
    adminLookupStatus.textContent = '';
  } catch (error) {
    if (actor !== state.session?.user?.id || revision !== adminLookupLoadRevision) return;
    adminLookupStatus.textContent = error.message;
    document.querySelector('#retryAdminLookups').hidden = false;
  } finally {
    if (revision === adminLookupLoadRevision) { adminLookupBusy = false; renderAdminLookups(); }
  }
}

async function manageAdminLookup(action, name = null) {
  if (!isSuperuser() || adminLookupBusy || !adminLookupSelectedId) return;
  const actor = state.session.user.id;
  const entry = adminLookupEntries.find(entry => entry.id === adminLookupSelectedId);
  if (!entry) return;
  adminLookupBusy = true;
  renderAdminLookups();
  adminLookupStatus.textContent = 'Saving catalog change…';
  try {
    if (!client || !state.remoteReady) throw new Error('Reconnect to Cloud and try again.');
    const { error } = await withTimeout(client.rpc('foodlog_manage_lookup', { p_id: entry.id, p_action: action, p_name: name }), REMOTE_LOAD_TIMEOUT_MS, 'Could not confirm the change. Reload the catalog before trying again.');
    if (error) throw new Error(error.message);
    if (actor !== state.session?.user?.id) return;
    // Preserve successful writes locally even if a subsequent network refresh fails.
    const cached = state.lookupCatalog.find(row => row.id === entry.id);
    if (cached) {
      if (action === 'rename') { cached.aliases = [...new Set([...(cached.aliases ?? []), cached.name])]; cached.name = name.trim().replace(/\s+/gu, ' '); }
      else cached.retired = action === 'delete';
      safeStorageWrite(localStorage, 'foodlog-lookup-catalog-v1', JSON.stringify(state.lookupCatalog));
      applyLookupLabels(); saveLocalData();
      lastPaintFingerprint.filters = ''; render();
    }
    closeAdminLookupEditor();
    await withTimeout(loadLookups(), REMOTE_LOAD_TIMEOUT_MS).catch(() => {});
    await loadAdminLookups();
    showToast(action === 'rename' ? 'Name updated; old spelling kept as an alias' : action === 'delete' ? 'Removed from suggestions. Existing restaurants preserved.' : 'Entry restored');
    document.querySelector('#adminLookupSearch').focus({ preventScroll: true });
  } catch (error) {
    if (actor === state.session?.user?.id) adminLookupStatus.textContent = error.message;
  } finally { adminLookupBusy = false; renderAdminLookups(); }
}

adminLookupList.addEventListener('click', event => {
  const button = event.target.closest('[data-lookup-admin]');
  if (!button || adminLookupBusy || !isSuperuser()) return;
  const entry = adminLookupEntries.find(entry => entry.id === button.dataset.id);
  if (!entry) return;
  closeAdminLookupEditor();
  adminLookupSelectedId = entry.id;
  if (button.dataset.lookupAdmin === 'restore') { void manageAdminLookup('restore'); return; }
  if (button.dataset.lookupAdmin === 'rename') {
    adminLookupEdit.hidden = false;
    document.querySelector('#adminLookupEditTitle').textContent = `Rename ${entry.name}`;
    document.querySelector('#adminLookupName').value = entry.name;
    document.querySelector('#adminLookupName').focus();
  } else {
    adminLookupDelete.hidden = false;
    document.querySelector('#adminLookupDeleteTitle').textContent = `Delete ${entry.name}?`;
    document.querySelector('#adminLookupDeleteNote').textContent = `Remove it from new suggestions? ${entry.usageCount} restaurant${entry.usageCount === 1 ? '' : 's'} will keep their saved labels. You can restore this entry here.`;
    document.querySelector('#cancelAdminLookupDelete').focus();
  }
});
adminLookupEdit.addEventListener('submit', event => { event.preventDefault(); void manageAdminLookup('rename', document.querySelector('#adminLookupName').value); });
document.querySelector('#confirmAdminLookupDelete').addEventListener('click', () => void manageAdminLookup('delete'));
for (const id of ['cancelAdminLookupEdit', 'cancelAdminLookupDelete']) document.querySelector(`#${id}`).addEventListener('click', () => { closeAdminLookupEditor(); document.querySelector('#adminLookupSearch').focus(); });
document.querySelector('#adminLookupKind').addEventListener('change', () => { closeAdminLookupEditor(); renderAdminLookups(); });
document.querySelector('#adminLookupSearch').addEventListener('input', renderAdminLookups);
document.querySelector('#retryAdminLookups').addEventListener('click', () => void loadAdminLookups());
els.settingsModal.addEventListener('close', closeAdminLookupEditor);

// Settings dialog (sync / admin / data tools).
els.settingsButton?.addEventListener("click", () => {
  closeAccountMenu();
  openSettings({ expandSync: true });
});
els.closeSettingsModal?.addEventListener("click", () => els.settingsModal?.close());
document.querySelector('#retryQueuedPhotosButton')?.addEventListener('click', () => {
  void (async () => {
    const actorId = photoQueueUserId();
    for (const { pending } of [...volatilePhotoQueue.values()]) {
      if (pending.userId === actorId) await rememberQueuedPhoto(pending);
    }
    await resumeQueuedPhotoUploads({ retryFailed: true });
    await refreshPhotoRecoveryStatus();
  })();
});
els.discardQueuedPhotosButton?.addEventListener("click", async () => {
  let items = [];
  try { items = await photoQueueStore.list(); } catch (error) { console.warn('Could not read saved photos', error.message); }
  const userId = photoQueueUserId();
  const discardable = items.filter((item) => !item.userId || item.userId === userId);
  const volatile = [...volatilePhotoQueue.values()].map((entry) => entry.pending).filter((item) => item.userId === userId && !discardable.some((saved) => saved.id === item.id));
  const count = discardable.length + volatile.length;
  if (!count) return;
  if (!(await confirmAction({
    title: "Discard saved photos",
    message: `Discard ${count} saved photo selection${count === 1 ? "" : "s"} from this device?`,
    confirmLabel: "Discard photos"
  }))) return;
  try {
    await Promise.all(discardable.map((item) => photoQueueStore.remove(item.id)));
  } catch (error) {
    console.warn("Could not discard saved photos", error.message);
  }
  for (const pending of volatile) volatilePhotoQueue.delete(pending.id);
  releasePhotoQueue(restaurantPhotoQueue);
  releasePhotoQueue(dishPhotoQueue);
  releasePhotoQueue(contributionQueue);
  state.pendingPhotoFile = null;
  renderQueuedPhotos(restaurantPhotoQueue, document.querySelector('#restaurantCapturePreview'));
  renderPhotoPreview();
  renderQueuedPhotos(contributionQueue, document.querySelector('#photoContributionPreview'));
  await refreshPhotoRecoveryStatus();
  showToast("Saved photo selections discarded");
});
els.settingsModal?.addEventListener("click", (event) => {
  // Clicking the dim backdrop (the dialog element itself) closes it.
  if (event.target === els.settingsModal) els.settingsModal.close();
});

// Filters are live; the footer names the result instead of implying staging.
function updateFilterResultAction(count) {
  els.applyFiltersButton.textContent = `Show ${count} ${count === 1 ? 'place' : 'places'}`;
  const summary = document.querySelector('#filterRefinementsSummary');
  if (summary) summary.textContent = `${els.ratingFilter.selectedOptions[0]?.textContent ?? 'Any rating'} · ${els.sortFilter.selectedOptions[0]?.textContent ?? 'Recent'}`;
  if (els.clearFiltersButton) {
    const hasResettableState = activeFilterCount() > 0
      || state.visitFilter !== "all"
      || state.playlistFilter !== "all"
      || state.sort !== "recent";
    els.clearFiltersButton.disabled = !hasResettableState;
  }
}
// Filter bottom sheet.
let sheetBrowseKey;
function openFilterSheet() {
  sheetBrowseKey = currentBrowseFilterKey();
  if (els.sortFilter) els.sortFilter.value = state.sort;
  if (els.fastFoodFilter) els.fastFoodFilter.checked = Boolean(state.fastFoodFilter);
  if (els.fastFoodFilterRow) els.fastFoodFilterRow.hidden = state.section !== "order_in";
  if (els.locationFilterField) els.locationFilterField.hidden = state.section === "order_in";
  if (els.needsDetailsFilter) els.needsDetailsFilter.checked = Boolean(state.needsDetailsFilter);
  // Active advanced choices stay visible when returning from saved/deep-linked filters.
  document.querySelector('#filterRefinements').open = els.ratingFilter.value !== '0' || state.sort !== 'recent';
  updateFilterResultAction(filteredRestaurants().length);
  if (els.filterSheet && !els.filterSheet.open) els.filterSheet.showModal();
}
function closeFilterSheet() {
  els.filterSheet?.close();
}
els.browsePlaylistFilter.addEventListener("change", () => setPlaylistFilter(els.browsePlaylistFilter.value));
els.browseStatusFilter.addEventListener("change", () => setVisitFilter(els.browseStatusFilter.value));
els.filterButton?.addEventListener("click", openFilterSheet);
els.desktopFilterButton?.addEventListener("click", openFilterSheet);
els.closeFilterSheet?.addEventListener("click", closeFilterSheet);
els.applyFiltersButton?.addEventListener("click", () => {
  saveFilterPrefs();
  render();
  closeFilterSheet();
  if (sheetBrowseKey !== currentBrowseFilterKey()) showFirstBrowseResult();
});
els.clearFiltersButton?.addEventListener("click", () => {
  state.playlistFilter = "all";
  clearNarrowingBrowseFilters();
  state.sort = "recent";
  if (els.sortFilter) els.sortFilter.value = "recent";
  saveFilterPrefs();
  render();
});
bindBackdropDismiss(els.filterSheet, closeFilterSheet);
bindSheetSwipe(els.filterSheet, { onDismiss: closeFilterSheet });
bindSheetSwipe(els.dishReviewsSheet, {
  handleSelector: ".dish-sheet-topbar, .dish-sheet-mini-header",
  scrollSelector: "#dishReviewsBody",
  enabled: () => window.innerWidth <= 980,
  onDismiss: () => closeDishReviewsSheet()
});
bindSheetSwipe(els.restaurantModal, {
  handleSelector: ".sheet-handle, .capture-header",
  surfaceSelector: ".capture-card",
  scrollSelector: "#restaurantEditorBody",
  enabled: () => window.innerWidth <= 680 && !state.submitting.has("restaurant"),
  onDismissRelease: (offset, height) => offset < height
    && supportsDiscreteSheetReturn()
    && closeRestaurantModal({ returnToAddButton: true, swipeOffset: offset }),
  onDismiss: () => closeRestaurantModal()
});
bindSheetSwipe(els.dishModal, {
  handleSelector: ".sheet-handle, .capture-header",
  surfaceSelector: ".capture-card",
  scrollSelector: "#dishForm .capture-scroll",
  enabled: () => window.innerWidth <= 680 && !state.submitting.has("dish"),
  onDismissRelease: (offset, height) => offset < height
    && supportsDiscreteSheetReturn()
    && closeDishModal({ returnToAddButton: true, swipeOffset: offset }),
  onDismiss: () => closeDishModal()
});
bindSheetSwipe(els.restaurantRatingModal, {
  handleSelector: ".sheet-handle, .modal-header",
  surfaceSelector: ".modal-card",
  enabled: () => window.innerWidth <= 680 && !state.submitting.has("restaurant-rating"),
  onDismissRelease: (offset, height) => offset < height
    && supportsDiscreteSheetReturn()
    && closeRestaurantRatingModal({ returnToAddButton: true, swipeOffset: offset }),
  onDismiss: () => closeRestaurantRatingModal()
});
bindSheetSwipe(els.dishReviewModal, {
  handleSelector: ".sheet-handle, .modal-header",
  surfaceSelector: ".modal-card",
  enabled: () => window.innerWidth <= 680 && !state.submitting.has("dish-review"),
  onDismiss: () => closeDishReviewModal()
});
bindSheetSwipe(document.querySelector("#photoContributionModal"), {
  handleSelector: ".sheet-handle, .modal-header",
  surfaceSelector: ".modal-card",
  enabled: () => window.innerWidth <= 680 && !document.querySelector("#savePhotoContribution")?.disabled,
  onDismiss: () => document.querySelector("#photoContributionModal")?.close()
});
bindSheetSwipe(els.settingsModal, {
  handleSelector: ".sheet-handle, .modal-header",
  surfaceSelector: ".modal-card",
  enabled: () => window.innerWidth <= 680,
  onDismiss: () => els.settingsModal?.close()
});
bindSheetSwipe(els.trashModal, {
  handleSelector: ".sheet-handle, .modal-header",
  surfaceSelector: ".modal-card",
  enabled: () => window.innerWidth <= 680,
  onDismiss: () => els.trashModal?.close()
});
bindSheetSwipe(els.importPreviewModal, {
  handleSelector: ".sheet-handle, .modal-header",
  surfaceSelector: ".modal-card",
  enabled: () => window.innerWidth <= 680,
  onDismiss: () => { state.pendingImport = null; els.importPreviewModal?.close(); }
});
bindBackdropDismiss(els.importPreviewModal, () => { state.pendingImport = null; els.importPreviewModal?.close(); });
bindSheetSwipe(els.authModal, {
  handleSelector: ".sheet-handle, .modal-header",
  surfaceSelector: ".modal-card",
  enabled: () => window.innerWidth <= 680 && !authBusy,
  onDismiss: () => closeAuthModal()
});
bindSheetSwipe(document.querySelector("#quickMetadataModal"), {
  handleSelector: ".sheet-handle, .modal-header",
  surfaceSelector: ".modal-card",
  enabled: () => window.innerWidth <= 680 && !state.submitting.has("quick-metadata"),
  onDismiss: () => document.querySelector("#quickMetadataModal")?.close()
});
bindSheetSwipe(els.playlistCreateModal, {
  handleSelector: ".sheet-handle, .modal-header",
  surfaceSelector: ".modal-card",
  enabled: () => window.innerWidth <= 680 && !state.submitting.has("playlist-create"),
  onDismiss: () => closePlaylistCreateModal()
});
bindSheetSwipe(els.playlistManageModal, {
  handleSelector: ".sheet-handle, .modal-header",
  surfaceSelector: ".modal-card",
  enabled: () => window.innerWidth <= 680 && !state.submitting.has("playlist"),
  onDismiss: () => closePlaylistManageModal()
});
bindSheetSwipe(document.querySelector("#dishDetailsModal"), {
  handleSelector: ".sheet-handle, .modal-header",
  surfaceSelector: ".modal-card",
  enabled: () => window.innerWidth <= 680 && !state.submitting.has("dish-details"),
  onDismiss: () => closeDishDetails()
});
bindToastSwipe(els.toast, { onDismiss: dismissToastNow });

var segmentedPills = {
  mobileDock: bindSegmentedPill(els.mobileDockNav, {
    itemSelector: ".mobile-dock-tab",
    variant: "strong"
  }),
  visitFilter: bindSegmentedPill(els.visitFilter, {
    itemSelector: ".visit-chip",
    variant: "strong",
    // On phones the chips share a horizontally scrolling rail.
    isDragEnabled: () => window.innerWidth > 980
  }),
  photoLibrary: bindSegmentedPill(document.querySelector(".photo-library-filter"), {
    itemSelector: "button[data-library-filter]",
    variant: "tonal"
  }),
  primaryNav: bindSegmentedPill(document.querySelector("nav.primary-nav"), {
    itemSelector: ".primary-nav-item[data-nav]",
    variant: "tonal",
    isDragEnabled: () => state.section === "dine_in"
  }),
  themeChoice: bindSegmentedPill(document.querySelector(".theme-choice-group"), {
    itemSelector: ".theme-choice",
    variant: "tonal"
  }),
  mobileLayoutMenu: bindSegmentedPill(document.querySelector("#mobileLayoutMenu"), {
    itemSelector: ".layout-choice",
    variant: "tonal"
  }),
  authMode: bindSegmentedPill(document.querySelector(".auth-mode"), {
    itemSelector: "button",
    variant: "strong"
  }),
  captureSection: bindSegmentedPill(document.querySelector("#restaurantSectionFieldset .section-choice-options"), {
    itemSelector: ".section-choice-card",
    variant: "strong"
  }),
  captureIntent: bindSegmentedPill(document.querySelector("#restaurantIntentFieldset .intent-options"), {
    itemSelector: ".intent-card",
    variant: "tonal"
  }),
  playlistSwitcher: bindSegmentedPill(els.playlistSwitcher, {
    itemSelector: ".playlist-chip",
    variant: "strong",
    isDragEnabled: () => false
  }),
  dishVerdict: bindSegmentedPill(els.dishVerdictPicker, {
    itemSelector: ".verdict-choice",
    variant: "tonal"
  }),
  dishDetailsVerdict: bindSegmentedPill(els.dishDetailsVerdictPicker, {
    itemSelector: ".verdict-choice",
    variant: "tonal"
  })
};

var dynamicPillSlots = new Map();

function syncSegmentedSlot(slotName, track, options, { immediate = false } = {}) {
  if (typeof dynamicPillSlots === "undefined" || !dynamicPillSlots) return null;
  const existing = dynamicPillSlots.get(slotName);
  if (existing && existing.track !== track) {
    existing.controller.destroy();
    dynamicPillSlots.delete(slotName);
  }
  if (!track?.isConnected) return null;
  let entry = dynamicPillSlots.get(slotName);
  if (!entry) {
    entry = { track, controller: bindSegmentedPill(track, options) };
    dynamicPillSlots.set(slotName, entry);
  }
  entry.controller.sync({ immediate });
  return entry.controller;
}

function syncSegmentedPills(keys, { immediate = false } = {}) {
  if (typeof segmentedPills === "undefined" || !segmentedPills) return;
  const targetKeys = keys ?? Object.keys(segmentedPills);
  for (const key of targetKeys) {
    segmentedPills[key]?.sync({ immediate });
  }
}

const placePhotoConfirmDialog = document.querySelector("#placePhotoConfirmModal");
let placePhotoConfirmItems = [];
let placePhotoConfirmRestaurantId = null;
let placePhotoConfirmFromLibrary = false;
let placePhotoConfirmOpener = null;
let placePhotoConfirmBusy = false;

function clearPlacePhotoConfirmItems() {
  for (const item of placePhotoConfirmItems) {
    if (item.url) URL.revokeObjectURL(item.url);
  }
  placePhotoConfirmItems = [];
}

function closePlacePhotoConfirm() {
  if (!placePhotoConfirmDialog?.open || placePhotoConfirmBusy) return;
  const opener = placePhotoConfirmOpener;
  placePhotoConfirmOpener = null;
  placePhotoConfirmRestaurantId = null;
  placePhotoConfirmFromLibrary = false;
  placePhotoConfirmDialog.close();
  afterOverlayExit(placePhotoConfirmDialog, () => {
    clearPlacePhotoConfirmItems();
    reviewStrip.replaceChildren();
    reviewImage.removeAttribute("src");
    document.querySelector("#placePhotoConfirmStatus").textContent = "";
  });
  if (opener?.isConnected) afterDialogFocusRestore(() => {
    if (!placePhotoConfirmDialog.open) opener.focus({ preventScroll: true });
  });
}

const photoStage = document.querySelector("#placePhotoStage");
const reviewImage = document.querySelector("#photoReviewImage");
const reviewFit = document.querySelector("#photoReviewFit");
const reviewRemove = photoStage.querySelector(".pending-photo-remove");
const reviewStrip = document.querySelector("#placePhotoConfirmPreview");
const reviewAdd = document.querySelector("#addPlacePhotos");
const reviewPicker = document.querySelector("#placePhotoConfirmMoreInput");
let reviewIndex = 0;

function selectReviewPhoto(index) {
  const count = placePhotoConfirmItems.length;
  reviewIndex = Math.max(0, Math.min(index, count - 1));
  const item = placePhotoConfirmItems[reviewIndex];
  photoStage.hidden = !item;
  if (!item) {
    reviewImage.removeAttribute("src");
    return;
  }
  reviewFit.hidden = !item.file.type.startsWith("image/");
  if (reviewFit.hidden) reviewImage.removeAttribute("src");
  else if (reviewImage.src !== item.url) {
    reviewImage.src = item.url;
    reviewImage.alt = item.file.name || `Selected photo ${reviewIndex + 1}`;
    reviewFit.setAttribute("aria-pressed", "false");
  }
  reviewRemove.setAttribute("aria-label", `Remove photo ${reviewIndex + 1}`);
  document.querySelector("#photoReviewPosition").textContent = count > 1 ? `${reviewIndex + 1} / ${count}` : "";
  reviewStrip.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
  const selected = reviewStrip.children[reviewIndex];
  selected.setAttribute("aria-pressed", "true");
  if (count > 1) {
    const left = selected.offsetLeft;
    if (left < reviewStrip.scrollLeft || left + selected.offsetWidth > reviewStrip.scrollLeft + reviewStrip.clientWidth) {
      reviewStrip.scrollLeft = left - (reviewStrip.clientWidth - selected.offsetWidth) / 2;
    }
  }
}

function renderPlacePhotoConfirmPreview() {
  const n = placePhotoConfirmItems.length;
  const invalid = placePhotoConfirmItems.findIndex(item => placePhotoIssue(item.file));
  const status = document.querySelector("#placePhotoConfirmStatus");
  if (!placePhotoConfirmBusy) {
    status.textContent = invalid < 0 ? "" : `Photo ${invalid + 1} ${placePhotoIssue(placePhotoConfirmItems[invalid].file)}. Remove it to continue.`;
    if (invalid >= 0) reviewIndex = invalid;
  }
  reviewStrip.hidden = n < 2;
  reviewStrip.replaceChildren(...placePhotoConfirmItems.map((item, index) => {
    const thumb = document.createElement("button");
    thumb.type = "button";
    thumb.className = "pending-photo-item";
    thumb.setAttribute("aria-label", `Preview photo ${index + 1}`);
    thumb.setAttribute("aria-pressed", "false");
    const img = new Image(60, 60);
    img.alt = "";
    img.loading = "lazy";
    if (placePhotoIssue(item.file)) thumb.classList.add("photo-invalid");
    if (item.file.type.startsWith("image/")) {
      img.src = item.url;
      thumb.append(img);
    } else thumb.textContent = "!";
    thumb.onclick = () => selectReviewPhoto(index);
    return thumb;
  }));
  selectReviewPhoto(reviewIndex);
  const submit = document.querySelector("#submitPlacePhotoConfirm");
  submit.disabled = placePhotoConfirmBusy || !n || invalid >= 0;
  submit.textContent = placePhotoConfirmBusy ? "Uploading…" : n ? `Upload ${n} photo${n === 1 ? "" : "s"}` : "Upload photos";
  reviewAdd.querySelector("span").textContent = n ? "Add more" : "Choose photos";
  reviewAdd.setAttribute("aria-label", n ? "Add more photos" : "Choose photos");
  for (const control of [reviewRemove, reviewAdd, reviewPicker, document.querySelector("#cancelPlacePhotoConfirm"), document.querySelector("#closePlacePhotoConfirm")]) {
    control.disabled = placePhotoConfirmBusy;
  }
}

reviewFit.addEventListener("click", () => {
  reviewFit.setAttribute("aria-pressed", String(reviewFit.getAttribute("aria-pressed") !== "true"));
});
reviewAdd.addEventListener("click", () => reviewPicker.click());
reviewRemove.addEventListener("click", () => {
  if (placePhotoConfirmBusy || !placePhotoConfirmItems.length) return;
  const [removed] = placePhotoConfirmItems.splice(reviewIndex, 1);
  URL.revokeObjectURL(removed.url);
  renderPlacePhotoConfirmPreview();
  (placePhotoConfirmItems.length ? reviewRemove : reviewAdd).focus({ preventScroll: true });
});

function openPlacePhotoConfirm(files, { restaurantId = null, fromLibrary = false, opener = document.activeElement } = {}) {
  const validFiles = Array.from(files ?? []).filter(Boolean);
  if (!validFiles.length || !placePhotoConfirmDialog) return;
  const restaurant = restaurantId ? restaurantById(restaurantId) : currentRestaurant();
  if (!restaurant) return;
  prepareOverlayOpen(placePhotoConfirmDialog);
  clearPlacePhotoConfirmItems();
  placePhotoConfirmRestaurantId = restaurant.id;
  placePhotoConfirmFromLibrary = fromLibrary;
  placePhotoConfirmOpener = opener instanceof HTMLElement ? opener : null;
  placePhotoConfirmItems = validFiles.map((file) => ({ file, url: URL.createObjectURL(file) }));
  reviewIndex = 0;
  const statusEl = document.querySelector("#placePhotoConfirmStatus");
  placePhotoConfirmDialog.setAttribute("aria-label", `Photos for ${restaurant.name}`);
  document.querySelector("#placePhotoDestination").textContent = restaurant.name;
  if (statusEl) statusEl.textContent = "";
  renderPlacePhotoConfirmPreview();
  if (!placePhotoConfirmDialog.open) placePhotoConfirmDialog.showModal();
  selectReviewPhoto(reviewIndex);
}

if (placePhotoConfirmDialog) {
  bindBackdropDismiss(placePhotoConfirmDialog, () => closePlacePhotoConfirm());
  bindSheetSwipe(placePhotoConfirmDialog, {
    handleSelector: ".sheet-handle, .modal-header",
    surfaceSelector: ".modal-card",
    enabled: () => window.innerWidth <= 680 && !placePhotoConfirmBusy,
    onDismiss: () => closePlacePhotoConfirm()
  });
  placePhotoConfirmDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closePlacePhotoConfirm();
  });
  document.querySelector("#closePlacePhotoConfirm")?.addEventListener("click", () => closePlacePhotoConfirm());
  document.querySelector("#cancelPlacePhotoConfirm")?.addEventListener("click", () => closePlacePhotoConfirm());
  document.querySelector("#placePhotoConfirmMoreInput")?.addEventListener("change", (event) => {
    const more = Array.from(event.target.files ?? []).filter(Boolean);
    event.target.value = "";
    if (!more.length || placePhotoConfirmBusy) return;
    reviewIndex = placePhotoConfirmItems.length;
    placePhotoConfirmItems.push(...more.map((file) => ({ file, url: URL.createObjectURL(file) })));
    renderPlacePhotoConfirmPreview();
  });
  document.querySelector("#placePhotoConfirmForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (placePhotoConfirmBusy || !placePhotoConfirmItems.length || placePhotoConfirmItems.some(item => placePhotoIssue(item.file))) return;
    const filesToUpload = placePhotoConfirmItems.map((item) => item.file);
    const targetId = placePhotoConfirmRestaurantId;
    const fromLibrary = placePhotoConfirmFromLibrary;
    placePhotoConfirmBusy = true;
    renderPlacePhotoConfirmPreview();
    const statusEl = document.querySelector("#placePhotoConfirmStatus");
    if (statusEl) statusEl.textContent = `Uploading ${filesToUpload.length} photo${filesToUpload.length === 1 ? "" : "s"}…`;
    try {
      if (fromLibrary && photoLibraryActive() && photoLibrary.restaurantId === targetId && photoLibrary.filter === "dish") {
        photoLibrary.filter = "all";
        const view = detailSectionState();
        if (view) view.filter = "all";
      }
      await addRestaurantPhotos(filesToUpload, targetId);
      if (photoLibraryActive()) renderPhotoLibrary();
      if (restaurantReviewsActive()) renderRestaurantReviewsSheet();
      placePhotoConfirmBusy = false;
      closePlacePhotoConfirm();
    } catch (error) {
      placePhotoConfirmBusy = false;
      renderPlacePhotoConfirmPreview();
      if (statusEl) statusEl.textContent = `Could not upload photos: ${error.message}`;
    }
  });
}

let pendingQuickCardPhotoRestaurantId = null;
els.quickCardPhotoInput?.addEventListener("change", (event) => {
  const files = Array.from(event.target.files ?? []);
  event.target.value = "";
  const restaurantId = pendingQuickCardPhotoRestaurantId;
  pendingQuickCardPhotoRestaurantId = null;
  if (!files.length || !restaurantId) return;
  openPlacePhotoConfirm(files, { restaurantId, fromLibrary: false });
});

// Desktop keyboard shortcuts: "/" focuses search, "n" opens Add restaurant.
document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target;
  if (document.querySelector("dialog[open], [popover]:popover-open")) return;
  const inDesktopDrawer = els.detailPanel.hasAttribute("aria-modal");
  if (inDesktopDrawer) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeDesktopDetail();
      return;
    }
    if (event.key === "Tab") {
      const stops = [...els.detailPanel.querySelectorAll("a[href], button, input, select, textarea, summary, [tabindex]"), els.detailFab]
        .filter(node => node && node.tabIndex >= 0 && !node.matches(":disabled") && node.getClientRects().length);
      const index = stops.indexOf(target);
      const next = event.shiftKey ? (index <= 0 ? stops.length - 1 : index - 1) : (index + 1) % stops.length;
      event.preventDefault();
      (stops[next] ?? els.detailPanel).focus();
      return;
    }
  }
  if (target instanceof HTMLElement && (target.matches("input, textarea, select, [contenteditable]") || target.isContentEditable)) return;
  if ((event.key === "ArrowDown" || event.key === "ArrowUp") && window.innerWidth > 980
    && state.desktopLayout === "split" && state.activeSurface === "places"
    && target.closest(".restaurant-row") && !target.closest("button:not(.restaurant-card-open), a")) {
    const rows = [...(els.restaurantList?.querySelectorAll(".restaurant-row[data-id]") ?? [])];
    if (!rows.length) return;
    event.preventDefault();
    const curIdx = rows.indexOf(target.closest(".restaurant-row"));
    const step = event.key === "ArrowDown" ? 1 : -1;
    const nextRow = rows[(curIdx + step + rows.length) % rows.length];
    if (nextRow?.dataset.id) {
      openRestaurantFromList(nextRow.dataset.id);
      nextRow.querySelector(".restaurant-card-open")?.focus({ preventScroll: true });
      nextRow.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }
    return;
  }
  if (event.key === "/") {
    if (!els.searchInput) return;
    event.preventDefault();
    const focusSearch = () => {
      els.searchInput.focus({ preventScroll: true });
      els.searchInput.select();
    };
    if (state.mobileDetailOpen && window.innerWidth <= 980) closeMobileDetail({ focus: focusSearch });
    else if (inDesktopDrawer) closeDesktopDetail({ focus: focusSearch });
    else {
      if (state.panelView === "map") setPanelView("list");
      focusSearch();
    }
    return;
  }
  if ((event.key === "n" || event.key === "N") && window.innerWidth > 980 && !inDesktopDrawer) {
    if (!els.quickAddButton || els.quickAddButton.hidden || els.quickAddButton.disabled) return;
    if (canUseSupabase && !state.canEdit) return;
    event.preventDefault();
    els.quickAddButton.click();
  }
});

bindVerdictPicker(els.dishVerdictPicker, els.dishVerdictInput, () => {
  dirtyForms.add(els.dishForm);
  saveDishDraft();
});
bindVerdictPicker(els.dishDetailsVerdictPicker, els.dishDetailsVerdictInput);

els.journalSectionSwitch?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-section]");
  if (!button) return;
  setJournalSection(button.dataset.section, { event });
});
window.addEventListener("resize", () => syncJournalSectionIndicator({ immediate: true }), { passive: true });
document.fonts?.ready?.then(() => syncJournalSectionIndicator({ immediate: true }));

els.fastFoodChipButton?.addEventListener("click", () => {
  state.fastFoodFilter = !state.fastFoodFilter;
  if (els.fastFoodFilter) els.fastFoodFilter.checked = state.fastFoodFilter;
  saveFilterPrefs();
  render();
});

els.fastFoodFilter?.addEventListener("change", () => {
  state.fastFoodFilter = Boolean(els.fastFoodFilter.checked);
  saveFilterPrefs();
  render();
});

els.restaurantForm?.querySelectorAll('input[name="restaurantSection"]').forEach((radio) => {
  radio.addEventListener("change", () => {
    syncRestaurantFormSectionUI();
    saveRestaurantDraft();
  });
});

els.restaurantFastFood?.addEventListener("change", () => {
  saveRestaurantDraft();
});

els.addOrderChannelButton?.addEventListener("click", () => {
  addOrderChannelRow({}, { focus: true });
  saveRestaurantDraft();
});

els.needsDetailsFilter?.addEventListener("change", () => {
  state.needsDetailsFilter = Boolean(els.needsDetailsFilter.checked);
  browseOrder.accept();
  saveFilterPrefs();
  render();
});

els.mobileSortButton?.addEventListener("click", (event) => {
  filterBar?.openFor("sort", els.mobileSortButton, "end", event);
});

const mobileTabScrollOffsets = new Map();
function mobileTabScrollKey() {
  return `${state.section}:${state.wantToGoFilter ? "saved" : "feed"}`;
}
function switchMobileDockTab(targetSaved, event = null) {
  if (targetSaved && !isWantToGoVisible()) return;
  const alreadyActive = Boolean(state.wantToGoFilter) === Boolean(targetSaved);
  if (alreadyActive) {
    hideReturningBrowseHeader({ immediate: true });
    markProgrammaticBrowseScroll(prefersReducedMotion() ? 150 : 750);
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    return;
  }
  triggerHaptic("selection", { event });
  // Back focuses a feed row. Move focus before filtering it out so the
  // browser doesn't have to resolve focus partway through removing rows.
  if (els.restaurantList.contains(document.activeElement)) {
    (targetSaved ? els.mobileDockSavedButton : els.mobileDockFeedButton).focus({ preventScroll: true });
  }
  mobileTabScrollOffsets.set(mobileTabScrollKey(), {
    query: currentBrowseFilterKey(), layout: state.mobileLayout, y: window.scrollY
  });
  const direction = targetSaved ? 1 : -1;
  state.wantToGoFilter = Boolean(targetSaved);
  browseOrder.accept();
  saveFilterPrefs();
  render({ skipFlip: true });
  animateFeedTransition(els.restaurantList, direction);
  hideReturningBrowseHeader({ immediate: true });
  // A new search, sort or layout has a different first screen.
  const previous = mobileTabScrollOffsets.get(mobileTabScrollKey());
  const savedY = previous?.query === currentBrowseFilterKey() && previous.layout === state.mobileLayout
    ? previous.y : 0;
  if (Math.abs(window.scrollY - savedY) > 1) {
    markProgrammaticBrowseScroll(180);
    window.scrollTo({ top: savedY, behavior: "auto" });
  }
}

els.mobileDockFeedButton?.addEventListener("click", (event) => switchMobileDockTab(false, event));
els.mobileDockSavedButton?.addEventListener("click", (event) => switchMobileDockTab(true, event));

const trackedDialogs = [...document.querySelectorAll("dialog")];
let floatingChromeBlocked = false;
let floatingChromeFocusCheckQueued = false;

// On Android, Back dismisses the keyboard without blurring the search input.
// Only restore navigation after observing a keyboard-sized viewport contraction.
let searchKeyboardOpen = false;
let searchKeyboardDismissed = false;
function syncSearchKeyboardDismissedClass() {
  document.body.classList.toggle("is-search-kb-dismissed", searchKeyboardDismissed);
}
els.searchInput.addEventListener("focus", () => {
  searchKeyboardDismissed = false;
  syncSearchKeyboardDismissedClass();
});
els.searchInput.addEventListener("input", () => {
  if (searchKeyboardDismissed) {
    searchKeyboardDismissed = false;
    syncSearchKeyboardDismissedClass();
  }
});
els.searchInput.addEventListener("blur", () => {
  searchKeyboardOpen = searchKeyboardDismissed = false;
  syncSearchKeyboardDismissedClass();
});
window.visualViewport?.addEventListener("resize", () => {
  if (document.activeElement !== els.searchInput || window.innerWidth > 980) return;
  const inset = window.innerHeight - window.visualViewport.height;
  if (inset > 120) {
    searchKeyboardOpen = true;
    searchKeyboardDismissed = false;
  } else if (searchKeyboardOpen && inset < 40) {
    searchKeyboardOpen = false;
    searchKeyboardDismissed = true;
  } else return;
  syncSearchKeyboardDismissedClass();
  syncFloatingChromeBlocker();
});

function hasFloatingChromeBlocker(overrideTarget = null, overrideOpen = null) {
  const active = document.activeElement;
  const activeInsideClosing = Boolean(overrideTarget && overrideOpen === false && active && overrideTarget.contains(active));
  const searchWithoutKeyboard = active === els.searchInput && searchKeyboardDismissed;
  if (active && !activeInsideClosing && !searchWithoutKeyboard && active.matches('input, textarea, select, [contenteditable="true"]')) return true;
  for (let i = 0; i < trackedDialogs.length; i += 1) {
    const dialog = trackedDialogs[i];
    const isOpen = dialog === overrideTarget ? Boolean(overrideOpen) : dialog.open;
    if (isOpen) return true;
  }
  try {
    if (overrideTarget && overrideOpen === true && overrideTarget.hasAttribute("popover")) return true;
    const openPopovers = document.querySelectorAll("[popover]:popover-open");
    for (let i = 0; i < openPopovers.length; i += 1) {
      if (openPopovers[i] === overrideTarget && overrideOpen === false) continue;
      return true;
    }
  } catch {
    // Ignore browsers without :popover-open selector support.
  }
  return false;
}

function syncFloatingChromeBlocker(overrideTarget = null, overrideOpen = null) {
  const blocked = hasFloatingChromeBlocker(overrideTarget, overrideOpen);
  if (blocked === floatingChromeBlocked) return;
  floatingChromeBlocked = blocked;
  document.body.classList.toggle("has-floating-chrome-blocker", blocked);
}

const dialogOpenObserver = new MutationObserver(() => syncFloatingChromeBlocker());
const onOverlayBeforeToggle = (event) => {
  if (event?.target instanceof Element) {
    syncFloatingChromeBlocker(event.target, event.newState === "open");
  }
};
for (const dialog of trackedDialogs) {
  dialogOpenObserver.observe(dialog, { attributes: true, attributeFilter: ["open"] });
  dialog.addEventListener("beforetoggle", onOverlayBeforeToggle);
}
document.addEventListener("beforetoggle", onOverlayBeforeToggle, true);
document.addEventListener("focusin", () => syncFloatingChromeBlocker());
document.addEventListener("focusout", () => {
  if (floatingChromeFocusCheckQueued) return;
  floatingChromeFocusCheckQueued = true;
  queueMicrotask(() => {
    floatingChromeFocusCheckQueued = false;
    syncFloatingChromeBlocker();
  });
});
document.addEventListener("toggle", () => syncFloatingChromeBlocker(), true);

let detailFabScrollOrigin = 0;
function syncDetailFabScrollOrigin() {
  detailFabScrollOrigin = Math.max(0, els.detailPanel?.scrollTop ?? 0);
}
function updateDetailFab(isPhone = window.innerWidth <= 980) {
  const fab = els.detailFab;
  if (!fab) return;
  const icons = {
    dishes: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    reviews: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    editReview: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    photos: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>'
  };
  const restaurant = currentRestaurant();
  const canContribute = state.canEdit || !canUseSupabase;
  const section = currentDetailSection();
  const hasEmptyDishesCta = section === "dishes" && activeRecords(restaurant?.dishes ?? []).length === 0;
  const visible = Boolean(
    restaurant &&
    canContribute &&
    !state.loading &&
    !hasEmptyDishesCta &&
    (isPhone ? state.mobileDetailOpen : (state.activeSurface === "places" && (state.desktopLayout === "split" || state.desktopDetailOpen)))
  );
  const wasVisible = !fab.hidden;
  const wasCompact = fab.classList.contains("is-compact");
  const prevSection = fab.dataset.fabSection;
  if (!visible || !isPhone || section !== prevSection) {
    if (!visible || !isPhone) cancelMorphPill(fab);
    fab.classList.remove("is-compact");
    syncDetailFabScrollOrigin();
  }
  if (fab.hidden !== !visible) fab.hidden = !visible;
  if (document.body.classList.contains("has-detail-fab") !== visible) {
    document.body.classList.toggle("has-detail-fab", visible);
  }
  if (!visible) return;
  const myReview = myRestaurantRatingEntry(restaurant);
  let label = "Add dish";
  let icon = icons.dishes;
  if (section === "reviews") {
    if (!myReview) {
      label = "Write review";
      icon = icons.reviews;
    } else if (!myReview.notes?.trim()) {
      label = "Add a note";
      icon = icons.editReview;
    } else {
      label = "Edit review";
      icon = icons.editReview;
    }
  } else if (section === "photos") {
    label = "Add photos";
    icon = icons.photos;
  }
  const shouldMorph = wasVisible && Boolean(prevSection && prevSection !== section);
  if (!shouldMorph && prevSection === section && els.detailFabLabel?.textContent === label) return;
  const prevWidth = shouldMorph && !wasCompact ? fab.offsetWidth : 0;
  fab.dataset.fabSection = section;
  if (els.detailFabLabel && els.detailFabLabel.textContent !== label) els.detailFabLabel.textContent = label;
  if (els.detailFabIcon && fab.dataset.fabIcon !== label) {
    els.detailFabIcon.innerHTML = icon;
    fab.dataset.fabIcon = label;
  }
  if (fab.getAttribute("aria-label") !== label) fab.setAttribute("aria-label", label);
  if (shouldMorph) {
    animateMorphPill(fab, els.detailFabIcon, prevWidth, { iconOnly: wasCompact });
  }
}

els.detailFab?.addEventListener("click", (event) => {
  const restaurant = currentRestaurant();
  if (!restaurant || !requireEditor()) return;
  const section = els.detailFab.dataset.fabSection || currentDetailSection();
  const addButton = event.detail > 0 && phoneChoiceLayout.matches && !prefersReducedMotion()
    ? event.currentTarget
    : null;
  if (section === "reviews") {
    openRestaurantRatingModal(restaurant.id, { addButton });
    return;
  }
  if (section === "photos") {
    document.querySelector("#photoLibraryInput")?.click();
    return;
  }
  openDishModal(null, { addButton });
});

const topRailEl = document.querySelector(".top-rail");
let topRailScrollFrame = 0;
const browseHeader = document.querySelector(".list-header");
let previousBrowseY = 0;
let programmaticBrowseScrollUntil = 0;
let browseHeaderExitTimer = 0;

function markProgrammaticBrowseScroll(durationMs = 180) {
  programmaticBrowseScrollUntil = Math.max(programmaticBrowseScrollUntil, performance.now() + durationMs);
}

function showFirstBrowseResult() {
  if (window.innerWidth > 980 || !window.scrollY) return;
  hideReturningBrowseHeader({ immediate: true });
  markProgrammaticBrowseScroll();
  window.scrollTo({ top: 0, behavior: "instant" });
}

function showReturningBrowseHeader() {
  if (!browseHeader) return;
  if (browseHeaderExitTimer) {
    window.clearTimeout(browseHeaderExitTimer);
    browseHeaderExitTimer = 0;
  }
  browseHeader.classList.remove("is-returning-exit");
  browseHeader.classList.add("is-returning");
}

function hideReturningBrowseHeader({ immediate = false } = {}) {
  if (!browseHeader) return;
  if (browseHeaderExitTimer) {
    window.clearTimeout(browseHeaderExitTimer);
    browseHeaderExitTimer = 0;
  }
  if (immediate || prefersReducedMotion() || !browseHeader.classList.contains("is-returning")) {
    browseHeader.classList.remove("is-returning", "is-returning-exit");
    return;
  }
  if (browseHeader.classList.contains("is-returning-exit")) return;
  browseHeader.classList.add("is-returning-exit");
  const finish = () => {
    browseHeader.removeEventListener("animationend", onEnd);
    window.clearTimeout(browseHeaderExitTimer);
    browseHeaderExitTimer = 0;
    browseHeader.classList.remove("is-returning", "is-returning-exit");
  };
  const onEnd = (event) => {
    if (event.target === browseHeader && event.animationName === "hide-browse-controls") finish();
  };
  browseHeader.addEventListener("animationend", onEnd);
  browseHeaderExitTimer = window.setTimeout(finish, 160);
}

function syncTopRailScrolled() {
  topRailScrollFrame = 0;
  const y = Math.max(0, window.scrollY);
  topRailEl?.classList.toggle("is-scrolled", y > 18);
  // A restored tab, scroll-to-top, or Back position must never trigger the floating controls.
  if (y <= 16 || state.mobileDetailOpen || window.innerWidth > 980) {
    hideReturningBrowseHeader({ immediate: true });
    previousBrowseY = y;
    return;
  }
  if (restoringBrowseScroll || performance.now() < programmaticBrowseScrollUntil) {
    previousBrowseY = y;
    return;
  }
  if (Math.abs(y - previousBrowseY) >= 12) {
    const scrollingUp = y < previousBrowseY;
    if (scrollingUp && (y > 180 || browseHeader?.classList.contains("is-returning"))) {
      showReturningBrowseHeader();
    } else if (!scrollingUp) {
      hideReturningBrowseHeader();
    }
    previousBrowseY = y;
  }
}
window.addEventListener("scroll", () => {
  if (!topRailScrollFrame) topRailScrollFrame = requestAnimationFrame(syncTopRailScrolled);
}, { passive: true });
syncTopRailScrolled();

els.closePlaceActionSheet?.addEventListener("click", closePlaceActionSheet);
bindBackdropDismiss(els.placeActionSheet, closePlaceActionSheet);
els.placeActionSheet?.addEventListener("cancel", (event) => {
  event.preventDefault();
  closePlaceActionSheet();
});
els.closeDishReviewsSheet?.addEventListener("click", closeDishReviewsSheet);
els.closeDishMiniHeader?.addEventListener("click", closeDishReviewsSheet);
let dishSheetScrollFrame = 0;
els.dishReviewsBody?.addEventListener("scroll", () => {
  if (dishSheetScrollFrame) return;
  dishSheetScrollFrame = requestAnimationFrame(() => {
    dishSheetScrollFrame = 0;
    syncDishSheetScrollState();
  });
}, { passive: true });
els.dishReviewsBody?.addEventListener("scroll", event => {
  const track = event.target;
  if (!track.matches?.(".dish-photo-track")) return;
  const width = track.clientWidth;
  if (width) syncDishDetailPhotoMeta(track, Math.max(0, Math.min(track.children.length - 1, Math.round(track.scrollLeft / width))));
}, { capture: true, passive: true });
els.closeDishActionSheet?.addEventListener("click", () => closeDishActionSheet());
bindBackdropDismiss(els.dishActionSheet, () => closeDishActionSheet());
els.dishActionSheet?.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeDishActionSheet();
});
document.querySelector("#dishActionEditDetails")?.addEventListener("click", () => {
  const id = dishActionDishId;
  const opener = dishActionReturnFocus;
  if (!id) return;
  closeDishActionSheet({ restoreFocus: false });
  openDishDetails(id, opener);
});
els.dishActionTrashDish?.addEventListener("click", async () => {
  const id = dishActionDishId;
  if (!id) return;
  els.dishActionTrashDish.disabled = true;
  try {
    if (await trashDish(id)) closeDishActionSheet();
  } finally { els.dishActionTrashDish.disabled = false; }
});
els.dishReviewsSheet?.addEventListener("cancel", event => {
  event.preventDefault();
  closeDishReviewsSheet();
});
els.dishReviewsWriteButton?.addEventListener("click", () => {
  if (dishReviewsDishId) openDishReviewModal(dishReviewsDishId);
});
bindBackdropDismiss(els.dishReviewsSheet, closeDishReviewsSheet);
els.dishReviewsSheet?.addEventListener("click", (event) => {
  const target = event.target.closest("[data-action]");
  if (!target) return;
  const action = target.dataset.action;
  const pointerActivated = event.detail !== 0 && document.documentElement.dataset.overlayInput !== "keyboard";
  if (action === "review-actions") openOwnReviewActions(target);
  if (action === "remove-dish-rating") removeDishRating(target.dataset.dishId, target.dataset.email);
  if (action === "open-dish-actions") openDishActionMenu(target.dataset.dishId || dishReviewsDishId, target);
  if (action === "contribute-dish-photos") openDishPhotoContribution(target.dataset.dishId || dishReviewsDishId, target);
  if (action === "toggle-dish-like") void toggleDishLike(target.dataset.dishId || dishReviewsDishId, target, { animate: pointerActivated, event });
  if (action === "show-dish-likes") openDishLikes(target.dataset.dishId || dishReviewsDishId, target);
  if (action === "write-dish-review") openDishReviewModal(target.dataset.dishId || dishReviewsDishId, target);
  if (action === "set-review-filter") {
    const dish = dishById(dishReviewsDishId);
    if (dish) changeReviewFilter(target, els.dishReviewsBody, () => updateDishReviewList(dish));
  }
  if (action === "toggle-review-expand") {
    const key = target.dataset.reviewKey;
    if (key) {
      if (expandedReviewKeys.has(key)) expandedReviewKeys.delete(key);
      else expandedReviewKeys.add(key);
      const dish = dishById(dishReviewsDishId);
      if (dish) updateDishReviewList(dish);
    }
  }
  if (action === "quick-dish-verdict") {
    const bar = target.closest(".dish-sheet-verdict-bar");
    const hadSelection = Boolean(bar?.querySelector('.verdict-choice[aria-pressed="true"]'));
    if (event.detail !== 0) triggerHaptic("light", { event });
    if (!hadSelection && event.detail !== 0) animateChipPop(target);
    void quickUpdateDishVerdict(target.dataset.dishId || dishReviewsDishId, target.dataset.verdict);
  }
  if (action === "dish-gallery") {
    openDishGallery(target.dataset.dishId || dishReviewsDishId, target.dataset.photoId, () =>
      els.dishReviewsSheet?.querySelector(`[data-action="dish-gallery"][data-photo-id="${CSS.escape(target.dataset.photoId ?? "")}"]`)
        ?? els.closeDishReviewsSheet
    );
  }
});
bindBackdropDismiss(els.dishReviewModal, closeDishReviewModal);
els.dishReviewModal?.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeDishReviewModal();
});
bindBackdropDismiss(els.restaurantRatingModal, closeRestaurantRatingModal);
els.restaurantRatingModal?.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeRestaurantRatingModal();
});

els.detailPanel.addEventListener("pointerdown", startDetailSwipe);
els.detailPanel.addEventListener("pointermove", moveDetailSwipe, { passive: false });
els.detailPanel.addEventListener("pointerup", (event) => finishDetailSwipe(event));
els.detailPanel.addEventListener("pointercancel", (event) => finishDetailSwipe(event, true));
els.detailPanel.addEventListener("lostpointercapture", (event) => {
  if (event.target === els.detailPanel) finishDetailSwipe(event, true);
});
els.detailPanel.addEventListener("click", (event) => {
  if (!suppressDetailPanelClick || event.detail === 0) return;
  suppressDetailPanelClick = false;
  if (event.target.closest('[data-action="back-to-list"]')) return;
  event.preventDefault();
  event.stopPropagation();
}, true);

els.placeActionWantToGo?.addEventListener("click", async (event) => {
  const id = placeActionRestaurantId;
  if (!id) return;
  const restaurant = restaurantById(id);
  if (!restaurant) return;
  closePlaceActionSheet();
  await setWantToGo(id, !isWantToGo(restaurant), { event });
});
els.placeActionMarkBeen?.addEventListener("click", async () => {
  const id = placeActionRestaurantId;
  if (!id) return;
  closePlaceActionSheet();
  await markRestaurantBeen(id);
});
els.placeActionShare?.addEventListener("click", () => {
  const id = placeActionRestaurantId;
  if (!id) return;
  closePlaceActionSheet();
  sharePlace(id);
});
els.placeActionEdit?.addEventListener("click", () => {
  const id = placeActionRestaurantId;
  if (!id) return;
  closePlaceActionSheet();
  openRestaurantModal(id);
});
els.placeActionAddCover?.addEventListener("click", () => {
  if (!requireEditor()) return;
  closePlaceActionSheet();
  document.querySelector("#photoLibraryInput")?.click();
});

els.syncRetryButton?.addEventListener("click", () => {
  state.syncError = null;
  loadRemoteData();
});

els.approveForm?.addEventListener("submit", approveUser);
els.addWaitingEmailButton?.addEventListener("click", addToWaitingList);
els.pendingList?.addEventListener("click", (event) => {
  const approveEmail = event.target.dataset.approvePending;
  const denyEmail = event.target.dataset.denyPending;
  if (approveEmail) approvePending(approveEmail);
  if (denyEmail) denyPending(denyEmail);
});
els.approvedList?.addEventListener("click", (event) => {
  const email = event.target.dataset.revoke;
  if (email) revokeUser(email);
});

els.restaurantList.addEventListener("pointerdown", (event) => {
  if (event.target.closest("button:not(.restaurant-card-open), a, input")) return;
  const row = event.target.closest(".restaurant-row");
  if (!row || event.button !== 0) return;
  handledClosingTap = null;
  const withinPostCloseWindow = detailCloseCommitted || performance.now() < detailRecentlyClosedUntil;
  closingRestaurantTap = withinPostCloseWindow && event.isPrimary !== false
    ? { row, pointerId: event.pointerId, x: event.clientX, y: event.clientY, started: performance.now() }
    : null;
  startRestaurantLongPress(row, event);
});

els.restaurantList.addEventListener("pointermove", (event) => {
  if (closingRestaurantTap?.pointerId === event.pointerId && Math.hypot(event.clientX - closingRestaurantTap.x, event.clientY - closingRestaurantTap.y) > RESTAURANT_LONG_PRESS_MOVE_PX) closingRestaurantTap = null;
  if (!restaurantLongPressOrigin || event.pointerId !== restaurantLongPressOrigin.pointerId) return;
  if (moveCancelsRestaurantLongPress(event)) clearRestaurantLongPress();
});

els.restaurantList.addEventListener("pointerup", (event) => {
  const tap = closingRestaurantTap;
  closingRestaurantTap = null;
  if (restaurantLongPressOrigin?.pointerId === event.pointerId) clearRestaurantLongPress();
  // Android can omit the compatibility click immediately after a swipe. Only
  // complete a fresh short tap that began on a revealed row during closing.
  if (tap?.pointerId !== event.pointerId || !tap.row.isConnected || tap.row === suppressedRestaurantRow
    || performance.now() - tap.started >= RESTAURANT_LONG_PRESS_MS
    || Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > RESTAURANT_LONG_PRESS_MOVE_PX) return;
  handledClosingTap = { row: tap.row, pointerId: event.pointerId, until: performance.now() + 600 };
  activateRestaurantFromList(tap.row.dataset.id);
});

els.restaurantList.addEventListener("pointercancel", (event) => {
  if (closingRestaurantTap?.pointerId === event.pointerId) closingRestaurantTap = null;
  if (restaurantLongPressOrigin?.pointerId === event.pointerId) clearRestaurantLongPress();
});

// Native scrolling can begin without a row pointermove (wheel/trackpad or
// browser handoff); a pending hold must not open a menu after that scroll.
document.addEventListener("scroll", (event) => {
  const programmaticWindowScroll = restoringBrowseScroll
    && (event.target === document || event.target === document.documentElement || event.target === document.body);
  if (!programmaticWindowScroll) {
    closingRestaurantTap = null;
    if (restaurantLongPressOrigin) clearRestaurantLongPress();
  }
  if (dishLongPressOrigin) clearDishLongPress();
  if (playlistLongPressOrigin) clearPlaylistLongPress();
}, { capture: true, passive: true });
window.addEventListener("blur", () => {
  closingRestaurantTap = null;
  clearRestaurantLongPress();
  clearDishLongPress();
  clearPlaylistLongPress();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    closingRestaurantTap = null;
    clearRestaurantLongPress();
    clearDishLongPress();
    clearPlaylistLongPress();
  }
});

els.restaurantList.addEventListener("contextmenu", (event) => {
  if (event.target.closest("button:not(.restaurant-card-open), a, input")) return;
  const row = event.target.closest(".restaurant-row");
  if (!row || !isWantToGoVisible()) return;
  event.preventDefault();
  clearRestaurantLongPress();
  suppressedRestaurantRow = row;
  openPlaceActionMenu(row.dataset.id, row);
});

const dishMatches = document.querySelector("#dishMatches");
const dishMatchList = dishMatches.querySelector(".dish-match-list");

function showDishMatches(opener) {
  const restaurant = restaurantById(opener.closest(".restaurant-row").dataset.id);
  if (!restaurant) return;
  const dishes = matchingDishes(restaurant);
  if (!dishes.length) return;
  dishMatches.dataset.restaurantId = restaurant.id;
  const dishMatchesPlace = dishMatches.querySelector("#dishMatchesPlace");
  if (dishMatchesPlace) {
    dishMatchesPlace.textContent = restaurant.name;
    dishMatchesPlace.hidden = !restaurant.name;
  }
  dishMatchList.innerHTML = dishes.map(dish => {
    const photo = galleryPhotos(dish)[0];
    const thumb = photo
      ? `<img alt="" loading="lazy" width="44" height="44" src="${escapeHtml(displayPhotoSrc(photo, "thumb"))}">`
      : libraryDishIcon;
    const avg = averageDishRating(dish);
    const scoreMarkup = avg !== null
      ? `<span class="dish-match-score" aria-hidden="true"><span>★</span> ${formatRating(avg)}</span>`
      : "";
    return `<button type="button" data-match-id="${escapeHtml(dish.id)}"${avg !== null ? ` aria-description="Rated ${formatRating(avg)} out of 5"` : ""}>${thumb}<span class="dish-match-copy"><span>${highlightSearch(dish.name)}</span>${scoreMarkup}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 6 6 6-6 6"/></svg>
    </button>`;
  }).join("");
  opener.focus({ preventScroll: true });
  openAnchoredMenuDialog(dishMatches, opener, 368);
  dishMatchList.scrollTop = 0;
}

bindBackdropDismiss(dishMatches, () => dishMatches.close());
dishMatches.querySelector(".icon-button").addEventListener("click", () => dishMatches.close());
dishMatches.addEventListener("close", () => {
  if (!dishMatches.open) dishMatchList.replaceChildren();
});
dishMatchList.addEventListener("click", event => {
  const button = event.target.closest("[data-match-id]");
  if (!button) return;
  const id = dishMatches.dataset.restaurantId;
  const matchId = button.dataset.matchId;
  dishMatches.close();
  const restaurant = restaurantById(id);
  if (!restaurant || !matchingDishes(restaurant).some(dish => dish.id === matchId)) {
    showToast("That dish is no longer in the results.");
    return;
  }
  openRestaurantFromList(id, { matchId });
});

els.restaurantList.addEventListener("click", (event) => {
  const matchesButton = event.target.closest("[data-show-matches]");
  if (matchesButton) {
    showDishMatches(matchesButton);
    return;
  }
  if (event.target.closest('[data-create-playlist-place]')) {
    openRestaurantModal();
    return;
  }
  const crossSectionButton = event.target.closest('[data-switch-section-search]');
  if (crossSectionButton) {
    setJournalSection(crossSectionButton.dataset.switchSectionSearch);
    return;
  }
  const crossSectionSavedButton = event.target.closest('[data-switch-section-saved]');
  if (crossSectionSavedButton) {
    state.wantToGoFilter = true;
    setJournalSection(crossSectionSavedButton.dataset.switchSectionSaved);
    return;
  }
  const recovery = event.target.closest('[data-browse-recovery]');
  if (recovery) {
    clearPendingSearchDebounce();
    if (recovery.dataset.browseRecovery === 'search') {
      els.searchInput.value = '';
      syncSearchClearButton();
    } else if (recovery.dataset.browseRecovery === 'playlist') {
      state.playlistFilter = 'all';
    } else if (recovery.dataset.browseRecovery === 'saved') {
      if (window.innerWidth <= 980) {
        switchMobileDockTab(false);
        els.mobileDockFeedButton.focus({ preventScroll: true });
        return;
      }
      state.wantToGoFilter = false;
    } else {
      clearNarrowingBrowseFilters();
      state.playlistFilter = "all";
    }
    saveFilterPrefs();
    showFirstBrowseResult();
    render();
    if (window.matchMedia?.("(pointer: fine)")?.matches) {
      els.searchInput.focus();
    }
    return;
  }
  const quickPhotoBtn = event.target.closest('[data-action="quick-add-photo"]');
  if (quickPhotoBtn) {
    event.stopPropagation();
    const restaurantId = quickPhotoBtn.dataset.restaurantId;
    if (!restaurantId || !requireEditor()) return;
    pendingQuickCardPhotoRestaurantId = restaurantId;
    els.quickCardPhotoInput?.click();
    return;
  }
  const cardBookmarkBtn = event.target.closest('[data-action="card-toggle-want"]');
  if (cardBookmarkBtn) {
    event.stopPropagation();
    const restaurantId = cardBookmarkBtn.dataset.restaurantId;
    if (!restaurantId) return;
    const pointerActivated = event.detail !== 0 && document.documentElement.dataset.overlayInput !== "keyboard";
    void toggleWantToGo(restaurantId, { animate: pointerActivated, event });
    return;
  }
  const row = event.target.closest(".restaurant-row");
  const heldRow = suppressedRestaurantRow;
  suppressedRestaurantRow = null;
  if (!row || row === heldRow) return;
  if (handledClosingTap?.row === row && performance.now() < handledClosingTap.until
    && (event.pointerId === handledClosingTap.pointerId || event.detail > 0)) return;
  activateRestaurantFromList(row.dataset.id);
});

function activateRestaurantFromList(id) {
  if (detailCloseCommitted) {
    pendingRestaurantOpen = id;
    return;
  }
  openRestaurantFromList(id);
}

function resumePendingRestaurantOpen() {
  const id = pendingRestaurantOpen;
  pendingRestaurantOpen = null;
  if (!id || !activeRecords(state.data).some(restaurant => restaurant.id === id)) return false;
  openRestaurantFromList(id, { preserveScrollY: true });
  return true;
}

// Carry a loaded cover into the incoming sheet without reparenting the list
// image or delaying navigation. Starts on the exact same frame as the drawer
// slide and cancels cleanly on any interruption or Back navigation.
function carryCoverIntoDetail(source, from, durationMs = DETAIL_SWIPE_SETTLE_MS, { desktop = false, sourceRadius = 0 } = {}) {
  clearOpeningCover();
  if (document.documentElement.dataset.overlayInput === "keyboard") return;
  const hero = els.detailPanel.querySelector(".detail-hero img");
  if (!hero || hero.getAttribute("src") !== source.getAttribute("src") || els.detailPanel.scrollTop > 0) return;
  const target = hero.getBoundingClientRect();
  const panel = els.detailPanel.getBoundingClientRect();
  if (!target.width || !target.height || !from.width || !from.height) return;
  const copy = source.cloneNode(false);
  copy.alt = "";
  copy.setAttribute("aria-hidden", "true");
  copy.className = "opening-cover";
  const restingPanelLeft = desktop ? Math.max(0, window.innerWidth - panel.width) : 0;
  const left = restingPanelLeft + (target.left - panel.left);
  Object.assign(copy.style, { left: `${left}px`, top: `${target.top}px`, width: `${target.width}px`, height: `${target.height}px` });
  document.body.append(copy);
  // Scale uniformly and reveal the wider crop with a clip, so portrait tiles never stretch.
  const { naturalWidth: imageWidth, naturalHeight: imageHeight } = source;
  const coverScale = (box) => Math.max(box.width / imageWidth, box.height / imageHeight);
  const scale = coverScale(from) / coverScale(target);
  const insetX = Math.max(0, (target.width - from.width / scale) / 2);
  const insetY = Math.max(0, (target.height - from.height / scale) / 2);
  const startRadius = Math.max(0, Math.round((Number(sourceRadius) || 0) / Math.max(scale, 0.25)));
  const endRadius = desktop ? "24px 0px 0px 0px" : "0px";
  const dx = from.left + from.width / 2 - (left + target.width / 2);
  const dy = from.top + from.height / 2 - (target.top + target.height / 2);
  const flight = copy.animate(
    [
      { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`, clipPath: `inset(${insetY}px ${insetX}px round ${startRadius}px)`, opacity: 1 },
      { transform: "none", clipPath: `inset(0px 0px round ${endRadius})`, opacity: 1, offset: 0.8 },
      { transform: "none", clipPath: `inset(0px 0px round ${endRadius})`, opacity: 0 }
    ],
    { duration: Math.max(170, Math.round(durationMs + 25)), easing: "cubic-bezier(0.32, 0.72, 0, 1)" }
  );
  const entry = { el: copy, animation: flight };
  activeOpeningCover = entry;
  const done = () => {
    if (activeOpeningCover === entry) activeOpeningCover = null;
    copy.remove();
  };
  flight.finished.then(done, done);
}

function openRestaurantFromList(id, { preserveScrollY = false, matchId = null } = {}) {
  pendingRestaurantOpen = null;
  detailRecentlyClosedUntil = 0;
  if (!activeRecords(state.data).some(restaurant => restaurant.id === id)) return;
  hideReturningBrowseHeader({ immediate: true });
  const term = els.searchInput.value.trim();
  if (term && term.length <= 80) {
    recentSearches = [term, ...recentSearches.filter(value => value.toLowerCase() !== term.toLowerCase())].slice(0, 4);
  }
  hideRecentSearches();
  detailNavigation.begin();
  if (!preserveScrollY) mobileListScrollY = window.scrollY;
  const opensMobileDetail = window.innerWidth <= 980;
  const opensDesktopDrawer = !opensMobileDetail && state.desktopLayout === "grid" && !state.desktopDetailOpen;
  state.selectedId = id;
  const matches = matchingDishes(currentRestaurant());
  const match = matchId ? matches.find(dish => dish.id === matchId) : matches[0];
  const revealMatch = () => {
    const card = els.detailPanel.querySelector(`.dish-card[data-dish-id="${CSS.escape(match.id)}"]`);
    if (!card) return;
    card.scrollIntoView({ block: "center", behavior: "auto" });
    if (matchId) card.querySelector(".dish-card-open")?.focus({ preventScroll: true });
  };
  const allowCoverFlight = (opensMobileDetail || opensDesktopDrawer)
    && !match
    && !prefersReducedMotion()
    && document.documentElement.dataset.overlayInput !== "keyboard";
  const cover = allowCoverFlight
    ? els.restaurantList.querySelector(`[data-id="${CSS.escape(id)}"] .restaurant-ticket-media img`) : null;
  const from = cover?.naturalWidth && cover.animate ? cover.getBoundingClientRect() : null;
  const coverSourceRadius = cover
    ? Math.max(
        parseFloat(getComputedStyle(cover).borderTopLeftRadius) || 0,
        parseFloat(getComputedStyle(cover.closest(".restaurant-row") ?? cover).borderTopLeftRadius) || 0
      )
    : 0;
  if (match) {
    // A previously selected tab or dish filter can hide the search result
    // when reopening the same cached panel.
    const view = detailSectionState();
    view.returnSection = null;
    if (view.selected !== "dishes" || view.dishFilter !== "all") {
      chooseDetailSection(view, "dishes");
      view.dishFilter = "all";
      lastPaintFingerprint.detail = "";
    }
  }
  if (opensMobileDetail || (state.desktopLayout === "grid" && !state.desktopDetailOpen)) {
    // The browse entry retains the selected row for focus return.
    state.mobileDetailOpen = false;
    writeBrowseHistory({ push: false });
  }
  state.mobileDetailOpen = opensMobileDetail;
  state.desktopDetailOpen = !opensMobileDetail && state.desktopLayout === "grid";
  updatePlaceUrl(state.selectedId);
  if (opensMobileDetail) queueDetailOpenAnimation();
  const intent = detailNavigation.current();
  void paintWithTransition(detailNavigation.guard(intent, () => {
    render({ detailOnly: true });
    if (match && !opensMobileDetail) requestAnimationFrame(detailNavigation.guard(intent, revealMatch));
    if (opensDesktopDrawer && from && from.top >= -40 && from.bottom <= window.innerHeight + 40) {
      requestAnimationFrame(detailNavigation.guard(intent, () => {
        carryCoverIntoDetail(cover, from, 240, { desktop: true, sourceRadius: coverSourceRadius });
      }));
    }
    if (opensMobileDetail) {
      requestAnimationFrame(detailNavigation.guard(intent, () => {
        window.scrollTo({ top: mobileListScrollY, behavior: "auto" });
        if (preserveScrollY) {
          restoreDetailViewState(state.selectedId);
        } else {
          els.detailPanel.scrollTop = 0;
          els.detailPanel.classList.remove("is-detail-scrolled");
          syncDetailFabScrollOrigin();
        }
        if (match) revealMatch();
        const coverEligible = Boolean(from && from.top >= 0 && from.bottom <= window.innerHeight);
        playDetailOpenAnimation({
          onStart: (dur) => {
            if (coverEligible) carryCoverIntoDetail(cover, from, dur, { sourceRadius: coverSourceRadius });
            animateDetailSheetEntrance(els.detailPanel.querySelector(".detail-sheet"));
          }
        });
        if (!matchId) els.detailPanel.focus({ preventScroll: true });
      }));
    }
  }), { transition: false });
}
els.detailPanel.addEventListener("touchstart", event => {
  if (event.target.closest(".dish-photo-track")) detailCarouselTouchActive = true;
}, { passive: true });
for (const type of ["touchend", "touchcancel"]) els.detailPanel.addEventListener(type, event => {
  if (event.touches.length) return;
  detailCarouselTouchActive = false;
  requestAnimationFrame(flushPendingDetailRender);
}, { passive: true });

els.restaurantList.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  if (event.target.closest("button, a, input")) return;
  const row = event.target.closest(".restaurant-row");
  if (!row) return;
  event.preventDefault();
  suppressedRestaurantRow = null;
  handledClosingTap = null;
  closingRestaurantTap = null;
  clearRestaurantLongPress();
  row.click();
});

const detailSections = new Map();
let detailSectionAnimation = null;
function detailSectionState() {
  const restaurant = currentRestaurant();
  const id = restaurant?.id;
  if (!id) return null;
  if (!detailSections.has(id)) detailSections.set(id, {selected:'dishes',auto:true,scrolls:{},extents:{},position:0,filter:'all',dishFilter:'all'});
  const view = detailSections.get(id);
  // Until someone picks a tab, lead with whichever of Dishes or Reviews has content.
  if (view.auto) {
    view.selected = !activeRecords(restaurant.dishes ?? []).length && restaurantRatings(restaurant).length ? 'reviews' : 'dishes';
  }
  return view;
}
function chooseDetailSection(view, section) {
  view.auto = false;
  view.selected = section;
}
function currentDetailSection() { return detailSectionState()?.selected ?? 'dishes'; }
let cachedDetailAnchor = null;
let cachedDetailAnchorForId = "";
let cachedDetailAnchorHeight = 0;
function invalidateDetailAnchorCache() {
  cachedDetailAnchor = null;
}
function detailSectionAnchor({ fresh = false } = {}) {
  const panel = els.detailPanel;
  const id = panel?.dataset.restaurantId ?? "";
  const clientHeight = panel?.clientHeight ?? 0;
  if (!fresh && cachedDetailAnchor !== null && cachedDetailAnchorForId === id && cachedDetailAnchorHeight === clientHeight) {
    return cachedDetailAnchor;
  }
  const anchor = panel.querySelector('.detail-tab-anchor'), nav = panel.querySelector('.detail-section-nav');
  const computed = anchor && nav ? Math.max(0, panel.scrollTop + anchor.getBoundingClientRect().top - panel.getBoundingClientRect().top - panel.clientTop - (parseFloat(getComputedStyle(nav).top) || 0)) : 0;
  cachedDetailAnchor = computed;
  cachedDetailAnchorForId = id;
  cachedDetailAnchorHeight = clientHeight;
  return computed;
}
let lastDetailClientHeight = 0;
function rememberDetailSectionPosition({ fromScroll = false } = {}) {
  const id = els.detailPanel.dataset.restaurantId;
  const view = id ? detailSections.get(id) : null;
  if (!view || id !== state.selectedId) return;
  if (fromScroll) {
    view.position = els.detailPanel.scrollTop;
    if (cachedDetailAnchor !== null) {
      view.extents[view.selected] = Math.max(0, view.position - cachedDetailAnchor);
    }
    syncDetailScrolledState({ fromScroll: true });
    return;
  }
  const clientHeight = els.detailPanel.clientHeight;
  if (!clientHeight) return;
  if (lastDetailClientHeight && clientHeight !== lastDetailClientHeight) return;
  lastDetailClientHeight = clientHeight;
  view.position = els.detailPanel.scrollTop;
  view.extents[view.selected] = Math.max(0, view.position - detailSectionAnchor());
  syncDetailScrolledState({ fromScroll: false });
}
function applyDetailSection({ immediateIndicator = false, deferSizing = false } = {}) {
  invalidateDetailAnchorCache();
  const selected = currentDetailSection();
  const nav = els.detailPanel.querySelector('.detail-section-nav');
  let minimum = 0;
  if (!deferSizing) {
    lastDetailClientHeight = els.detailPanel.clientHeight;
    minimum = nav ? Math.max(0, lastDetailClientHeight - nav.offsetHeight - (parseFloat(getComputedStyle(nav).top) || 0) - (parseFloat(getComputedStyle(els.detailPanel).paddingBottom) || 0)) : 0;
  } else {
    lastDetailClientHeight = window.innerHeight;
    minimum = Math.max(0, window.innerHeight - 132);
  }
  const tabs = [...els.detailPanel.querySelectorAll('[role="tab"]')];
  let activeIndex = 0;
  tabs.forEach((tab, index) => {
    const active = tab.dataset.section === selected;
    if (active) activeIndex = index;
    const nextSelected = String(active);
    if (tab.getAttribute('aria-selected') !== nextSelected) tab.setAttribute('aria-selected', nextSelected);
    const nextTabIndex = active ? 0 : -1;
    if (tab.tabIndex !== nextTabIndex) tab.tabIndex = nextTabIndex;
    if (tab.hasAttribute('aria-current')) tab.removeAttribute('aria-current');
  });
  const indicator = nav?.querySelector('.detail-tab-indicator');
  if (indicator && tabs.length) {
    animateTabIndicator(indicator, activeIndex, { immediate: immediateIndicator });
  }

  const sectionExtents = detailSectionState()?.extents;
  for (const panel of els.detailPanel.querySelectorAll('[role="tabpanel"]')) {
    const isTarget = panel.id === `detail-${selected}-panel`;
    const nextMinHeight = `${minimum + (isTarget ? (sectionExtents?.[selected] ?? 0) : 0)}px`;
    if (panel.style.minHeight !== nextMinHeight) panel.style.minHeight = nextMinHeight;
    if (panel.hidden !== !isTarget) panel.hidden = !isTarget;
  }
  // On entry renderPhotoLibrary measures the filter after updating its counts.
  if (selected === 'photos' && immediateIndicator) {
    syncSegmentedPills(["photoLibrary"], { immediate: true });
  }
  updateDetailFab();
}
// Use the existing scroll frame. Accumulate small deltas so a light touch
// or a change of direction near the threshold doesn't flicker the label.
function syncDetailFabOnScroll() {
  const fab = els.detailFab;
  if (!fab || fab.hidden || !state.mobileDetailOpen) return;
  const panel = els.detailPanel;
  const y = Math.max(0, panel.scrollTop);
  const compact = fab.classList.contains("is-compact");
  const atEnd = panel.scrollHeight - panel.clientHeight - y <= 8;
  const delta = y - detailFabScrollOrigin;
  let shouldCompact = !atEnd && y > 96 && (compact ? delta > -20 : delta >= 48);
  // Only read layout geometry when the FAB would compact or stay compact, so steady
  // scrolling avoids per-frame bounding-box reads while short tabs never compact.
  if (shouldCompact) {
    const sectionPanel = panel.querySelector(`#detail-${currentDetailSection()}-panel`);
    const contentBottom = sectionPanel?.lastElementChild?.getBoundingClientRect().bottom ?? Infinity;
    const fabTop = fab.getBoundingClientRect().top;
    const contentClear = contentBottom <= fabTop - 8;
    shouldCompact = compact ? !contentClear : (!contentClear && contentBottom > fabTop + 44);
  }
  if (shouldCompact !== compact) {
    cancelMorphPill(fab);
    fab.classList.toggle("is-compact", shouldCompact);
    detailFabScrollOrigin = y;
  } else if (compact ? delta > 0 : delta < 0) {
    detailFabScrollOrigin = y;
  }
}

let detailPanelScrollFrame = 0;
els.detailPanel.addEventListener('scroll', () => {
  if (detailPanelScrollFrame) return;
  detailPanelScrollFrame = requestAnimationFrame(() => {
    detailPanelScrollFrame = 0;
    rememberDetailSectionPosition({ fromScroll: true });
    syncDetailFabOnScroll();
  });
}, { passive: true });
window.addEventListener('resize', () => {
  updateDetailFab();
  if (detailResizeFrame) return;
  detailResizeFrame = requestAnimationFrame(() => {
    detailResizeFrame = 0;
    if (!els.detailPanel.dataset.restaurantId || (window.innerWidth <= 980 && !state.mobileDetailOpen)) return;
    if (!els.detailPanel.getBoundingClientRect().height) return;
    const position = detailSectionState()?.position ?? els.detailPanel.scrollTop;
    applyDetailSection({ immediateIndicator: true });
    els.detailPanel.scrollTop = position;
    syncDetailFabScrollOrigin();
  });
}, {passive:true});
function animateDetailSection(panel, fromTransform, fromOpacity = 1, { duration, rebound = false } = {}) {
  if (!panel || prefersReducedMotion() || document.documentElement.dataset.overlayInput === "keyboard") return;
  detailSectionAnimation?.cancel();
  detailSectionAnimation = panel.animate(
    [{ opacity: fromOpacity, transform: fromTransform }, { opacity: 1, transform: "none" }],
    rebound
      // impeccable-disable-next-line bounce-easing -- approved UI-13 swipe rebound (skipped on reduced-motion/keyboard)
      ? { duration: duration ?? 280, easing: "cubic-bezier(0.34, 1.35, 0.64, 1)" }
      : { duration: duration ?? 210, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }
  );
}
function selectDetailSection(section, { opener = null, animate = true, preserveScroll = false, swipeDirection = 0, velocity = 0, event = null } = {}) {
  const view = detailSectionState();
  if (!view || !DETAIL_SECTIONS.includes(section)) return;
  if (detailSwipeGesture?.sectionSwipe) clearDetailSwipeGesture();
  if (view.selected === section && opener?.matches('[role="tab"]')) {
    view.auto = false;
    return;
  }
  const scrollTop = els.detailPanel.scrollTop;
  const previous = view.selected, changed = previous !== section;
  if (changed && animate && (opener || swipeDirection)) {
    triggerHaptic("selection", { event });
  }
  const anchor = detailSectionAnchor();
  const offset = Math.max(0, scrollTop - anchor);
  if (changed) view.scrolls[previous] = offset;
  // A short tab can force us back to its start. Undo that jump on a
  // direct return, unless the user has scrolled back up into the hero.
  const resume = changed && preserveScroll && view.returnSection === section && scrollTop >= anchor - 1;
  if (changed) view.returnSection = null;
  const targetTop = resume ? anchor + view.scrolls[section] : scrollTop;
  view.extents[section] = preserveScroll ? Math.max(0, targetTop - anchor) : (view.scrolls[section] ?? 0);
  chooseDetailSection(view, section);
  detailSectionAnimation?.cancel(); detailSectionAnimation = null;
  applyDetailSection();
  if (section === 'dishes') {
    syncSegmentedSlot("dishesFilter", els.detailPanel.querySelector(".dishes-filter-pills"), {
      itemSelector: ".dishes-filter-pill",
      variant: "strong"
    }, { immediate: true });
  }
  if (section === 'reviews') { restaurantReviewsId = currentRestaurant().id; renderRestaurantReviewsSheet(); }
  if (section === 'photos') {
    photoLibrary.restaurantId = currentRestaurant().id;
    photoLibrary.filter = view.filter;
    renderPhotoLibrary({ immediatePill: true });
  }
  const panel = els.detailPanel.querySelector(`#detail-${section}-panel`);
  if (preserveScroll) {
    els.detailPanel.scrollTop = targetTop;
    // A long menu can leave the entire next list above the sticky tabs.
    // Drop the extra scroll extent only when there is no content in view.
    if (changed && view.extents[section] > 0 && panel?.lastElementChild &&
        panel.lastElementChild.getBoundingClientRect().bottom <=
        els.detailPanel.querySelector('.detail-section-nav').getBoundingClientRect().bottom) {
      if (!resume) view.returnSection = previous;
      view.extents[section] = 0;
      applyDetailSection({ immediateIndicator: true });
      els.detailPanel.scrollTop = detailSectionAnchor();
    }
  } else if (changed || opener) els.detailPanel.scrollTop = detailSectionAnchor() + (view.scrolls[section] ?? 0);
  rememberDetailSectionPosition();
  syncDetailFabScrollOrigin();
  if (opener && !opener.matches('[role="tab"]')) panel?.focus({preventScroll:true});
  if (changed && animate) {
    const dir = swipeDirection || Math.sign(DETAIL_SECTIONS.indexOf(section) - DETAIL_SECTIONS.indexOf(previous));
    const travel = swipeDirection ? 48 : 16;
    const duration = swipeDirection ? Math.round(Math.max(165, Math.min(230, 230 - velocity * 45))) : 180;
    // Pure horizontal translate avoids scaling around the vertical midpoint of tall scrollable panels.
    const from = dir ? `translate3d(${dir * travel}px, 0, 0)` : 'translate3d(0, 4px, 0)';
    animateDetailSection(panel, from, 0.58, { duration });
  }
}
function updateActiveDetailSection() { applyDetailSection(); }

function updateDetailResults(update) {
  const panel = els.detailPanel;
  const scrollTop = panel.scrollTop;
  // Reserve the active pane's scroll extent before a filter makes it shorter.
  rememberDetailSectionPosition();
  applyDetailSection();
  update();
  panel.scrollTop = scrollTop;
  syncDetailFabScrollOrigin();
}
els.detailPanel.addEventListener('keydown', event => {
  const tab = event.target.closest('[role="tab"]');
  if (!tab || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
  event.preventDefault();
  const tabs = [...els.detailPanel.querySelectorAll('[role="tab"]')], index = tabs.indexOf(tab);
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length-1 : (index+(event.key === 'ArrowRight' ? 1 : -1)+tabs.length)%tabs.length;
  selectDetailSection(tabs[next].dataset.section,{animate:false,preserveScroll:true}); tabs[next].focus({preventScroll:true});
});

els.detailPanel.addEventListener("click", (event) => {
  let target = event.target.closest("[data-action]");
  if (!target && !event.target.closest("a, button, input, select, textarea, summary")) {
    target = event.target.closest(".dish-card--compact")?.querySelector('[data-action="open-dish-reviews"]');
  }
  const action = target?.dataset.action;
  if (action === 'open-restaurant-reviews') openRestaurantReviewsSheet(target, event.detail !== 0);
  if (action === 'select-detail-section') selectDetailSection(target.dataset.section,{opener:target,animate:event.detail !== 0,preserveScroll:true,event});
  if (action === 'review-actions') openOwnReviewActions(target);
  if (action === 'jump-section') {
    if (DETAIL_SECTIONS.includes(target.dataset.section)) { selectDetailSection(target.dataset.section,{opener:target,animate:event.detail !== 0,preserveScroll:true,event}); return; }
    const selector = { dishes: '.detail-dishes-heading h3', reviews: '.ratings-breakdown h3', photos: '.detail-photos-heading h3' }[target.dataset.section];
    const section = selector && els.detailPanel.querySelector(selector);
    if (section) { section.tabIndex = -1; section.scrollIntoView({ block: 'start', behavior: 'auto' }); section.focus({ preventScroll: true }); updateActiveDetailSection(); }
  }
  if (action === "share-place") {
    sharePlace(currentRestaurant()?.id);
  }
  if (action === "open-place-actions") openPlaceActionMenu(currentRestaurant()?.id, target);
  if (action === "edit-restaurant") openRestaurantModal(currentRestaurant()?.id);
  if (action === "add-ordering-method") openRestaurantModal(currentRestaurant()?.id, { focusOrderChannels: true });
  if (action === "toggle-good-to-know") {
    const id = target.dataset.restaurantId || currentRestaurant()?.id;
    if (id) {
      const collapsing = expandedGoodToKnow.has(id);
      if (collapsing) expandedGoodToKnow.delete(id);
      else expandedGoodToKnow.add(id);
      renderDetail({ preserveScroll: true });
      if (collapsing) {
        els.detailPanel.querySelector(".detail-good-to-know-more")?.scrollIntoView({ block: "nearest", behavior: "instant" });
      }
    }
  }
  if (action === "quick-add-location" || action === "quick-add-cuisine") openQuickMetadata(action === "quick-add-location" ? "location" : "cuisine", target);
  if (action === "write-restaurant-rating") openRestaurantRatingModal(currentRestaurant()?.id);
  if (action === "back-to-list") {
    closeMobileDetail();
  }
  if (action === "close-desktop-detail") {
    closeDesktopDetail();
  }
  const pointerActivated = event.detail !== 0 && document.documentElement.dataset.overlayInput !== "keyboard";
  if (action === "toggle-want") void toggleWantToGo(target.dataset.restaurantId, { animate: pointerActivated, event });
  if (action === "mark-been") void markRestaurantBeen(target.dataset.restaurantId);
  if (action === "sign-in-google") void signInWithGoogle();
  if (action === "add-dish") openDishModal();
  if (action === "add-cover-photo") {
    if (!requireEditor()) return;
    document.querySelector("#photoLibraryInput")?.click();
  }
  if (action === "set-dish-filter") {
    const view = detailSectionState();
    const filter = target.dataset.dishFilter;
    const grid = target.closest("#detail-dishes-panel")?.querySelector(".dish-grid");
    if (view && grid && ["all", "must_order", "top"].includes(filter) && view.dishFilter !== filter) {
      triggerHaptic("selection", { event });
      view.dishFilter = filter;
      const dishes = filterDetailDishes(activeRecords(currentRestaurant().dishes ?? []), filter);
      updateDetailResults(() => updateDishGrid(grid, renderDishes(dishes), filter));
      syncSegmentedSlot("dishesFilter", target.closest(".dishes-filter-pills"), {
        itemSelector: ".dishes-filter-pill",
        variant: "strong"
      });
    }
  }
  if (action === "open-dish-actions") openDishActionMenu(target.dataset.dishId, target);
  if (action === "open-dish-reviews") openDishReviewsSheet(target.dataset.dishId, target);
  if (action === "write-dish-review") openDishReviewModal(target.dataset.dishId, target);
  if (action === "toggle-dish-like") void toggleDishLike(target.dataset.dishId, target, { animate: pointerActivated, event });
  if (action === "show-dish-likes") openDishLikes(target.dataset.dishId, target);
  if (action === "open-photo") openPhotoLightbox(target.dataset.photoSrc);
  if (action === "remove-rating") removeRating(target.dataset.email);
  if (action === "remove-dish-rating") removeDishRating(target.dataset.dishId, target.dataset.email);
});

for (const input of [els.dishPhotoInput, els.dishCameraInput]) input.addEventListener('change', async () => {
  const files = [...input.files];
  await handleDishPhotoFiles(files);
  input.value = '';
});
els.photoPreview.addEventListener("click", (event) => {
  const action = event.target.closest("[data-photo-action]")?.dataset.photoAction;
  if (action === "change") {
    els.dishPhotoInput.click();
    return;
  }
  if (action === "remove") {
    state.pendingPhoto = state.originalDishPhoto;
    state.pendingPhotoFile = null;
    els.dishPhotoInput.value = "";
    els.dishCameraInput.value = "";
    renderPhotoPreview();
    saveDishDraft();
  }
});

els.closePhotoLightbox.addEventListener("click", closePhotoLightbox);
els.photoLightbox.addEventListener("click", (event) => {
  if (event.target === els.photoLightbox) closePhotoLightbox();
});
els.photoLightbox.addEventListener("close", syncThemeColor);
document.querySelector("#sharedGallery")?.addEventListener("close", syncThemeColor);

// Prevent tapping outside the Account popover from clicking through to underlying cards.
(() => {
  const menu = els.accountMenu;
  if (!menu) return;
  let guardTimer = null;
  const clearGuard = () => {
    if (guardTimer) { clearTimeout(guardTimer); guardTimer = null; }
    document.removeEventListener("click", suppressAccountDismissClick, true);
  };
  function suppressAccountDismissClick(event) {
    clearGuard();
    if (menu.contains(event.target) || els.accountMenuButton?.contains(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
  }
  document.addEventListener("pointerdown", (event) => {
    try {
      if (!menu.matches(":popover-open")) return;
    } catch { return; }
    if (menu.contains(event.target) || els.accountMenuButton?.contains(event.target)) return;
    clearGuard();
    document.addEventListener("click", suppressAccountDismissClick, true);
    guardTimer = setTimeout(clearGuard, 350);
  }, { capture: true, passive: true });
})();

els.importInput.addEventListener("change", () => {
  const file = els.importInput.files[0];
  if (file) importData(file);
  els.importInput.value = "";
});

window.addEventListener("online", () => {
  if (canUseSupabase) {
    void refreshLog({ announce: false }).then(() => syncPendingOperations()).then(() => resumeQueuedPhotoUploads({ retryFailed: true }));
  } else {
    render();
    void resumeQueuedPhotoUploads({ retryFailed: true });
  }
});
window.addEventListener("offline", () => {
  render();
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    refreshAccessWhenStale();
    void resumeQueuedPhotoUploads();
  }
});

function startNavigation() {
  try {
    history.scrollRestoration = "manual";
  } catch {
    // Some browsers keep automatic restoration; manual back still restores list scroll.
  }
  if (!hasOAuthParams() && !window.history.state?.foodlog) {
    window.history.replaceState(currentBrowseSnapshot(), document.title, browseUrl());
  }
  window.addEventListener("popstate", (event) => {
    if (hasOAuthParams() || hasOAuthCallbackInUrl()) return;
    const snapshot = event.state?.foodlog ? event.state : snapshotFromLocation();
    const requested = pendingPopstateNavigation;
    pendingPopstateNavigation = null;
    const transition = requested?.transition ?? !(snapshot.mobileDetailOpen || snapshot.desktopDetailOpen || state.desktopDetailOpen);
    const closingMobileDetail = state.mobileDetailOpen && !snapshot.mobileDetailOpen && window.innerWidth <= 980;
    if (closingMobileDetail && !requested && !prefersReducedMotion()) {
      closePlaceViewOverlays();
      settleMobileDetailClosed(() => applyBrowseSnapshot(snapshot, { transition: false }), { historyCommitted: true });
      return;
    }
    applyBrowseSnapshot(snapshot, { transition, focus: requested?.focus });
  });
}

const quickMetadataDialog = document.querySelector('#quickMetadataModal');
const quickMetadataForm = document.querySelector('#quickMetadataForm');
const quickMetadataInput = document.querySelector('#quickMetadataInput');
const quickMetadataError = document.querySelector('#quickMetadataError');
initLookupCombobox(
  els.locationSelect,
  document.querySelector('#locationOptions'),
  document.querySelector('#locationMatchStatus'),
  'location'
);
initLookupCombobox(
  els.cuisineSelect,
  document.querySelector('#cuisineOptions'),
  document.querySelector('#cuisineMatchStatus'),
  'cuisine'
);
const quickMetadataLookupController = initLookupCombobox(
  quickMetadataInput,
  document.querySelector('#quickMetadataOptions'),
  document.querySelector('#quickMetadataMatchStatus'),
  'location'
);
let quickMetadataContext = null;

function openQuickMetadata(field, opener) {
  const restaurant = currentRestaurant();
  if (!['location', 'cuisine'].includes(field) || !restaurant || !canManageRestaurant(restaurant)) return;
  quickMetadataContext = { restaurantId: restaurant.id, field, opener };
  const controller = lookupComboboxes.get(quickMetadataInput);
  if (controller) { controller.confirmedNewValue = ''; controller.creating = false; }
  const label = field === 'location' ? 'Location' : 'Cuisine';
  document.querySelector('#quickMetadataTitle').textContent = `Add ${field}`;
  document.querySelector('#quickMetadataRestaurant').textContent = restaurant.name;
  document.querySelector('#quickMetadataLabel').textContent = label;
  quickMetadataForm.querySelector('[type="submit"]').textContent = `Save ${field}`;
  quickMetadataInput.value = restaurant[field] ?? '';
  quickMetadataInput.placeholder = field === 'location' ? 'e.g. Zamalek' : 'e.g. Japanese';
  quickMetadataInput.autocomplete = field === 'location' ? 'address-level2' : 'off';
  document.querySelector('#quickMetadataOptions').setAttribute(
    'aria-label',
    field === 'location' ? 'Existing locations' : 'Existing cuisines'
  );
  quickMetadataLookupController.confirmedNewValue = '';
  updateLookupCombobox(quickMetadataInput, field, mergedLookupOptions(field));
  quickMetadataError.hidden = true;
  quickMetadataInput.removeAttribute('aria-invalid');
  quickMetadataLookupController.phoneTrigger.removeAttribute('aria-invalid');
  renderLookupCombobox(quickMetadataLookupController, { open: false });
  setFormPending(quickMetadataForm, false, '');
  quickMetadataDialog.showModal();
  lookupFocusTarget(quickMetadataLookupController).focus();
}

async function saveQuickRestaurantField(restaurant, field, value) {
  if (!['location', 'cuisine'].includes(field) || !canManageRestaurant(restaurant)) {
    throw new Error('You no longer have permission to edit this restaurant.');
  }
  if (canUseSupabase && (!state.remoteReady || restaurant.pendingSync)) {
    throw new Error('Connect and let this restaurant sync before saving. Your entry is still here.');
  }
  const updatedAt = Date.now();
  const updatedBy = currentRaterIdentity().name;
  if (state.remoteReady) {
    // Patch one field only: never send the full restaurant or its ratings here.
    const { data, error } = await client.from('restaurants')
      .update({ [field]: value, updated_at: new Date(updatedAt).toISOString(), updated_by: updatedBy })
      .eq('id', restaurant.id).is('deleted_at', null)
      .select(`id,${field},updated_at,updated_by`).single();
    if (error) throw error;
    if (!data) throw new Error('This restaurant could not be updated. Reopen it and try again.');
    Object.assign(restaurant, { [field]: data[field], [`${field}Id`]: exactLookupEntry(data[field], lookupCatalog(field))?.id ?? null, updatedAt: new Date(data.updated_at).getTime(), updatedBy: data.updated_by });
    saveLocalData();
  } else {
    const previous = { [field]: restaurant[field], [`${field}Id`]: restaurant[`${field}Id`], updatedAt: restaurant.updatedAt, updatedBy: restaurant.updatedBy };
    Object.assign(restaurant, { [field]: value, [`${field}Id`]: exactLookupEntry(value, lookupCatalog(field))?.id ?? `local:${field}:${lookupKey(value)}`, updatedAt, updatedBy });
    if (!saveLocalData()) {
      Object.assign(restaurant, previous);
      throw new Error('This device could not save the change. Your entry is still here; try again.');
    }
    recordLocalActivity('edit', 'restaurant', restaurant.id, { field, value });
  }
}

quickMetadataDialog.addEventListener('cancel', event => {
  if (state.submitting.has('quick-metadata')) event.preventDefault();
});
bindBackdropDismiss(quickMetadataDialog, () => {
  if (!state.submitting.has('quick-metadata')) quickMetadataDialog.close();
});
quickMetadataDialog.addEventListener('close', () => {
  const opener = quickMetadataContext?.opener;
  quickMetadataContext = null;
  (opener?.isConnected ? opener : els.detailPanel.querySelector('.detail-more-action'))?.focus({ preventScroll: true });
});
document.querySelector('#cancelQuickMetadata').onclick = () => {
  if (!state.submitting.has('quick-metadata')) quickMetadataDialog.close();
};
quickMetadataForm.onsubmit = async event => {
  event.preventDefault();
  if (!quickMetadataContext || state.submitting.has('quick-metadata')) return;
  const { restaurantId, field } = quickMetadataContext;
  const restaurant = restaurantById(restaurantId);
  const lookupResolution = resolveLookupValue(quickMetadataInput, { requireDecision: true });
  const value = lookupResolution.value;
  quickMetadataError.hidden = true;
  quickMetadataInput.removeAttribute('aria-invalid');
  if (!value) {
    quickMetadataError.textContent = `Choose a ${field} or add a new one.`;
    quickMetadataError.hidden = false;
    quickMetadataInput.setAttribute('aria-invalid', 'true');
    quickMetadataLookupController.phoneTrigger.setAttribute('aria-invalid', 'true');
    lookupFocusTarget(quickMetadataLookupController).focus();
    return;
  }
  if (!lookupResolution.valid) {
    quickMetadataError.textContent = `${lookupResolution.suggestion ? `Choose ${lookupResolution.suggestion}, or ` : "Please "}confirm that “${value}” is a new ${field}.`;
    quickMetadataError.hidden = false;
    quickMetadataInput.setAttribute('aria-invalid', 'true');
    quickMetadataLookupController.phoneTrigger.setAttribute('aria-invalid', 'true');
    if (openMobileLookup(quickMetadataLookupController, { reviewValue: true })) return;
    lookupResolution.controller.status.querySelector('[data-lookup-use], [data-lookup-confirm]')?.focus();
    return;
  }
  quickMetadataInput.disabled = true;
  quickMetadataLookupController.phoneTrigger.disabled = true;
  try {
    await withSubmission('quick-metadata', quickMetadataForm, async () => {
      if (!restaurant || restaurant.deletedAt) throw new Error('This restaurant is no longer available.');
      await saveQuickRestaurantField(restaurant, field, value);
      try {
        await registerLookupValues(field === 'location' ? value : '', field === 'cuisine' ? value : '');
      } catch (error) { console.warn('Field saved; suggestions could not refresh', error.message); }
      render();
      quickMetadataDialog.close();
      showToast(`${field === 'location' ? 'Location' : 'Cuisine'} added`);
    });
  } catch (error) {
    // withSubmission keeps the inline error and entered value available for retry.
    console.warn('Quick restaurant detail save failed', error.message);
  } finally {
    quickMetadataInput.disabled = false;
    quickMetadataLookupController.phoneTrigger.disabled = false;
    if (quickMetadataDialog.open) lookupFocusTarget(quickMetadataLookupController).focus();
  }
};
quickMetadataInput.addEventListener('input', () => {
  quickMetadataError.hidden = true;
  quickMetadataInput.removeAttribute('aria-invalid');
  quickMetadataLookupController.phoneTrigger.removeAttribute('aria-invalid');
});

const restaurantPhotoQueue = [];
let restaurantQueueOwner = null;
const dishPhotoQueue = [];
let dishQueueOwner = null;
const contributionQueue = [];
let contributionDishId = null;
let contributionRestaurantId = null;
let photoQueueAnnouncementShown = false;
let photoUploadRun = null;
let photoUploadRerun = false;
let photoUploadRetryRequested = false;
const activePhotoUploads = new Set();
const volatilePhotoQueue = new Map();
const photoQueueWrites = createPhotoWriteCoordinator();
let recoveryPreviewUrls = [];

function photoQueueUserId() {
  return state.session?.user?.id ?? (canUseSupabase ? "" : "local");
}

function releasePhotoQueue(queue) {
  for (const photo of queue) URL.revokeObjectURL(photo.preview);
  queue.length = 0;
}

async function refreshPhotoRecoveryStatus({ announce = false } = {}) {
  try {
    let items = [];
    try { items = await photoQueueStore.list(); }
    catch (error) { console.warn('Could not read saved photo selections', error.message); }
    const userId = photoQueueUserId();
    const owned = userId ? items.filter((item) => item.userId === userId) : [];
    const older = items.filter((item) => !item.userId);
    const volatile = [...volatilePhotoQueue.values()].map((entry) => entry.pending)
      .filter((item) => item.userId === userId && !owned.some((saved) => saved.id === item.id));
    const visible = [...owned, ...volatile, ...older];
    const total = visible.length;
    els.photoRecoveryPanel.hidden = total === 0;
    recoveryPreviewUrls.forEach((url) => URL.revokeObjectURL(url));
    recoveryPreviewUrls = [];
    const list = document.querySelector('#photoRecoveryList');
    if (list) {
      list.replaceChildren();
      for (const item of visible.slice(0, 12)) {
        const row = document.createElement('li');
        row.className = 'photo-recovery-item';
        if (item.file instanceof Blob) {
          const image = document.createElement('img');
          image.src = URL.createObjectURL(item.file);
          recoveryPreviewUrls.push(image.src);
          image.alt = '';
          row.append(image);
        }
        const copy = document.createElement('span');
        const stage = volatile.some((entry) => entry.id === item.id) ? 'Recovery copy unavailable' : !item.ready ? 'Selected for the form' : item.stage === 'uploading' ? 'Uploading' : item.stage === 'failed' ? 'Needs retry' : 'Waiting to upload';
        copy.textContent = `${item.name || 'Photo'} · ${stage}${item.error ? ` · ${item.error}` : ''}`;
        row.append(copy);
        list.append(row);
      }
    }
    if (!total) return;
    els.photoRecoveryTitle.textContent = `${total} photo${total === 1 ? "" : "s"} waiting on this device`;
    els.photoRecoveryDetail.textContent = volatile.length
      ? "This device could not keep a recovery copy. Keep Savour open, free some storage, and tap Retry photos."
      : older.length
      ? "Older selections need the matching account and place. You can discard unmatched selections here."
      : visible.some((item) => item.stage === 'failed')
        ? "Some photos need attention. Tap Retry photos when connected."
        : "Photos continue uploading while Savour is open and connected.";
    const retry = document.querySelector('#retryQueuedPhotosButton');
    if (retry) retry.hidden = !owned.some((item) => item.ready && item.stage === 'failed') && !volatile.length;
    if (announce && owned.length && !photoQueueAnnouncementShown) {
      photoQueueAnnouncementShown = true;
      showToast(`${owned.length} photo${owned.length === 1 ? "" : "s"} ready to continue uploading.`);
    }
  } catch (error) {
    console.warn("Could not read interrupted photo uploads", error.message);
  }
}

async function hydrateQueuedPhotos(queue, target, scope, { ownerMatches = () => true } = {}) {
  const userId = photoQueueUserId();
  if (!userId) return 0;
  try {
    const items = await photoQueueStore.list({ ...scope, userId });
    if (!ownerMatches()) return 0;
    const knownIds = new Set(queue.map((item) => item.id));
    let restored = 0;
    for (const item of items) {
      // Bound uploads belong to the background coordinator, not a newly opened form.
      if (item.ready || knownIds.has(item.id) || !(item.file instanceof Blob)) continue;
      queue.push({
        ...item,
        preview: URL.createObjectURL(item.file)
      });
      knownIds.add(item.id);
      restored += 1;
    }
    renderQueuedPhotos(queue, target);
    return restored;
  } catch (error) {
    console.warn("Could not restore interrupted photo uploads", error.message);
    return 0;
  }
}

async function removeQueuedPhoto(queue, photo, target) {
  const index = queue.indexOf(photo);
  if (index < 0) return;
  photo.cancelled = true;
  URL.revokeObjectURL(photo.preview);
  queue.splice(index, 1);
  await forgetQueuedPhoto(photo.id);
  if (queue === dishPhotoQueue) {
    state.pendingPhotoFile = queue[0]?.file ?? null;
    renderPhotoPreview();
    saveDishDraft();
  } else {
    renderQueuedPhotos(queue, target);
  }
  await refreshPhotoRecoveryStatus();
}

function renderQueuedPhotos(queue, target) {
  if (!target) return;
  const isCoverTray = target.classList.contains("capture-cover-tray");
  const hasStatusWarning = queue.some((photo) => photo.persisted === false || photo.stage === "failed");
  if (isCoverTray) {
    target.classList.toggle("is-single-clean", queue.length === 1 && !hasStatusWarning);
    target.classList.toggle("has-warning", hasStatusWarning);
  }
  target.replaceChildren();
  for (const [index, photo] of queue.entries()) {
    const figure = document.createElement('figure');
    const photoName = photo.name || photo.file?.name || 'Photo';
    const image = document.createElement('img'); image.src = photo.preview; image.alt = photoName;
    const isWarning = photo.persisted === false || photo.stage === 'failed';
    const caption = document.createElement('figcaption');
    caption.textContent = photo.persisted === false ? 'Selected · recovery copy unavailable' : photo.stage === 'failed' ? 'Needs retry' : 'Ready to upload';
    if (isCoverTray && !isWarning) caption.className = 'visually-hidden';
    else if (isCoverTray && isWarning) caption.className = 'capture-tray-status';

    const button = document.createElement('button'); button.type = 'button';
    button.setAttribute('aria-label', `Remove ${photoName} from selection`);
    if (isCoverTray) {
      figure.className = `capture-tray-item${index === 0 ? ' is-cover' : ''}${isWarning ? ' is-warning' : ''}`;
      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'capture-tray-thumb-wrap';
      if (queue.length > 1 && index > 0) {
        const selectBtn = document.createElement('button');
        selectBtn.type = 'button';
        selectBtn.className = 'capture-tray-select';
        selectBtn.setAttribute('aria-label', `Set ${photoName} as cover photo`);
        selectBtn.append(image);
        selectBtn.onclick = () => {
          const currentIdx = queue.indexOf(photo);
          if (currentIdx > 0) {
            queue.splice(currentIdx, 1);
            queue.unshift(photo);
            renderQueuedPhotos(queue, target);
          }
        };
        thumbWrap.append(selectBtn);
      } else {
        thumbWrap.append(image);
      }
      if (index === 0 && queue.length > 1) {
        const badge = document.createElement('span');
        badge.className = 'capture-tray-cover-badge';
        badge.textContent = 'Cover';
        thumbWrap.append(badge);
      }
      button.className = 'capture-tray-remove';
      button.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true" focusable="false"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>';
      button.onclick = () => removeQueuedPhoto(queue, photo, target);
      thumbWrap.append(button);
      figure.append(thumbWrap, caption);
    } else {
      button.className = 'text-action'; button.textContent = 'Remove';
      button.onclick = () => removeQueuedPhoto(queue, photo, target);
      figure.append(image, caption, button);
    }
    target.append(figure);
  }
  if (queue === restaurantPhotoQueue) syncRestaurantLiveCover();
  if (queue === dishPhotoQueue) syncDishLiveCover();
}

async function rememberQueuedPhoto(pending, extras = {}) {
  return photoQueueWrites.run(pending.id, async () => {
    if (pending.cancelled) return true;
    try {
      pending.name ||= pending.file?.name || 'photo.jpg';
      pending.file = await (pending.fileCopy ?? retainPhotoFile(pending.file));
      pending.fileCopy = null;
      pending.queuedAt ||= Date.now();
      await photoQueueStore.put(queuedPhotoRecord({
        id: pending.id,
        file: pending.file,
        kind: extras.kind || pending.kind || "dish",
        restaurantId: extras.restaurantId || pending.restaurantId || "",
        dishId: extras.dishId || pending.dishId || "",
        userId: extras.userId ?? pending.userId ?? photoQueueUserId(),
        path: pending.path || "",
        thumbPath: pending.thumbPath || "",
        stage: pending.stage || "queued",
        error: pending.error || "",
        uploaded: Boolean(pending.uploaded),
        ready: Boolean(pending.ready),
        name: pending.name || pending.file?.name || 'photo.jpg',
        sourcePhotoId: extras.sourcePhotoId || pending.sourcePhotoId || '',
        queuedAt: pending.queuedAt
      }));
      pending.persisted = true;
      volatilePhotoQueue.delete(pending.id);
      return true;
    } catch (error) {
      console.warn("Could not keep the selected photo on this device", error?.message || error);
      pending.persisted = false;
      volatilePhotoQueue.set(pending.id, { pending });
      void refreshPhotoRecoveryStatus();
      return false;
    }
  });
}

async function forgetQueuedPhoto(id) {
  volatilePhotoQueue.delete(id);
  try {
    await photoQueueWrites.run(id, () => {
      volatilePhotoQueue.delete(id);
      return photoQueueStore.remove(id);
    });
  } catch (error) {
    console.warn("Could not clear a saved photo from this device", error.message);
  }
}

async function restoreQueuedPhotos() {
  await refreshPhotoRecoveryStatus({ announce: true });
}

async function queuePhotos(files, queue, target, extras = {}) {
  const selected = [];
  for (const file of files) {
    if (!file.type.startsWith('image/')) { showToast('Please choose image files.'); continue; }
    if (queue.length >= 12) { showToast('Add up to 12 photos at a time.'); break; }
    if (file.size > 20 * 1024 * 1024) { showToast('Choose photos smaller than 20 MB.'); continue; }
    const pending = { id: crypto.randomUUID(), file, name: file.name, preview: URL.createObjectURL(file), path: '', thumbPath: '', stage:'queued', ...extras };
    pending.fileCopy = retainPhotoFile(file);
    void pending.fileCopy.catch(() => {});
    queue.push(pending);
    selected.push(pending);
  }
  // Register the entire selection before yielding so an immediate Save includes it all.
  renderQueuedPhotos(queue, target);
  for (const pending of selected) {
    if (!await rememberQueuedPhoto(pending, extras)) showToast('Photo is selected, but this device could not keep a recovery copy. Keep this page open and try again.');
  }
  renderQueuedPhotos(queue, target);
  await refreshPhotoRecoveryStatus();
}

function clearPhotoQueue(queue) {
  const ids = [];
  for (const photo of queue) {
    photo.cancelled = true;
    URL.revokeObjectURL(photo.preview);
    ids.push(photo.id);
  }
  queue.length = 0;
  void Promise.all(ids.map((id) => forgetQueuedPhoto(id))).then(() => refreshPhotoRecoveryStatus());
}

function updatePhotoUploadProgress(target, { completed = 0, total = 0, label = "Uploading photos" } = {}) {
  if (!target) return;
  if (!total) {
    target.hidden = true;
    return;
  }
  const percentage = Math.round((completed / total) * 100);
  target.hidden = false;
  target.style.setProperty("--upload-progress", String(Math.max(0, Math.min(1, completed / total))));
  target.querySelector('[data-upload-label]').textContent = label;
  target.querySelector('[data-upload-count]').textContent = `${percentage}% · ${completed} of ${total}`;
  const meter = target.querySelector('[data-upload-meter]');
  meter.value = percentage;
  meter.textContent = `${percentage}%`;
}

async function persistPhotoQueue(queue, restaurant, dish = null, progressTarget = null, { allowVolatile = false } = {}) {
  if (!queue.length) return;
  if (canUseSupabase && !state.remoteReady) throw new Error('Connect to Cloud to upload photos. Your selection is still here.');
  if (canUseSupabase && (!state.session || !state.canEdit || !navigator.onLine)) throw new Error('Reconnect as an approved editor to upload photos.');
  const total = queue.length;
  let completed = 0;
  const action = state.remoteReady ? 'Uploading' : 'Saving';
  for (const pending of queue) {
    if (pending.userId && pending.userId !== photoQueueUserId()) throw new Error('Sign in with the account that selected this photo to continue.');
    pending.kind = dish ? (pending.kind === 'contribution' ? 'contribution' : 'dish') : 'restaurant';
    pending.restaurantId = restaurant.id;
    pending.dishId = dish?.id ?? '';
    pending.userId = photoQueueUserId();
    pending.ready = true;
    if (!await rememberQueuedPhoto(pending) && !allowVolatile) throw new Error('This device could not keep a recovery copy of the photo. Free some device storage and retry.');
  }
  updatePhotoUploadProgress(progressTarget, { completed, total, label:`${action} photo 1 of ${total}` });
  const remaining = [...queue];
  const failures = [];
  for (const pending of remaining) {
    if (activePhotoUploads.has(pending.id)) continue;
    activePhotoUploads.add(pending.id);
    const actorId = pending.userId;
    try {
      updatePhotoUploadProgress(progressTarget, { completed, total, label:`${action} photo ${completed + 1} of ${total}` });
      pending.stage = 'uploading';
      pending.error = '';
      await rememberQueuedPhoto(pending);
      const work = (async () => {
        if (state.remoteReady) {
          const table = dish ? 'dish_photos' : 'restaurant_photos';
          await retryTransient(() => commitQueuedPhoto(pending, {
            upload: (file, record) => (dish ? uploadDishPhoto : uploadRestaurantPhoto)(file, record),
            insert: (id, path, thumbPath) => client.from(table).insert({
              id,
              photo_path: path,
              ...(thumbPath && state.thumbColumnsReady ? { thumb_path: thumbPath } : {}),
              ...(dish ? { dish_id: dish.id } : { restaurant_id: restaurant.id })
            }),
            find: id => client.from(table).select('id,photo_path').eq('id', id).maybeSingle()
          }), { attempts: 3 });
          return {
            id: pending.id,
            userId: state.session?.user?.id ?? "",
            photoPath: pending.path,
            thumbPath: pending.thumbPath || "",
            photo: publicPhotoUrl(pending.path),
            thumb: publicPhotoUrl(pending.thumbPath) || publicPhotoUrl(pending.path),
            contributorName: currentRaterIdentity().name,
            createdAt: Date.now()
          };
        }
        const { original: compressed } = await preparePhotoVariants(pending.file);
        const data = await new Promise((resolve,reject) => { const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(reader.error);reader.readAsDataURL(compressed); });
        return { id: pending.id, userId: state.session?.user?.id ?? "", photoPath:'', thumbPath:'', photo:data, thumb:data, contributorName:currentRaterIdentity().name, createdAt:Date.now() };
      })();
      // Supabase Storage's upload API has no abort option. Keep this photo locked
      // until the original request settles, even if the UI deadline expires.
      void work.finally(() => activePhotoUploads.delete(pending.id)).catch(() => {});
      const photo = await withTimeout(work, PHOTO_QUEUE_STEP_TIMEOUT_MS, "Photo upload is taking too long. Check your connection and retry when it finishes.");
      if (actorId !== photoQueueUserId()) throw new Error('Account changed while the photo was uploading. Sign back in to retry.');
      const liveRestaurant = restaurantById(restaurant.id) ?? restaurant;
      const owner = dish ? liveRestaurant.dishes?.find((entry) => entry.id === dish.id) ?? dish : liveRestaurant;
      owner.photos ??= [];
      if (!owner.photos.some(p => p.id === photo.id)) owner.photos.push(photo);
      state.dataVersion += 1;
      saveLocalData();
      URL.revokeObjectURL(pending.preview);
      const index = queue.indexOf(pending);
      if (index >= 0) queue.splice(index, 1);
      await forgetQueuedPhoto(pending.id);
      if (dish && pending.sourcePhotoId) void retireSourcePlacePhoto(restaurant.id, pending.sourcePhotoId);
      completed += 1;
      updatePhotoUploadProgress(progressTarget, { completed, total, label:completed === total ? 'Upload complete' : `${action} photo ${completed + 1} of ${total}` });
    } catch (error) {
      pending.stage = 'failed';
      pending.error = error.message || 'Photo upload failed';
      await rememberQueuedPhoto(pending);
      failures.push(error);
      updatePhotoUploadProgress(progressTarget, { completed, total, label:'Some photos need retry' });
    }
    await refreshPhotoRecoveryStatus();
  }
  if (failures.length) throw new Error(`${failures.length} photo${failures.length === 1 ? '' : 's'} could not upload. Retry from Settings.`);
}

async function queueSavedPhotosInBackground(queue, restaurant, dish = null) {
  if (!queue.length) return 0;
  const count = queue.length;
  for (const pending of queue) {
    pending.kind = dish ? (pending.kind === 'contribution' ? 'contribution' : 'dish') : 'restaurant';
    pending.restaurantId = restaurant.id;
    pending.dishId = dish?.id ?? '';
    pending.userId = photoQueueUserId();
    pending.ready = true;
    pending.stage = 'queued';
    pending.error = '';
  }
  for (const pending of queue) {
    if (!await rememberQueuedPhoto(pending)) {
      for (const selected of queue) volatilePhotoQueue.set(selected.id, { pending: selected });
      void refreshPhotoRecoveryStatus();
      // When device storage fails, keep the live selection and try uploading now.
      // A failed upload retains the form and immutable image for retry.
      await persistPhotoQueue(queue, restaurant, dish, null, { allowVolatile: true });
      return count;
    }
  }
  releasePhotoQueue(queue);
  await refreshPhotoRecoveryStatus();
  void resumeQueuedPhotoUploads();
  return count;
}

function resumeQueuedPhotoUploads({ retryFailed = false } = {}) {
  if (photoUploadRun) {
    photoUploadRerun = true;
    photoUploadRetryRequested ||= retryFailed;
    return photoUploadRun;
  }
  if (canUseSupabase && (!state.remoteReady || !state.session || !state.canEdit || !navigator.onLine)) return Promise.resolve();
  const actorId = photoQueueUserId();
  if (!actorId) return Promise.resolve();
  photoUploadRun = (async () => {
    const items = await photoQueueStore.list({ userId: actorId });
    for (const item of items) {
      if (actorId !== photoQueueUserId()) break;
      if (!item.ready || !item.restaurantId || !(item.file instanceof Blob)) continue;
      if (item.stage === 'failed' && !retryFailed) continue;
      if (activePhotoUploads.has(item.id)) continue;
      const restaurant = restaurantById(item.restaurantId);
      const dish = item.dishId ? restaurant?.dishes?.find((entry) => entry.id === item.dishId) : null;
      if (!restaurant || restaurant.pendingSync || (item.dishId && (!dish || dish.pendingSync))) continue;
      const pending = { ...item, preview: URL.createObjectURL(item.file) };
      try {
        await persistPhotoQueue([pending], restaurant, dish);
        render();
      } catch (error) {
        console.warn('Photo is saved on this device for retry', error.message);
        URL.revokeObjectURL(pending.preview);
      }
    }
    await refreshPhotoRecoveryStatus();
  })().catch((error) => {
    console.warn('Photo queue could not resume', error.message);
  }).finally(() => {
    photoUploadRun = null;
    if (photoUploadRerun) {
      photoUploadRerun = false;
      const shouldRetry = photoUploadRetryRequested;
      photoUploadRetryRequested = false;
      void resumeQueuedPhotoUploads({ retryFailed: shouldRetry });
    }
  });
  return photoUploadRun;
}

const restaurantCaptureInput = document.querySelector('#restaurantCapturePhotos');
const restaurantCameraInput = document.querySelector('#restaurantCameraPhotos');
els.restaurantModal.addEventListener('cancel', event => {
  event.preventDefault();
  if (state.submitting.has('restaurant')) return;
  closeRestaurantModal();
});
async function handleRestaurantCaptureFiles(input) {
  await queuePhotos([...input.files], restaurantPhotoQueue, document.querySelector('#restaurantCapturePreview'), {
    kind: 'restaurant',
    restaurantId: restaurantQueueOwner === 'new' ? '' : restaurantQueueOwner ?? '',
    dishId: '',
    userId: photoQueueUserId()
  });
  input.value = '';
}
restaurantCaptureInput.addEventListener('change', () => handleRestaurantCaptureFiles(restaurantCaptureInput));
restaurantCameraInput?.addEventListener('change', () => handleRestaurantCaptureFiles(restaurantCameraInput));
const contributionDialog = document.querySelector('#photoContributionModal');
let contributionReturnFocus = null;
contributionDialog.addEventListener('close', () => {
  const dishId = contributionDishId;
  const opener = contributionReturnFocus;
  afterDialogFocusRestore(() => {
    if (!contributionDialog.open) liveDishControl(dishId, 'contribute-dish-photos', opener)?.focus({ preventScroll: true });
  });
});
contributionDialog.addEventListener('cancel', event => {
  if (document.querySelector('#savePhotoContribution').disabled) event.preventDefault();
});
document.querySelector('#closePhotoContribution').onclick = () => contributionDialog.close();
document.querySelector('#photoContributionCameraInput').onchange = async event => {
  await queuePhotos([...event.target.files], contributionQueue, document.querySelector('#photoContributionPreview'), {
    kind: 'contribution',
    restaurantId: contributionRestaurantId ?? '',
    dishId: contributionDishId ?? '',
    userId: photoQueueUserId()
  });
  event.target.value = '';
};
document.querySelector('#photoContributionInput').onchange = async event => {
  await queuePhotos([...event.target.files], contributionQueue, document.querySelector('#photoContributionPreview'), {
    kind: 'contribution',
    restaurantId: contributionRestaurantId ?? '',
    dishId: contributionDishId ?? '',
    userId: photoQueueUserId()
  });
  event.target.value = '';
};

function openDishPhotoContribution(dishId, opener = document.activeElement) {
  if (!requireEditor()) return;
  const restaurantId = currentRestaurant()?.id;
  const dish = dishById(dishId, restaurantById(restaurantId));
  if (!dish) return;
  contributionReturnFocus = opener;
  if (contributionDishId !== dishId || contributionRestaurantId !== restaurantId) {
    releasePhotoQueue(contributionQueue);
  }
  contributionDishId = dishId;
  contributionRestaurantId = restaurantId;
  document.querySelector('#photoContributionTitle').textContent = `Photos of ${dish.name}`;
  document.querySelector('#photoContributionIdentity').textContent = `Contributing as ${currentRaterIdentity().name}`;
  document.querySelector('#photoContributionStatus').textContent = '';
  updatePhotoUploadProgress(document.querySelector('#photoContributionUploadProgress'));
  renderQueuedPhotos(contributionQueue, document.querySelector('#photoContributionPreview'));
  contributionDialog.showModal();
  const ownsSelection = () => contributionDishId === dishId && contributionRestaurantId === restaurantId;
  void hydrateQueuedPhotos(
    contributionQueue,
    document.querySelector('#photoContributionPreview'),
    { kind: 'contribution', restaurantId, dishId },
    { ownerMatches: ownsSelection }
  ).then((restored) => {
    if (!restored || !ownsSelection() || !contributionDialog.open) return;
    document.querySelector('#photoContributionStatus').textContent = `${restored} selected photo${restored === 1 ? '' : 's'} restored from this device.`;
  });
}

document.querySelector('#photoContributionForm').onsubmit = async event => {
  event.preventDefault();
  if (!requireEditor()) return;
  const restaurant = restaurantById(contributionRestaurantId);
  const dish = dishById(contributionDishId, restaurant);
  const status = document.querySelector('#photoContributionStatus');
  const button = document.querySelector('#savePhotoContribution');
  if (button.disabled) return;
  if (!dish) { status.textContent = 'This dish is no longer available.'; return; }
  if (!contributionQueue.length) {
    status.textContent = 'Choose at least one photo to add.';
    return;
  }
  const controls = [...event.currentTarget.querySelectorAll('button,input')];
  controls.forEach(control => { control.disabled = true; });
  status.textContent = 'Saving your photo selection…';
  try {
    const queuedPhotos = await queueSavedPhotosInBackground(contributionQueue, restaurant, dish);
    render();
    contributionDialog.close();
    showToast(queuedPhotos ? `Saving ${queuedPhotos} photo${queuedPhotos === 1 ? '' : 's'}…` : 'Photos saved');
  } catch (error) {
    status.textContent = `Could not save your photos. ${error.message} Your photo selection is still here.`;
  } finally {
    controls.forEach(control => { control.disabled = false; });
    renderQueuedPhotos(contributionQueue, document.querySelector('#photoContributionPreview'));
  }
};

async function removeDishPhoto(restaurantId, dishId, photo) {
  if (!dishById(dishId, restaurantById(restaurantId))) throw new Error('This dish is no longer available.');
  if (!canManageRecord(photo)) throw new Error('You can only remove your own photos.');
  const photoPath = photo.photoPath || photo.photo;
  if (state.remoteReady) {
    const { error } = await client.from('dish_photo_removals').insert({dish_id:dishId, photo_path:photoPath});
    if (error) {
      // A repeated request after a lost response is successful only if its marker exists.
      const {data, error:lookupError} = await client.from('dish_photo_removals').select('photo_path').eq('dish_id',dishId).eq('photo_path',photoPath).maybeSingle();
      if (lookupError || !data) throw error;
    }
  } else if (canUseSupabase) throw new Error('Reconnect to Cloud and try again.');
  const restaurant = restaurantById(restaurantId);
  const dish = dishById(dishId, restaurant);
  if (!dish) return;
  dish.photoRemovals ??= [];
  if (!dish.photoRemovals.some(entry => entry.photoPath === photoPath)) {
    dish.photoRemovals.push({photoPath, userId:photo.userId, deletedAt:new Date().toISOString(), deletedBy:editorEmail()});
  }
  restaurant.updatedAt = Date.now();
  saveLocalData(); render();
  showToast('Photo moved to Trash. You can restore it in Settings.');
}

function dishGalleryContext(dish, focusTarget) {
  if (!dish || !dishRatings(dish).length) return null;
  const restaurant = currentRestaurant();
  const myEmail = currentRaterIdentity().email.toLowerCase();
  const canReview = state.canEdit || !canUseSupabase;
  const hasOwnReview = Boolean(myDishReviewEntry(dish));
  return {
    name: dish.name,
    restaurantName: restaurant?.name ?? "",
    verdict: dish.verdict || "",
    average: formatRating(averageDishRating(dish)),
    hasOwnReview,
    onEditReview: canReview ? () => openDishReviewModal(dish.id, focusTarget) : null,
    reviews: orderReviewsForViewer(dishRatings(dish), myEmail).map(entry => ({
      name: ratingLabelFor(entry),
      score: formatRating(entry.rating),
      rating: Number(entry.rating) || 0,
      notes: String(entry.notes ?? '').trim(),
      isYou: Boolean(myEmail && String(entry.email ?? '').toLowerCase() === myEmail),
      dateLabel: formatReviewDate(entry.updatedAt)
    }))
  };
}

function openDishGallery(dishId, photoId, focusReturner) {
  const restaurantId = currentRestaurant()?.id;
  const dish = dishById(dishId, restaurantById(restaurantId));
  if (!dish) return;
  const dialog = document.querySelector("#sharedGallery");
  const focusTarget = focusReturner ?? (() => {
    const card = els.detailPanel.querySelector(`.dish-card[data-dish-id="${CSS.escape(dish.id)}"]`);
    return card?.querySelector(`[data-photo-id="${CSS.escape(photoId ?? "")}"]`) ?? card?.querySelector(".dish-review-summary");
  });
  mountGallery({
    dialog,
    photos: galleryPhotos(dish),
    title: dish.name,
    startId: photoId,
    coverId: dish.coverPhotoId,
    getContext: () => dishGalleryContext(dishById(dish.id), focusTarget),
    onClose: ({ handedOff } = {}) => {
      if (handedOff) return;
      requestAnimationFrame(() => { if (!dialog.open) focusTarget()?.focus({ preventScroll: true }); });
    },
    canRemove: (photo) => canManageRecord(photo),
    onRemove: (photo) => removeDishPhoto(restaurantId, dishId, photo),
    onCover: canManageDish(dish)
      ? async (photo) => {
          const coverId = photo.id === "legacy" ? null : photo.id;
          if (state.remoteReady) {
            const { error } = await client.from("dishes").update({ cover_photo_id: coverId }).eq("id", dish.id).select("id").single();
            if (error) throw error;
          } else if (canUseSupabase) throw new Error("Reconnect to Cloud and try again.");
          const updatedDish = dishById(dishId, restaurantById(restaurantId));
          if (!updatedDish) return;
          updatedDish.coverPhotoId = coverId;
          dishPhotoPositions.set(dish.id, 0);
          if (els.dishReviewsSheet?.open && dishReviewsDishId === dishId && currentRestaurant()?.id === restaurantId) {
            els.dishReviewsSheet.querySelector(".dish-photo-track")?.scrollTo({ left: 0, behavior: "instant" });
          }
          saveLocalData();
          render();
        }
      : null
  });
  syncThemeColor();
}

document.querySelector('#closeSharedGallery').onclick = () => document.querySelector('#sharedGallery').close();
els.detailPanel.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  if (button.dataset.action === 'contribute-dish-photos') openDishPhotoContribution(button.dataset.dishId);
  if (button.dataset.action === 'dish-gallery') {
    openDishGallery(button.dataset.dishId, button.dataset.photoId);
  }
  if (button.dataset.action === 'library-photo') {
    const restaurant = currentRestaurant();
    if (!restaurant) return;
    const key = button.dataset.libraryKey;
    openLibraryViewer(restaurant, restaurantPhotoLibrary(restaurant), key, () =>
      els.detailPanel.querySelector(`[data-action="library-photo"][data-library-key="${CSS.escape(key)}"]`)
        ?? els.detailPanel.querySelector('.detail-photos-heading h3'));
  }
  if (button.dataset.action === 'open-photo-library') openPhotoLibrary(button, 'all', event.detail !== 0);
});

function openLibraryViewer(restaurant, entries, startKey, focusTarget) {
  if (!entries.length) return;
  const dialog = document.querySelector('#sharedGallery');
  const photos = entries.map((entry) => ({ ...entry.photo, id: entry.key, galleryLabel: entry.kind === 'dish' ? entry.dishName : 'Place photo', entry }));
  mountGallery({
    dialog,
    photos,
    title: restaurant.name,
    startId: startKey,
    coverId: entries.find((entry) => entry.isMain)?.key,
    canCover: (photo) => photo.entry.kind === 'place',
    onCover: canManageRestaurant(restaurant) ? (photo) => setRestaurantCoverPhoto(photo.entry.photo.id, { restaurantId: restaurant.id, rethrow: true }) : null,
    canRemove: (photo) => canManageRecord(photo.entry.photo),
    onRemove: (photo) => photo.entry.kind === 'place'
      ? deleteRestaurantPhoto(photo.entry.photo.id, { confirmed: true, rethrow: true, restaurantId: restaurant.id })
      : removeDishPhoto(restaurant.id, photo.entry.dishId, photo.entry.photo),
    extraAction: (photo) => libraryHandoff(restaurant, photo.entry),
    getContext: (photo) => photo.entry.kind === 'dish' ? dishGalleryContext(dishById(photo.entry.dishId), focusTarget) : null,
    onClose: ({ handedOff } = {}) => {
      if (handedOff) return;
      requestAnimationFrame(() => { if (!dialog.open) focusTarget()?.focus({ preventScroll: true }); });
    }
  });
  syncThemeColor();
}

function canMakeDishFromPhoto(photo) {
  if (!canUseSupabase) return true;
  return Boolean(state.canEdit && photo.userId && photo.userId === state.session?.user?.id);
}

function libraryHandoff(restaurant, entry) {
  if (entry.kind === 'dish') return { label: 'View dish', kind: 'navigation', icon: 'M7 17 17 7M9 7h8v8', run: () => showDishFromLibrary(entry.dishId) };
  if (canMakeDishFromPhoto(entry.photo)) return { label: 'Make it a dish', icon: 'M3 17h18M5 17a7 7 0 0 1 14 0M12 8V6M10 6h4', run: () => void makeDishFromPhoto(restaurant.id, entry.photo) };
  return null;
}

function closePhotoLibrary({ restoreFocus = true } = {}) {
  selectDetailSection('dishes');
}

function showDishFromLibrary(dishId) {
  selectDetailSection('dishes');
  requestAnimationFrame(() => {
    const card = els.detailPanel.querySelector(`.dish-card[data-dish-id="${CSS.escape(dishId)}"]`);
    if (!card) return;
    card.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    (card.querySelector('.dish-review-summary') ?? card.querySelector('button'))?.focus({ preventScroll: true });
  });
}

function openPhotoLibrary(opener = null, filter = 'all', animate = true) {
  const view = detailSectionState(); if (!view) return;
  view.filter = filter;
  photoLibrary.opener = opener;
  selectDetailSection('photos',{opener,animate});
}

function renderPhotoLibrary({ immediatePill = false } = {}) {
  const restaurant = restaurantById(photoLibrary.restaurantId);
  if (!restaurant || restaurant.deletedAt) {
    closePhotoLibrary({ restoreFocus: false });
    return;
  }
  const entries = restaurantPhotoLibrary(restaurant);
  const counts = photoLibraryCounts(entries);
  const filter = photoLibrary.filter;
  const placeLabel = document.querySelector('#photoLibraryPlace');
  if (placeLabel.textContent !== restaurant.name) placeLabel.textContent = restaurant.name;
  for (const button of photoLibrary.dialog.querySelectorAll('[data-library-filter]')) {
    const pressed = String(button.dataset.libraryFilter === filter);
    if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
    const badge = button.querySelector('[data-library-count]');
    const count = String(counts[button.dataset.libraryFilter]);
    if (badge.textContent !== count) badge.textContent = count;
  }
  syncSegmentedPills(["photoLibrary"], { immediate: immediatePill });
  const visible = filterPhotoLibrary(entries, filter);
  let markup;
  if (!visible.length) {
    const canContribute = state.canEdit || !canUseSupabase;
    const empty = {
      all: ['No photos yet', 'Start with a photo of the menu, the dining room or the entrance.'],
      place: ['No place photos yet', 'Photos of the room, menu or outside belong here.'],
      dish: ['No dish photos yet', 'Add photos from a dish, or open a place photo and choose Make it a dish.']
    }[filter];
    markup = `<div class="photo-library-empty detail-empty-card">
      <div class="detail-empty-icon" aria-hidden="true">${cameraFallbackIcon}</div>
      <h3>${empty[0]}</h3>
      <p>${canContribute ? empty[1] : "Photos shared by editors will appear here."}</p>
    </div>`;
  } else if (filter === 'dish') {
    markup = groupLibraryByDish(visible).map((group) => `<section class="photo-library-group" data-library-group="${escapeHtml(group.dishId)}" aria-label="${escapeHtml(group.dishName)}">
      <h3>${escapeHtml(group.dishName)} <span>${group.entries.length}</span></h3>
      <div class="photo-library-grid">${group.entries.map((entry) => renderLibraryTile(entry, { showDish: false })).join('')}</div>
    </section>`).join('');
  } else {
    markup = `<div class="photo-library-grid">${visible.map((entry) => renderLibraryTile(entry, { showDish: filter === 'all' })).join('')}</div>`;
  }
  if (markup === photoLibrary.markup) return;
  const active = document.activeElement;
  const focusedKey = photoLibrary.body.contains(active) ? active.dataset.libraryKey : null;
  photoLibrary.markup = markup;
  reconcileDetailMarkup(photoLibrary.body, markup);
  if (focusedKey && !active.isConnected) {
    const replacement = photoLibrary.body.querySelector(`[data-library-key="${CSS.escape(focusedKey)}"]`)
      ?? photoLibrary.dialog.querySelector(`[data-library-filter="${filter}"]`);
    replacement?.focus({ preventScroll: true });
  }
}

function selectPhotoLibraryFilter(filter, { swipeDirection = 0, velocity = 0, animate = true } = {}) {
  if (!PHOTO_LIBRARY_FILTERS.includes(filter) || photoLibrary.filter === filter) return;
  const prevFilter = photoLibrary.filter;
  const restoreFilterFocus = photoLibrary.dialog.contains(document.activeElement) && document.activeElement.matches('[data-library-filter]');
  photoLibrary.filter = filter;
  const view = detailSectionState();
  if (view) view.filter = filter;
  updateDetailResults(() => renderPhotoLibrary({ immediatePill: !animate }));
  if (restoreFilterFocus) {
    photoLibrary.dialog.querySelector(`[data-library-filter="${filter}"]`)?.focus({ preventScroll: true });
  }
  const dir = swipeDirection || Math.sign(PHOTO_LIBRARY_FILTERS.indexOf(filter) - PHOTO_LIBRARY_FILTERS.indexOf(prevFilter));
  if (animate && dir && photoLibrary.body?.isConnected) {
    const travel = swipeDirection ? 44 : 24;
    const duration = swipeDirection ? Math.round(Math.max(165, Math.min(225, 225 - velocity * 45))) : 200;
    animateDetailSection(photoLibrary.body, `translate3d(${dir * travel}px, 0, 0)`, 0.58, { duration });
  }
}

photoLibrary.dialog.addEventListener('click', (event) => {

  const filterButton = event.target.closest('[data-library-filter]');
  if (filterButton) {
    event.stopPropagation();
    selectPhotoLibraryFilter(filterButton.dataset.libraryFilter, { animate: event.detail !== 0 });
    return;
  }
  const tile = event.target.closest('[data-action="library-photo"]');
  if (!tile) return;
  event.stopPropagation();
  const restaurant = restaurantById(photoLibrary.restaurantId);
  if (!restaurant) return;
  const key = tile.dataset.libraryKey;
  openLibraryViewer(restaurant, filterPhotoLibrary(restaurantPhotoLibrary(restaurant), photoLibrary.filter), key, () =>
    photoLibrary.body.querySelector(`[data-library-key="${CSS.escape(key)}"]`) ?? photoLibrary.dialog.querySelector('[aria-pressed="true"]'));
});
document.querySelector('#photoLibraryInput').addEventListener('change', (event) => {
  const files = Array.from(event.target.files ?? []);
  event.target.value = '';
  if (!files.length) return;
  openPlacePhotoConfirm(files, { restaurantId: currentRestaurant()?.id ?? null, fromLibrary: true });
});

async function storedPhotoFile(photo) {
  let blob;
  if (photo.photoPath && client && state.remoteReady) {
    const { data, error } = await client.storage.from(PHOTO_BUCKET).download(photo.photoPath);
    if (error) throw error;
    blob = data;
  } else {
    const response = await fetch(photo.photo);
    if (!response.ok) throw new Error('The photo could not be downloaded.');
    blob = await response.blob();
  }
  const type = blob.type?.startsWith('image/') ? blob.type : 'image/jpeg';
  return new File([blob], 'dish-photo.jpg', { type });
}

// The place photo moves only after its dish copy is stored; until then both exist.
async function makeDishFromPhoto(restaurantId, photo) {
  if (currentRestaurant()?.id !== restaurantId) return;
  closePhotoLibrary({ restoreFocus: false });
  openDishModal(null, { fresh: true, restaurantId });
  const editor = state.dishEditorContext;
  if (!editor || !els.dishModal.open || state.editingDishId) return;
  editor.loadingSourcePhoto = true;
  const keepsMain = Boolean(activeRecords(restaurantById(restaurantId)?.photos ?? []).find((item) => item.id === photo.id)?.isCover);
  showDraftStatus(els.dishDraftStatus, 'Adding the photo…', 'Name the dish while it loads.');
  try {
    const file = await storedPhotoFile(photo);
    if (state.dishEditorContext !== editor) return;
    await handleDishPhotoFiles([file], { sourcePhotoId: keepsMain ? '' : photo.id });
    if (state.dishEditorContext !== editor) return;
    showDraftStatus(els.dishDraftStatus, 'Photo added', keepsMain
      ? 'It also stays the main photo of the place.'
      : 'When the dish saves, the photo moves here from the place photos.');
  } catch (error) {
    if (state.dishEditorContext === editor) showDraftStatus(els.dishDraftStatus, 'The photo could not be added', `${error.message || 'Please try again.'} You can still choose it with Add photos.`);
  } finally {
    editor.loadingSourcePhoto = false;
  }
}

async function retireSourcePlacePhoto(restaurantId, photoId) {
  const photo = activeRecords(restaurantById(restaurantId)?.photos ?? []).find((item) => item.id === photoId);
  if (!photo || photo.isCover || !canManageRestaurantPhoto(photo)) return;
  try {
    await deleteRestaurantPhoto(photoId, { confirmed: true, rethrow: true, restaurantId, quiet: true });
    showToast('Photo moved to the dish');
  } catch (error) {
    console.warn('The place photo stays because it could not move to Trash', error?.message || error);
  }
}

// Restaurant capture keeps the essentials together; optional controls retain their handlers.
const rq = selector => els.restaurantForm.querySelector(selector);
const dq = selector => els.dishForm.querySelector(selector);
function createCaptureDisclosure(id, title, subtitle, nodes) {
  const section = document.createElement('section');
  section.id = id;
  section.className = 'capture-disclosure t-acc';
  section.dataset.open = 'false';
  section.innerHTML = `<button type="button" class="capture-disclosure-summary t-acc-head" aria-expanded="false" aria-controls="${id}Panel"><span><strong>${title}</strong>${subtitle ? `<small>${subtitle}</small>` : ''}</span></button><div id="${id}Panel" class="t-acc-panel" inert><div class="capture-disclosure-body t-acc-panel-inner"></div></div>`;
  section.querySelector('button').append(rq('#restaurantDangerDetails .disclosure-icon').cloneNode(true));
  section.querySelector('.t-acc-panel-inner').append(...nodes);
  return section;
}

function revealCaptureField(node, body) {
  for (let parent = node.parentElement; parent && parent !== body; parent = parent.parentElement) {
    if (parent.matches('.capture-disclosure')) setAccordionOpen(parent, true);
  }
}

function createRestaurantCapture() {
  const body = els.restaurantEditorBody;
  const nameClear = document.createElement('button');
  nameClear.type = 'button';
  nameClear.className = 'lookup-clear name-clear';
  nameClear.setAttribute('aria-label', 'Clear restaurant name');
  nameClear.append(rq('#closeRestaurantModal svg').cloneNode(true));
  els.nameInput.after(nameClear);
  nameClear.addEventListener('pointerdown', event => event.preventDefault());
  nameClear.addEventListener('click', () => {
    els.nameInput.value = '';
    els.nameInput.focus({preventScroll:true});
    els.nameInput.dispatchEvent(new Event('input', {bubbles:true}));
  });
  const extras = createCaptureDisclosure('restaurantMoreDetails', 'More details', 'Price, playlists, and description', [...rq('#planDetails').children]);
  rq('#planDetails').remove();
  rq('#restaurantHeldReview').after(extras);
  return {
    reset() {
      setAccordionOpen(extras, false);
      body.scrollTop = 0;
      for (const input of [els.locationSelect, els.cuisineSelect]) closeLookupOptions(lookupComboboxes.get(input), { immediate: true });
    },
    showField(node) { revealCaptureField(node, body); },
  };
}
const restaurantGuide = createRestaurantCapture();
function createDishCapture() {
  const body = dq('.capture-scroll');
  const details = createCaptureDisclosure('dishMoreDetails', 'More details', 'Rating, review, and photos', []);
  body.append(details);
  details.querySelector('.t-acc-panel-inner').append(dq('.rating-field'), dq('#dishNotesInput').closest('label'), dq('.photo-capture-field'), dq('#photoPreview'), dq('#dishUploadProgress'), dq('#dishDangerDetails'));
  return {
    reset() { setAccordionOpen(details, false); body.scrollTop = 0; },
    showField(node) { revealCaptureField(node, body); },
    go(index) { if (index) setAccordionOpen(details, true); else { body.scrollTop = 0; } },
  };
}
const dishGuide = createDishCapture();
initCaptureDisclosures();
for (const [form, guide] of [[els.restaurantForm,restaurantGuide],[els.dishForm,dishGuide]]) {
  form.addEventListener('submit',()=>{
    const invalid = form.querySelector(':invalid');
    if (invalid) guide.showField(invalid);
  },true);
}

document.querySelector("#settingsLayoutSwitch")?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-mobile-layout]");
  if (!button) return;
  setMobileLayout(button.dataset.mobileLayout, { animate: event.detail !== 0, event });
});

els.hapticsToggle?.addEventListener("change", (event) => {
  const enabled = setHapticsEnabled(els.hapticsToggle.checked);
  if (enabled) triggerHaptic("success", { event });
});

syncMobileLayoutUI();
syncHapticsToggleUI();
configureRestaurantPriceBands();
initSyncPanel();
boot();

// Restaurant opinions are an independent reader, not part of the dish/photo scroll.
els.restaurantReviewsSheet.addEventListener('click', event => {
  event.stopPropagation();
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;
  if (action === 'write-restaurant-rating' || action === 'edit-my-restaurant-review') {
    openRestaurantRatingModal(restaurantReviewsId ?? currentRestaurant()?.id);
  }
  if (action === 'review-actions') openOwnReviewActions(target);
  if (action === 'remove-rating') removeRating(target.dataset.email);
  if (action === 'set-review-filter') {
    changeReviewFilter(target, els.restaurantReviewsSheet, () => updateDetailResults(renderRestaurantReviewsSheet));
  }
  if (action === 'toggle-review-expand') {
    const key = target.dataset.reviewKey;
    if (key) {
      if (expandedReviewKeys.has(key)) expandedReviewKeys.delete(key);
      else expandedReviewKeys.add(key);
      renderRestaurantReviewsSheet();
    }
  }
});
els.restaurantReviewsBody.tabIndex = -1;
document.querySelector('#restaurantReviewsWriteButton').onclick = () => openRestaurantRatingModal(restaurantReviewsId);
