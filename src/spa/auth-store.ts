import { createStore } from "zustand/vanilla";
import { createEncryptedStateStorage } from "./encrypted-storage";
import type { AccountCenterAuthStatus, AccountCenterTokenSet } from "./types";

export interface AccountCenterAuthStoreOptions {
  /** Strip `refreshToken` from persisted tokens and disallow expired-token refresh hydration. */
  disableRefreshToken?: boolean;
  /** Keep status as `"hydrating"` when no local tokens exist (for external cookie session probing). */
  deferUnauthenticatedHydration?: boolean;
}

export interface AccountCenterAuthState {
  status: AccountCenterAuthStatus;
  tokens: AccountCenterTokenSet | null;
  setStatus(status: AccountCenterAuthStatus): void;
  setTokens(tokens: AccountCenterTokenSet): void;
  setExternalAuthenticated(): void;
  clearTokens(): void;
}

function sanitizeTokens(
  tokens: AccountCenterTokenSet,
  disableRefreshToken: boolean,
): AccountCenterTokenSet {
  if (!disableRefreshToken || tokens.refreshToken === undefined) {
    return tokens;
  }
  const rest = { ...tokens };
  delete rest.refreshToken;
  return rest;
}

function serializePersistedTokens(tokens: AccountCenterTokenSet): string {
  return JSON.stringify({ state: { tokens }, version: 0 });
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === "string";
}

function isValidTokenSet(value: unknown): value is AccountCenterTokenSet {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.accessToken === "string"
    && candidate.accessToken.length > 0
    && typeof candidate.tokenType === "string"
    && typeof candidate.expiresAt === "number"
    && Number.isFinite(candidate.expiresAt)
    && isOptionalString(candidate.refreshToken)
    && isOptionalString(candidate.idToken)
    && isOptionalString(candidate.scope)
  );
}

function parsePersistedTokens(raw: string): AccountCenterTokenSet | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const state = (parsed as { state?: unknown }).state;
  if (!state || typeof state !== "object" || Array.isArray(state)) {
    return null;
  }
  const tokens = (state as { tokens?: unknown }).tokens;
  return isValidTokenSet(tokens) ? tokens : null;
}

export function createAccountCenterAuthStore(
  storageKey: string,
  options?: AccountCenterAuthStoreOptions,
) {
  const disableRefreshToken = Boolean(options?.disableRefreshToken);
  const deferUnauthenticated = Boolean(options?.deferUnauthenticatedHydration);
  const storage = createEncryptedStateStorage(storageKey);
  // Monotonic Balking fence: authoritative transitions invalidate in-flight hydration.
  let revision = 0;

  const store = createStore<AccountCenterAuthState>((set) => ({
    status: "hydrating",
    tokens: null,
    setStatus: (status) => {
      if (status !== "hydrating") {
        revision += 1;
      }
      set({ status });
    },
    setTokens: (tokens) => {
      revision += 1;
      const sanitized = sanitizeTokens(tokens, disableRefreshToken);
      set({ tokens: sanitized, status: "authenticated" });
      void storage.write(serializePersistedTokens(sanitized)).catch(() => undefined);
    },
    setExternalAuthenticated: () => {
      revision += 1;
      set({ tokens: null, status: "authenticated" });
      void storage.remove().catch(() => undefined);
    },
    clearTokens: () => {
      revision += 1;
      set({ tokens: null, status: "unauthenticated" });
      void storage.remove().catch(() => undefined);
    },
  }));

  const emptyStatus: AccountCenterAuthStatus = deferUnauthenticated ? "hydrating" : "unauthenticated";
  const applyEmptyStatus = (): void => {
    const current = store.getState();
    if (current.status !== emptyStatus || current.tokens !== null) {
      store.setState({ status: emptyStatus, tokens: null });
    }
  };

  const hydrationPromise: Promise<void> = (async () => {
    const startRevision = revision;
    try {
      const raw = await storage.read();
      if (revision !== startRevision) return;
      if (!raw) {
        applyEmptyStatus();
        return;
      }

      const persistedTokens = parsePersistedTokens(raw);
      if (!persistedTokens) {
        revision += 1;
        applyEmptyStatus();
        void storage.remove().catch(() => undefined);
        return;
      }

      const hadRefreshToken = persistedTokens.refreshToken !== undefined;
      const sanitized = sanitizeTokens(persistedTokens, disableRefreshToken);
      const hasValidAccess = sanitized.expiresAt > Date.now();
      const canRefresh = !disableRefreshToken && Boolean(sanitized.refreshToken);

      if (hasValidAccess || canRefresh) {
        store.setState({ status: "authenticated", tokens: sanitized });
        if (disableRefreshToken && hadRefreshToken) {
          void storage.write(serializePersistedTokens(sanitized)).catch(() => undefined);
        }
        return;
      }

      revision += 1;
      applyEmptyStatus();
      void storage.remove().catch(() => undefined);
    } catch {
      if (revision !== startRevision) return;
      applyEmptyStatus();
    }
  })();

  return Object.assign(store, {
    flushPersistence: (): Promise<void> => storage.flush(),
    whenHydrated: (): Promise<void> => hydrationPromise,
  });
}

export type AccountCenterAuthStore = ReturnType<typeof createAccountCenterAuthStore>;
