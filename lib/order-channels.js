export const JOURNAL_SECTIONS = Object.freeze(["dine_in", "order_in"]);

export function normalizeJournalSection(value) {
  const raw = String(value ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (raw === "order_in" || raw === "orderin" || raw === "online" || raw === "delivery") {
    return "order_in";
  }
  return "dine_in";
}

export function journalSectionUrlParam(section) {
  return normalizeJournalSection(section) === "order_in" ? "order-in" : "";
}

export function journalSectionLabel(section) {
  return normalizeJournalSection(section) === "order_in" ? "Order in" : "Dine in";
}

export const ORDER_CHANNEL_KINDS = Object.freeze([
  Object.freeze({ kind: "talabat", defaultLabel: "Talabat", verbPrefix: "Order on" }),
  Object.freeze({ kind: "elmenus", defaultLabel: "Elmenus", verbPrefix: "Order on" }),
  Object.freeze({ kind: "breadfast", defaultLabel: "Breadfast", verbPrefix: "Order on" }),
  Object.freeze({ kind: "instashop", defaultLabel: "InstaShop", verbPrefix: "Order on" }),
  Object.freeze({ kind: "website", defaultLabel: "Website", verbPrefix: "Order on" }),
  Object.freeze({ kind: "whatsapp", defaultLabel: "WhatsApp", verbPrefix: "Message on" }),
  Object.freeze({ kind: "instagram", defaultLabel: "Instagram", verbPrefix: "Open" }),
  Object.freeze({ kind: "phone", defaultLabel: "Hotline", verbPrefix: "Call" }),
  Object.freeze({ kind: "other", defaultLabel: "Order link", verbPrefix: "Order via" })
]);

const ORDER_CHANNEL_KIND_MAP = new Map(ORDER_CHANNEL_KINDS.map((entry) => [entry.kind, entry]));
const PHONE_PATTERN = /^\+?[0-9][0-9\s().-]{2,23}$/;
const INSTAGRAM_HANDLE_PATTERN = /^@?([a-z0-9._]{1,30})$/i;

export function normalizeOrderChannelKind(value) {
  const raw = String(value ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  return ORDER_CHANNEL_KIND_MAP.has(raw) ? raw : "other";
}

export function detectOrderChannelKind(rawValue) {
  const raw = String(rawValue ?? "").trim();
  if (!raw) return "website";
  if (raw.startsWith("tel:")) return "phone";
  if (raw.startsWith("@") && INSTAGRAM_HANDLE_PATTERN.test(raw)) return "instagram";
  if (PHONE_PATTERN.test(raw) && !raw.includes(".")) return "phone";

  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(candidate);
    const host = url.hostname.toLowerCase();
    if (host.includes("talabat.")) return "talabat";
    if (host.includes("elmenus.")) return "elmenus";
    if (host.includes("breadfast.")) return "breadfast";
    if (host.includes("instashop.")) return "instashop";
    if (host === "wa.me" || host.endsWith(".wa.me") || host.includes("whatsapp.com")) return "whatsapp";
    if (host.includes("instagram.com") || host === "instagr.am") return "instagram";
    if (host.includes(".")) return "website";
  } catch {
    // Fall through to phone/other checks.
  }
  return "other";
}

function safeHttpsOrHttpUrl(raw) {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed || trimmed.length > 2048) return "";
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    if (!url.hostname || !url.hostname.includes(".")) return "";
    return url.toString();
  } catch {
    return "";
  }
}

export function normalizePhoneValue(raw) {
  const trimmed = String(raw ?? "").trim().replace(/^tel:/i, "").trim();
  if (!trimmed || trimmed.length > 28) return "";
  if (!PHONE_PATTERN.test(trimmed)) return "";
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 3 || digits.length > 18) return "";
  return trimmed.replace(/\s+/g, " ");
}

export function phoneHref(value) {
  const cleaned = normalizePhoneValue(value);
  if (!cleaned) return "";
  const dial = cleaned.startsWith("+")
    ? `+${cleaned.slice(1).replace(/\D/g, "")}`
    : cleaned.replace(/\D/g, "");
  return dial ? `tel:${dial}` : "";
}

export function normalizeOrderChannelValue(kind, rawValue) {
  const normalizedKind = normalizeOrderChannelKind(kind);
  const trimmed = String(rawValue ?? "").trim();
  if (!trimmed) return "";

  if (normalizedKind === "phone") {
    return normalizePhoneValue(trimmed);
  }
  if (normalizedKind === "whatsapp") {
    const url = safeHttpsOrHttpUrl(trimmed);
    if (url) return url;
    const phone = normalizePhoneValue(trimmed);
    if (phone) {
      const digits = phone.replace(/\D/g, "");
      return digits ? `https://wa.me/${digits}` : "";
    }
    return "";
  }
  if (normalizedKind === "instagram") {
    const url = safeHttpsOrHttpUrl(trimmed);
    if (url) return url;
    const handleMatch = trimmed.match(INSTAGRAM_HANDLE_PATTERN);
    if (handleMatch) return `https://instagram.com/${handleMatch[1]}`;
    return "";
  }
  return safeHttpsOrHttpUrl(trimmed);
}

export function validateOrderChannelInput({ kind = "auto", label = "", value = "" } = {}) {
  const rawValue = String(value ?? "").trim();
  const rawLabel = String(label ?? "").trim().slice(0, 60);
  if (!rawValue) {
    return { empty: true, valid: true, channel: null, error: "" };
  }
  const resolvedKind = !kind || kind === "auto"
    ? detectOrderChannelKind(rawValue)
    : normalizeOrderChannelKind(kind);
  const normalizedValue = normalizeOrderChannelValue(resolvedKind, rawValue);
  if (!normalizedValue) {
    const message = resolvedKind === "phone"
      ? "Enter a valid phone number or short hotline (for example 19991)."
      : resolvedKind === "instagram"
        ? "Enter an Instagram link or @handle."
        : resolvedKind === "whatsapp"
          ? "Enter a WhatsApp link or phone number."
          : "Enter a valid link starting with https:// (or a phone number).";
    return { empty: false, valid: false, channel: null, error: message };
  }
  const meta = ORDER_CHANNEL_KIND_MAP.get(resolvedKind) ?? ORDER_CHANNEL_KIND_MAP.get("other");
  return {
    empty: false,
    valid: true,
    error: "",
    channel: {
      kind: resolvedKind,
      label: rawLabel || meta.defaultLabel,
      value: normalizedValue
    }
  };
}

export function normalizeOrderChannel(entry) {
  if (!entry || typeof entry !== "object") return null;
  const rawValue = typeof entry.value === "string" ? entry.value.trim() : "";
  if (!rawValue) return null;
  const kind = entry.kind ? normalizeOrderChannelKind(entry.kind) : detectOrderChannelKind(rawValue);
  const normalizedValue = normalizeOrderChannelValue(kind, rawValue);
  if (!normalizedValue) return null;
  const meta = ORDER_CHANNEL_KIND_MAP.get(kind) ?? ORDER_CHANNEL_KIND_MAP.get("other");
  const label = typeof entry.label === "string" && entry.label.trim()
    ? entry.label.trim().slice(0, 60)
    : meta.defaultLabel;
  return { kind, label, value: normalizedValue };
}

export function normalizeOrderChannels(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const channels = [];
  for (const entry of value) {
    const normalized = normalizeOrderChannel(entry);
    if (!normalized) continue;
    const dedupeKey = `${normalized.kind}::${normalized.value.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    channels.push(normalized);
    if (channels.length >= 10) break;
  }
  return channels;
}

export function orderChannelHref(channel) {
  const normalized = normalizeOrderChannel(channel);
  if (!normalized) return "";
  if (normalized.kind === "phone") return phoneHref(normalized.value);
  return normalized.value;
}

export function orderChannelDisplayName(channel) {
  const normalized = normalizeOrderChannel(channel);
  if (!normalized) return "";
  if (normalized.kind === "phone") {
    const label = normalized.label;
    return label && label.toLowerCase() !== normalized.value.toLowerCase()
      ? `${label} · ${normalized.value}`
      : normalized.value;
  }
  return normalized.label;
}

export function orderChannelShortLabel(channel) {
  const normalized = normalizeOrderChannel(channel);
  if (!normalized) return "";
  if (normalized.kind === "phone") return normalized.label || "Hotline";
  return normalized.label;
}

export function orderChannelActionLabel(channel) {
  const normalized = normalizeOrderChannel(channel);
  if (!normalized) return "Order now";
  const label = normalized.label;
  switch (normalized.kind) {
    case "phone":
      return `Call ${normalized.value}`;
    case "whatsapp":
      return label && label !== "WhatsApp" ? `WhatsApp · ${label}` : "Message on WhatsApp";
    case "instagram":
      return label && label !== "Instagram" ? `Instagram · ${label}` : "Open Instagram";
    case "website":
      return label && label !== "Website" ? `Order on ${label}` : "Order on website";
    case "talabat":
    case "elmenus":
    case "breadfast":
    case "instashop":
      return `Order on ${label}`;
    default:
      return label && label !== "Order link" ? `Order on ${label}` : "Order now";
  }
}

function isRecordActive(record) {
  return !record?.deletedAt && !record?.deleted_at;
}

function isMustOrderVerdict(value) {
  const raw = String(value ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  return raw === "must_order" || raw === "mustorder";
}

function dishAverageScore(dish) {
  const ratings = (Array.isArray(dish?.ratings) ? dish.ratings : [])
    .filter(isRecordActive)
    .map((entry) => Number(entry?.rating))
    .filter((value) => Number.isFinite(value) && value >= 0.5 && value <= 5);
  if (!ratings.length) return { avg: -1, count: 0 };
  const sum = ratings.reduce((total, value) => total + value, 0);
  return { avg: sum / ratings.length, count: ratings.length };
}

function dishTotalLikes(dish) {
  const accountLikes = Array.isArray(dish?.likes) ? dish.likes.length : 0;
  const legacyLikes = Array.isArray(dish?.likedBy) ? dish.likedBy.filter(Boolean).length : 0;
  return accountLikes + legacyLikes;
}

export function highlightedOrderDish(restaurant) {
  const dishes = (Array.isArray(restaurant?.dishes) ? restaurant.dishes : []).filter(
    (dish) => isRecordActive(dish) && isMustOrderVerdict(dish?.verdict) && String(dish?.name ?? "").trim()
  );
  if (!dishes.length) return null;
  const ranked = dishes
    .map((dish) => {
      const { avg, count } = dishAverageScore(dish);
      return {
        dish,
        avg,
        count,
        likes: dishTotalLikes(dish),
        name: String(dish.name).trim()
      };
    })
    .sort((first, second) => {
      if (Math.abs(second.avg - first.avg) > 0.001) return second.avg - first.avg;
      if (second.count !== first.count) return second.count - first.count;
      if (second.likes !== first.likes) return second.likes - first.likes;
      return first.name.localeCompare(second.name) || String(first.dish.id ?? "").localeCompare(String(second.dish.id ?? ""));
    });
  const top = ranked[0];
  return {
    id: top.dish.id ?? "",
    name: top.name,
    verdict: "must_order"
  };
}
