// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAccountCenterAuthStore } from "../spa/auth-store";
import { createEncryptedStateStorage } from "../spa/encrypted-storage";
import { AccountCenterOAuthClient } from "../spa/oauth-client";
import type { AccountCenterTokenSet } from "../spa/types";

function createDeferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function createSubtleProxy(overrides: Partial<Pick<SubtleCrypto, "encrypt" | "decrypt">> = {}) {
  const real = webcrypto.subtle;
  return {
    generateKey: real.generateKey.bind(real),
    digest: real.digest.bind(real),
    encrypt: overrides.encrypt ?? real.encrypt.bind(real),
    decrypt: overrides.decrypt ?? real.decrypt.bind(real),
  };
}

function makeTokenSet(accessToken: string, extra?: Partial<AccountCenterTokenSet>): AccountCenterTokenSet {
  return {
    accessToken,
    tokenType: "Bearer",
    expiresAt: Date.now() + 3600_000,
    ...extra,
  };
}

beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState({}, "", "/");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("auth store explicit persistence & hydration fence", () => {
  it.each([
    {
      name: "encrypted legacy { tokens: null } tombstone",
      seedPayload: JSON.stringify({ state: { tokens: null }, version: 0 }),
    },
    {
      name: "encrypted previous user token",
      seedPayload: JSON.stringify({
        state: { tokens: makeTokenSet("old-user-token", { refreshToken: "old-refresh" }) },
        version: 0,
      }),
    },
  ])(
    "keeps new callback tokens when slow hydrate() finishes later ($name)",
    async ({ seedPayload }) => {
      const storageKey = `race-login-${crypto.randomUUID()}`;
      const cipherKey = `account-center:cipher:${storageKey}`;
      const seeder = createEncryptedStateStorage(storageKey);
      await seeder.write(seedPayload);
      await seeder.flush();

      const decryptGate = createDeferred();
      vi.stubGlobal("crypto", {
        getRandomValues: webcrypto.getRandomValues.bind(webcrypto),
        subtle: createSubtleProxy({
          decrypt: async (...args: Parameters<SubtleCrypto["decrypt"]>) => {
            await decryptGate.promise;
            return webcrypto.subtle.decrypt(...args);
          },
        }),
      });

      const store = createAccountCenterAuthStore(storageKey);
      const client = new AccountCenterOAuthClient(
        {
          authorizationEndpoint: "https://casdoor.example.com/login/oauth/authorize",
          tokenEndpoint: "/casdoor-spa/token",
          clientId: "public-client",
          applicationOwner: "built-in",
          applicationName: "genaiw-app",
          redirectUri: `${window.location.origin}/login/callback`,
        },
        undefined,
        store,
        storageKey,
      );

      window.history.replaceState({}, "", "/login/callback?code=new-code&state=new-state");
      sessionStorage.setItem(`${storageKey}:pkce`, JSON.stringify({
        state: "new-state",
        verifier: "pkce-verifier",
        redirectTo: "/workspace",
        createdAt: Date.now(),
      }));
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
        access_token: "fresh-access-token",
        refresh_token: "fresh-refresh-token",
        token_type: "Bearer",
        expires_in: 3600,
      }), { status: 200 })));

      // Callback finishes writing newTokens while hydrate() is still paused in decrypt.
      await expect(client.handleCallbackWithResult({ autoRedirect: false })).resolves.toEqual({
        handled: true,
        redirectTo: "/workspace",
        organization: undefined,
      });
      await store.flushPersistence();
      expect(store.getState().status).toBe("authenticated");
      expect(store.getState().tokens?.accessToken).toBe("fresh-access-token");

      // Release slow hydrate() and verify neither memory nor localStorage is overwritten.
      decryptGate.resolve();
      await store.whenHydrated();
      await store.flushPersistence();

      expect(store.getState().status).toBe("authenticated");
      expect(store.getState().tokens?.accessToken).toBe("fresh-access-token");
      expect(store.getState().tokens?.refreshToken).toBe("fresh-refresh-token");
      expect(localStorage.getItem(cipherKey)).toBeTruthy();

      // Re-hydrate a brand-new store instance against the same storageKey.
      vi.stubGlobal("crypto", webcrypto);
      const reloaded = createAccountCenterAuthStore(storageKey);
      await reloaded.whenHydrated();
      expect(reloaded.getState().status).toBe("authenticated");
      expect(reloaded.getState().tokens?.accessToken).toBe("fresh-access-token");
      expect(reloaded.getState().tokens?.refreshToken).toBe("fresh-refresh-token");
    },
  );

  it("does not resurrect a stale token when clearTokens() runs before slow hydrate() resolves", async () => {
    const storageKey = `race-logout-${crypto.randomUUID()}`;
    const cipherKey = `account-center:cipher:${storageKey}`;
    const seeder = createEncryptedStateStorage(storageKey);
    await seeder.write(JSON.stringify({
      state: { tokens: makeTokenSet("stale-valid-token", { refreshToken: "stale-refresh" }) },
      version: 0,
    }));
    await seeder.flush();

    const decryptGate = createDeferred();
    vi.stubGlobal("crypto", {
      getRandomValues: webcrypto.getRandomValues.bind(webcrypto),
      subtle: createSubtleProxy({
        decrypt: async (...args: Parameters<SubtleCrypto["decrypt"]>) => {
          await decryptGate.promise;
          return webcrypto.subtle.decrypt(...args);
        },
      }),
    });

    const store = createAccountCenterAuthStore(storageKey);
    store.getState().clearTokens();
    await store.flushPersistence();

    decryptGate.resolve();
    await store.whenHydrated();
    await store.flushPersistence();

    expect(store.getState().status).toBe("unauthenticated");
    expect(store.getState().tokens).toBeNull();
    expect(localStorage.getItem(cipherKey)).toBeNull();
  });

  it("writes no tombstones and never opens IndexedDB on empty loads, authenticating status, or clearTokens()", async () => {
    const openSpy = vi.spyOn(indexedDB, "open");
    const storageKey = `empty-zero-tombstone-${crypto.randomUUID()}`;
    const cipherKey = `account-center:cipher:${storageKey}`;

    const store = createAccountCenterAuthStore(storageKey);
    await store.whenHydrated();
    await store.flushPersistence();

    expect(store.getState().status).toBe("unauthenticated");
    expect(localStorage.length).toBe(0);
    expect(openSpy).not.toHaveBeenCalled();

    store.getState().setStatus("authenticating");
    await store.flushPersistence();
    expect(localStorage.length).toBe(0);
    expect(openSpy).not.toHaveBeenCalled();

    store.getState().clearTokens();
    await store.flushPersistence();
    expect(localStorage.getItem(cipherKey)).toBeNull();
    expect(localStorage.length).toBe(0);
    expect(openSpy).not.toHaveBeenCalled();

    // Writing a token creates ciphertext; clearing removes it completely.
    store.getState().setTokens(makeTokenSet("temp-token"));
    await store.flushPersistence();
    expect(localStorage.getItem(cipherKey)).toBeTruthy();

    store.getState().clearTokens();
    await store.flushPersistence();
    expect(localStorage.getItem(cipherKey)).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it("removes expired unrefreshable tokens on hydrate without leaving a tombstone", async () => {
    const storageKey = `expired-clean-${crypto.randomUUID()}`;
    const cipherKey = `account-center:cipher:${storageKey}`;
    const seeder = createEncryptedStateStorage(storageKey);
    await seeder.write(JSON.stringify({
      state: { tokens: makeTokenSet("expired-token", { expiresAt: Date.now() - 60_000 }) },
      version: 0,
    }));
    await seeder.flush();

    const store = createAccountCenterAuthStore(storageKey, { disableRefreshToken: true });
    await store.whenHydrated();
    await store.flushPersistence();

    expect(store.getState().status).toBe("unauthenticated");
    expect(store.getState().tokens).toBeNull();
    expect(localStorage.getItem(cipherKey)).toBeNull();
  });

  it("stays backward-compatible with v0.2.1 encrypted v1, plain v0, and legacy raw formats", async () => {
    // 1. v0.2.1 AES-GCM { version: 1, iv, ciphertext }
    const v1Key = `compat-v1-${crypto.randomUUID()}`;
    const v1CipherKey = `account-center:cipher:${v1Key}`;
    const v1Tokens = makeTokenSet("v1-token", { refreshToken: "v1-refresh" });
    const v1Storage = createEncryptedStateStorage(v1Key);
    await v1Storage.write(JSON.stringify({ state: { tokens: v1Tokens }, version: 0 }));
    await v1Storage.flush();

    const storedRecord = JSON.parse(localStorage.getItem(v1CipherKey)!) as {
      version: number;
      iv: string;
      ciphertext: string;
    };
    expect(storedRecord.version).toBe(1);
    expect(typeof storedRecord.iv).toBe("string");
    expect(typeof storedRecord.ciphertext).toBe("string");

    const v1Store = createAccountCenterAuthStore(v1Key);
    await v1Store.whenHydrated();
    expect(v1Store.getState().status).toBe("authenticated");
    expect(v1Store.getState().tokens).toEqual(v1Tokens);

    // Verify new writes keep the exact v0.2.1 envelope + plaintext format.
    const writtenTokens = makeTokenSet("re-written-token");
    v1Store.getState().setTokens(writtenTokens);
    await v1Store.flushPersistence();
    const decrypted = await v1Storage.read();
    expect(decrypted).toBe(JSON.stringify({ state: { tokens: writtenTokens }, version: 0 }));

    // 2. v0.2.1 plain fallback { version: 0, raw }
    const v0Key = `compat-v0-${crypto.randomUUID()}`;
    const v0Tokens = makeTokenSet("v0-token");
    localStorage.setItem(`account-center:cipher:${v0Key}`, JSON.stringify({
      version: 0,
      raw: JSON.stringify({ state: { tokens: v0Tokens }, version: 0 }),
    }));
    const v0Store = createAccountCenterAuthStore(v0Key);
    await v0Store.whenHydrated();
    expect(v0Store.getState().status).toBe("authenticated");
    expect(v0Store.getState().tokens).toEqual(v0Tokens);

    // 3. Legacy raw Zustand JSON
    const legacyKey = `compat-legacy-${crypto.randomUUID()}`;
    const legacyTokens = makeTokenSet("legacy-token");
    localStorage.setItem(
      `account-center:cipher:${legacyKey}`,
      JSON.stringify({ state: { tokens: legacyTokens }, version: 0 }),
    );
    const legacyStore = createAccountCenterAuthStore(legacyKey);
    await legacyStore.whenHydrated();
    expect(legacyStore.getState().status).toBe("authenticated");
    expect(legacyStore.getState().tokens).toEqual(legacyTokens);
  });

  it("supports deferUnauthenticatedHydration and fences slow hydrate() after setExternalAuthenticated()", async () => {
    const emptyKey = `ext-empty-${crypto.randomUUID()}`;
    const emptyStore = createAccountCenterAuthStore(emptyKey, {
      deferUnauthenticatedHydration: true,
    });
    await emptyStore.whenHydrated();
    expect(emptyStore.getState().status).toBe("hydrating");
    expect(emptyStore.getState().tokens).toBeNull();
    expect(localStorage.length).toBe(0);

    const raceKey = `ext-race-${crypto.randomUUID()}`;
    const cipherKey = `account-center:cipher:${raceKey}`;
    const seeder = createEncryptedStateStorage(raceKey);
    await seeder.write(JSON.stringify({
      state: { tokens: makeTokenSet("old-spa-token") },
      version: 0,
    }));
    await seeder.flush();

    const decryptGate = createDeferred();
    vi.stubGlobal("crypto", {
      getRandomValues: webcrypto.getRandomValues.bind(webcrypto),
      subtle: createSubtleProxy({
        decrypt: async (...args: Parameters<SubtleCrypto["decrypt"]>) => {
          await decryptGate.promise;
          return webcrypto.subtle.decrypt(...args);
        },
      }),
    });

    const raceStore = createAccountCenterAuthStore(raceKey, {
      deferUnauthenticatedHydration: true,
    });
    raceStore.getState().setExternalAuthenticated();
    await raceStore.flushPersistence();

    decryptGate.resolve();
    await raceStore.whenHydrated();
    await raceStore.flushPersistence();

    expect(raceStore.getState().status).toBe("authenticated");
    expect(raceStore.getState().tokens).toBeNull();
    expect(localStorage.getItem(cipherKey)).toBeNull();
  });
});
