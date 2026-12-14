// Native Google Identity Services (gsi/client) helper for Supabase signInWithIdToken.
// Keeps Google sign-in on FoodLog's own domain (no *.supabase.co redirect prompt)
// while degrading cleanly to Supabase OAuth when unavailable or blocked.

export const GOOGLE_GSI_SRC = "https://accounts.google.com/gsi/client";
const GSI_LOAD_TIMEOUT_MS = 6000;

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function generateGoogleNonce(cryptoImpl = globalThis.crypto) {
  if (!cryptoImpl?.getRandomValues || !cryptoImpl?.subtle?.digest) {
    throw new Error("Web Crypto is unavailable for Google sign-in.");
  }
  const bytes = new Uint8Array(24);
  cryptoImpl.getRandomValues(bytes);
  const rawNonce = bytesToHex(bytes);
  const encoded = new TextEncoder().encode(rawNonce);
  const digest = await cryptoImpl.subtle.digest("SHA-256", encoded);
  const hashedNonce = bytesToHex(new Uint8Array(digest));
  return { rawNonce, hashedNonce };
}

let gsiScriptPromise = null;

export function loadGoogleIdentityScript(doc = document, view = window) {
  if (view?.google?.accounts?.id) return Promise.resolve(view.google.accounts.id);
  if (gsiScriptPromise) return gsiScriptPromise;

  gsiScriptPromise = new Promise((resolve, reject) => {
    const existing = doc.querySelector(`script[src="${GOOGLE_GSI_SRC}"]`);
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      view.clearTimeout?.(timer);
      fn(value);
    };
    const timer = view.setTimeout?.(() => {
      gsiScriptPromise = null;
      finish(reject, new Error("Google sign-in script timed out."));
    }, GSI_LOAD_TIMEOUT_MS);

    const onReady = () => {
      if (view?.google?.accounts?.id) finish(resolve, view.google.accounts.id);
      else {
        gsiScriptPromise = null;
        finish(reject, new Error("Google Identity Services did not initialize."));
      }
    };
    const onFail = () => {
      gsiScriptPromise = null;
      finish(reject, new Error("Could not load Google sign-in script."));
    };

    if (existing) {
      existing.addEventListener("load", onReady, { once: true });
      existing.addEventListener("error", onFail, { once: true });
      return;
    }

    const script = doc.createElement("script");
    script.src = GOOGLE_GSI_SRC;
    script.async = true;
    script.defer = true;
    script.onload = onReady;
    script.onerror = onFail;
    (doc.head ?? doc.documentElement).appendChild(script);
  });

  return gsiScriptPromise;
}

export function resetGoogleScriptLoaderForTest() {
  gsiScriptPromise = null;
}

export function createGoogleSignInController({
  clientId,
  onCredential,
  getTheme = () => "light",
  loadScript = () => loadGoogleIdentityScript(),
  createNonce = () => generateGoogleNonce()
} = {}) {
  const cleanClientId = String(clientId ?? "").trim();
  const mountedSlots = new Map();
  let currentRawNonce = "";
  let initialized = false;
  let initPromise = null;
  let gsiApi = null;
  let busy = false;
  let pendingPromptResolve = null;

  function isEnabled() {
    return Boolean(cleanClientId);
  }

  async function ensureInitialized({ forceNewNonce = false } = {}) {
    if (!cleanClientId) return null;
    if (initialized && !forceNewNonce && gsiApi) return gsiApi;
    if (initPromise && !forceNewNonce) return initPromise;

    initPromise = (async () => {
      const [api, { rawNonce, hashedNonce }] = await Promise.all([
        loadScript(),
        createNonce()
      ]);
      if (!api?.initialize) throw new Error("Google Identity Services is unavailable.");
      gsiApi = api;
      currentRawNonce = rawNonce;
      api.initialize({
        client_id: cleanClientId,
        nonce: hashedNonce,
        use_fedcm_for_prompt: true,
        itp_support: true,
        auto_select: false,
        cancel_on_tap_outside: true,
        callback: async (response) => {
          const token = String(response?.credential ?? "").trim();
          const nonce = currentRawNonce;
          if (pendingPromptResolve) {
            const resolve = pendingPromptResolve;
            pendingPromptResolve = null;
            resolve({ handled: Boolean(token), reason: token ? "credential" : "empty" });
          }
          if (!token || busy) return;
          busy = true;
          try {
            await onCredential?.({ token, nonce });
          } finally {
            busy = false;
            // Rotate the nonce after every token exchange so a later retry never reuses one.
            initialized = false;
            currentRawNonce = "";
          }
        }
      });
      initialized = true;
      return api;
    })();

    try {
      return await initPromise;
    } catch (error) {
      initialized = false;
      currentRawNonce = "";
      throw error;
    } finally {
      initPromise = null;
    }
  }

  function measureButtonWidth(slot, fallbackBtn) {
    const isGuestBanner = slot.id === "guestGoogleSignInSlot";
    const viewportWidth = slot.ownerDocument?.defaultView?.innerWidth || 1024;
    if (isGuestBanner) {
      if (viewportWidth > 680) return 260;
      const containerWidth = Math.round(
        slot.clientWidth || slot.parentElement?.clientWidth || (viewportWidth - 56)
      );
      return Math.max(220, Math.min(340, containerWidth));
    }
    const measuredWidth = Math.round(
      slot.clientWidth || slot.parentElement?.clientWidth || fallbackBtn?.offsetWidth || 320
    );
    return Math.max(220, Math.min(400, measuredWidth));
  }

  function renderSlot(slot, fallbackBtn, api) {
    if (!slot?.isConnected || !api?.renderButton) return false;
    const isDark = getTheme() === "dark";
    const width = measureButtonWidth(slot, fallbackBtn);
    slot.replaceChildren();
    api.renderButton(slot, {
      type: "standard",
      theme: isDark ? "filled_black" : "outline",
      size: "large",
      shape: "pill",
      text: "continue_with",
      logo_alignment: "left",
      locale: "en",
      width
    });
    slot.hidden = false;
    if (fallbackBtn) fallbackBtn.hidden = true;
    return true;
  }

  async function mountButton(slot, fallbackBtn) {
    if (!cleanClientId || !slot) return false;
    mountedSlots.set(slot, fallbackBtn);
    try {
      const api = await ensureInitialized();
      if (!api) return false;
      return renderSlot(slot, fallbackBtn, api);
    } catch {
      slot.hidden = true;
      if (fallbackBtn) fallbackBtn.hidden = false;
      return false;
    }
  }

  async function refreshButtons({ rotateNonce = false } = {}) {
    if (!cleanClientId || !mountedSlots.size) return;
    try {
      const api = await ensureInitialized({ forceNewNonce: rotateNonce });
      if (!api) return;
      for (const [slot, fallbackBtn] of [...mountedSlots.entries()]) {
        if (!slot?.isConnected) {
          mountedSlots.delete(slot);
          continue;
        }
        if (!slot.hidden) renderSlot(slot, fallbackBtn, api);
      }
    } catch {
      // Keep fallback buttons visible if GIS cannot refresh.
    }
  }

  async function promptOneTap() {
    if (!cleanClientId) return { handled: false, reason: "disabled" };
    let api;
    try {
      api = await ensureInitialized();
    } catch {
      return { handled: false, reason: "load_failed" };
    }
    if (!api?.prompt) return { handled: false, reason: "no_prompt" };

    return new Promise((resolve) => {
      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        if (pendingPromptResolve === finish) pendingPromptResolve = null;
        clearTimeout(timeoutId);
        resolve(result);
      };
      pendingPromptResolve = finish;
      const timeoutId = setTimeout(() => finish({ handled: false, reason: "timeout" }), 2500);
      try {
        api.prompt((notification) => {
          if (notification?.isNotDisplayed?.()) {
            finish({ handled: false, reason: notification.getNotDisplayedReason?.() || "not_displayed" });
          } else if (notification?.isSkippedMoment?.()) {
            finish({ handled: false, reason: notification.getSkippedReason?.() || "skipped" });
          } else if (notification?.isDismissedMoment?.()) {
            const reason = notification.getDismissedReason?.() || "dismissed";
            finish({ handled: reason === "credential_returned", reason });
          }
        });
      } catch {
        finish({ handled: false, reason: "prompt_error" });
      }
    });
  }

  function resetNonce() {
    initialized = false;
    currentRawNonce = "";
    try { gsiApi?.cancel?.(); } catch { /* ignore */ }
  }

  return {
    isEnabled,
    mountButton,
    refreshButtons,
    promptOneTap,
    resetNonce
  };
}
