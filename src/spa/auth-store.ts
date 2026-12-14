import { createStore } from "zustand/vanilla";
import { createJSONStorage, persist } from "zustand/middleware";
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
  finishHydration(): void;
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

export function createAccountCenterAuthStore(
  storageKey: string,
  options?: AccountCenterAuthStoreOptions,
) {
  const disableRefreshToken = Boolean(options?.disableRefreshToken);
  const deferUnauthenticated = Boolean(options?.deferUnauthenticatedHydration);
  const storage = createEncryptedStateStorage(storageKey);

  const store = createStore<AccountCenterAuthState>()(
    persist(
      (set) => ({
        status: "hydrating",
        tokens: null,
        setStatus: (status) => set({ status }),
        setTokens: (tokens) =>
          set({
            tokens: sanitizeTokens(tokens, disableRefreshToken),
            status: "authenticated",
          }),
        setExternalAuthenticated: () => set({ tokens: null, status: "authenticated" }),
        clearTokens: () => set({ tokens: null, status: "unauthenticated" }),
        finishHydration: () =>
          set((state) => {
            if (!state.tokens) {
              if (state.status === "authenticated") {
                return state;
              }
              return {
                status: deferUnauthenticated ? "hydrating" : "unauthenticated",
                tokens: null,
              };
            }
            const sanitized = sanitizeTokens(state.tokens, disableRefreshToken);
            const hasValidAccess = sanitized.expiresAt > Date.now();
            const canRefresh = !disableRefreshToken && Boolean(sanitized.refreshToken);
            if (hasValidAccess || canRefresh) {
              return { status: "authenticated", tokens: sanitized };
            }
            return {
              status: deferUnauthenticated ? "hydrating" : "unauthenticated",
              tokens: null,
            };
          }),
      }),
      {
        name: storageKey,
        storage: createJSONStorage(() => storage),
        partialize: (state) => ({ tokens: state.tokens }),
        onRehydrateStorage: (initialState) => (rehydratedState) => {
          (rehydratedState ?? initialState).finishHydration();
        },
      },
    ),
  );
  return Object.assign(store, {
    flushPersistence: () => storage.flush(),
  });
}

export type AccountCenterAuthStore = ReturnType<typeof createAccountCenterAuthStore>;
