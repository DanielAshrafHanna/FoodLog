// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { webcrypto } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createGoogleSignInController, generateGoogleNonce } from "../lib/google-auth.js";
import worker from "../cloudflare-worker.mjs";

const rootDir = resolve(import.meta.dirname, "..");

afterEach(() => {
  document.body.replaceChildren();
});

describe("Google Identity Services auth helper", () => {
  it("generates a cryptographic raw nonce and matching SHA-256 hex digest", async () => {
    const { rawNonce, hashedNonce } = await generateGoogleNonce(webcrypto);
    expect(rawNonce).toMatch(/^[0-9a-f]{48}$/);
    expect(hashedNonce).toMatch(/^[0-9a-f]{64}$/);
    const expected = Buffer.from(
      await webcrypto.subtle.digest("SHA-256", new TextEncoder().encode(rawNonce))
    ).toString("hex");
    expect(hashedNonce).toBe(expected);
  });

  it("initializes GIS with hashed nonce, mounts button, passes raw nonce to onCredential, and rotates nonce", async () => {
    const slot = document.createElement("div");
    slot.hidden = true;
    const fallback = document.createElement("button");
    document.body.append(slot, fallback);

    const initCalls = [];
    const renderCalls = [];
    let callbackFn = null;
    const fakeApi = {
      initialize: vi.fn((opts) => {
        initCalls.push(opts);
        callbackFn = opts.callback;
      }),
      renderButton: vi.fn((target, opts) => {
        renderCalls.push({ target, opts });
        const btn = document.createElement("button");
        btn.textContent = "Google rendered";
        target.append(btn);
      }),
      prompt: vi.fn(),
      cancel: vi.fn()
    };

    const credentials = [];
    let nonceCounter = 0;
    const controller = createGoogleSignInController({
      clientId: "12345.apps.googleusercontent.com",
      getTheme: () => "dark",
      loadScript: async () => fakeApi,
      createNonce: async () => {
        nonceCounter += 1;
        return { rawNonce: `raw-${nonceCounter}`, hashedNonce: `hash-${nonceCounter}` };
      },
      onCredential: async (payload) => { credentials.push(payload); }
    });

    const mounted = await controller.mountButton(slot, fallback);
    expect(mounted).toBe(true);
    expect(slot.hidden).toBe(false);
    expect(fallback.hidden).toBe(true);
    expect(initCalls[0].client_id).toBe("12345.apps.googleusercontent.com");
    expect(initCalls[0].nonce).toBe("hash-1");
    expect(renderCalls[0].opts.theme).toBe("filled_black");

    await callbackFn({ credential: "jwt-token-abc" });
    expect(credentials).toEqual([{ token: "jwt-token-abc", nonce: "raw-1" }]);

    // After credential exchange, refreshing rotates to a fresh nonce.
    await controller.refreshButtons({ rotateNonce: true });
    expect(initCalls).toHaveLength(2);
    expect(initCalls[1].nonce).toBe("hash-2");
  });

  it("keeps fallback button visible when GIS script fails to load and signals unhandled prompt", async () => {
    const slot = document.createElement("div");
    slot.hidden = true;
    const fallback = document.createElement("button");
    document.body.append(slot, fallback);

    const controller = createGoogleSignInController({
      clientId: "12345.apps.googleusercontent.com",
      loadScript: async () => { throw new Error("blocked"); },
      createNonce: async () => ({ rawNonce: "r", hashedNonce: "h" })
    });

    expect(await controller.mountButton(slot, fallback)).toBe(false);
    expect(slot.hidden).toBe(true);
    expect(fallback.hidden).toBe(false);
    expect(await controller.promptOneTap()).toEqual({ handled: false, reason: "load_failed" });
  });

  it("reports unhandled prompt when Google suppresses One Tap so OAuth fallback runs", async () => {
    const fakeApi = {
      initialize: vi.fn(),
      prompt: vi.fn((cb) => cb({ isNotDisplayed: () => true, getNotDisplayedReason: () => "suppressed_by_user" }))
    };
    const controller = createGoogleSignInController({
      clientId: "12345.apps.googleusercontent.com",
      loadScript: async () => fakeApi,
      createNonce: async () => ({ rawNonce: "r", hashedNonce: "h" })
    });
    expect(await controller.promptOneTap()).toEqual({ handled: false, reason: "suppressed_by_user" });
  });

  it("exposes optional googleClientId in /config.js and bypasses cross-origin scripts in sw.js", async () => {
    const resWithId = await worker.fetch(new Request("https://food.danyhanna.uk/config.js"), {
      SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "pub-key",
      GOOGLE_CLIENT_ID: "999.apps.googleusercontent.com"
    });
    const bodyWithId = await resWithId.text();
    expect(bodyWithId).toContain('"googleClientId":"999.apps.googleusercontent.com"');

    const resWithoutId = await worker.fetch(new Request("https://food.danyhanna.uk/config.js"), {
      SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "pub-key"
    });
    const bodyWithoutId = await resWithoutId.text();
    expect(bodyWithoutId).not.toContain("googleClientId");

    const swSrc = readFileSync(resolve(rootDir, "sw.js"), "utf8");
    expect(swSrc).toContain("url.origin !== self.location.origin && !isPublicPlatePhoto");
  });
});
