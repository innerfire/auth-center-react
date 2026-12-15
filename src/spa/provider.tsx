"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useStore } from "zustand";
import { createAccountCenterAuthScope, type AccountCenterAuthScope } from "../auth-scope";
import type { AccountCenterAdapter } from "../types";
import { createAccountCenterAuthStore } from "./auth-store";
import {
  isRefreshTokenDisabled,
  resolveStorageKey,
  resolveTokenEndpoint,
  validateAccountCenterSpaConfig,
} from "./config";
import { buildCasdoorLogoutUrl, createDirectGatewayAdapter } from "./direct-gateway-adapter";
import { AccountCenterOAuthClient, type HandleCallbackResult } from "./oauth-client";
import { getCurrentRedirectTarget, sanitizeSameOriginRedirect } from "./redirect";
import type {
  AccountCenterAuthApi,
  AccountCenterCallbackResult,
  AccountCenterCasdoorConfig,
  AccountCenterSessionBridge,
  AccountCenterSpaConfig,
} from "./types";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

interface AccountCenterSpaContextValue extends AccountCenterAuthApi {
  adapter: AccountCenterAdapter;
  handleCallbackWithResult: (options?: { autoRedirect?: boolean }) => Promise<HandleCallbackResult>;
  getCallbackErrorUrl: (errorRedirectPath?: string) => string;
}

const AccountCenterSpaContext = createContext<AccountCenterSpaContextValue | null>(null);

function localExitPath(afterLogout: string, reason: "logout" | "unauthorized", redirectTo?: string): string {
  const safePath = sanitizeSameOriginRedirect(afterLogout, { allowLoginPath: true }) ?? "/login";
  const url = new URL(safePath, window.location.origin);
  url.searchParams.set("reason", reason);
  url.searchParams.set("auto", "0");
  const safeRedirect = sanitizeSameOriginRedirect(redirectTo);
  if (safeRedirect && safeRedirect !== "/") {
    url.searchParams.set("redirect", safeRedirect);
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

export interface AccountCenterProviderProps {
  config: AccountCenterSpaConfig;
  children: React.ReactNode;
}

export function AccountCenterProvider({ config, children }: AccountCenterProviderProps) {
  const callbacksRef = useRef<{
    validateTokenClaims?: AccountCenterCasdoorConfig["validateTokenClaims"];
    session?: AccountCenterSessionBridge;
  }>({
    validateTokenClaims: config.casdoor.validateTokenClaims,
    session: config.session,
  });

  useIsomorphicLayoutEffect(() => {
    callbacksRef.current = {
      validateTokenClaims: config.casdoor.validateTokenClaims,
      session: config.session,
    };
  });

  const authorizationEndpoint = config.casdoor.authorizationEndpoint;
  const allowInsecureHttp = config.casdoor.allowInsecureHttp;
  const tokenEndpoint = config.casdoor.tokenEndpoint;
  const clientId = config.casdoor.clientId;
  const applicationOwner = config.casdoor.applicationOwner;
  const applicationName = config.casdoor.applicationName;
  const organization = config.casdoor.organization;
  const expectedOrganization = config.casdoor.expectedOrganization;
  const disableRefreshToken = config.casdoor.disableRefreshToken;
  const redirectUri = config.casdoor.redirectUri;
  const scopesKey = (config.casdoor.scopes ?? ["openid", "profile", "email"]).join(" ");

  const baseUrl = config.gateway.baseUrl;
  const resourceUri = config.gateway.resourceUri;
  const credentials = config.gateway.credentials;

  const afterLogin = config.routes?.afterLogin ?? "/";
  const afterLogout = config.routes?.afterLogout ?? "/login";
  const storageKey = resolveStorageKey({
    storageKey: config.storageKey,
    casdoor: { clientId, organization },
  });
  const avatarUploadCap = config.capabilities?.avatarUpload;
  const passwordChangeCap = config.capabilities?.passwordChange;
  const degradedReasonsKey = (config.degradedReasons ?? []).join("\u0000");
  const hasExchangeCode = Boolean(config.session?.exchangeCode);
  const hasExternalStatusResolver = Boolean(config.session?.resolveExternalStatus);

  const resources = useMemo(() => {
    const normalizedCasdoor: AccountCenterCasdoorConfig = {
      authorizationEndpoint,
      allowInsecureHttp,
      tokenEndpoint,
      clientId,
      applicationOwner,
      applicationName,
      organization,
      expectedOrganization,
      disableRefreshToken,
      redirectUri,
      scopes: scopesKey ? scopesKey.split(" ") : ["openid", "profile", "email"],
    };
    const normalizedConfig: AccountCenterSpaConfig = {
      casdoor: normalizedCasdoor,
      gateway: { baseUrl, resourceUri, credentials },
      routes: { afterLogin, afterLogout },
      storageKey,
      capabilities:
        avatarUploadCap !== undefined || passwordChangeCap !== undefined
          ? {
              avatarUpload: avatarUploadCap ?? true,
              passwordChange: passwordChangeCap ?? true,
            }
          : undefined,
      degradedReasons: degradedReasonsKey ? degradedReasonsKey.split("\u0000") : undefined,
      session: hasExchangeCode ? { exchangeCode: async () => ({ mode: "external" }) } : undefined,
    };

    validateAccountCenterSpaConfig(normalizedConfig);

    const refreshDisabled = isRefreshTokenDisabled(normalizedCasdoor);
    const store = createAccountCenterAuthStore(storageKey, {
      disableRefreshToken: refreshDisabled,
      deferUnauthenticatedHydration: hasExternalStatusResolver,
    });
    const resolvedTokenEndpoint = resolveTokenEndpoint({
      casdoor: { tokenEndpoint },
      gateway: { baseUrl },
    });
    const oauth = new AccountCenterOAuthClient(
      { ...normalizedCasdoor, tokenEndpoint: resolvedTokenEndpoint },
      resourceUri,
      store,
      storageKey,
      {
        getValidateTokenClaims: () => callbacksRef.current.validateTokenClaims,
        getSessionBridge: () => callbacksRef.current.session,
      },
    );
    let authScope: AccountCenterAuthScope = createAccountCenterAuthScope();
    const adapter = createDirectGatewayAdapter({
      baseUrl,
      getAccessToken: () => oauth.getAccessToken(),
      clearTokens: () => oauth.clear(),
      getAuthScope: () => authScope,
      capabilities: normalizedConfig.capabilities,
      degradedReasons: normalizedConfig.degradedReasons,
      casdoorOrigin: new URL(authorizationEndpoint).origin,
      casdoorApplicationOwner: applicationOwner,
      casdoorApplicationName: applicationName,
      afterLogoutPath: afterLogout,
      credentials,
      allowMissingAccessToken: hasExternalStatusResolver,
    });

    return {
      store,
      oauth,
      adapter,
      rotateScope: () => {
        authScope = createAccountCenterAuthScope();
      },
      queryClient: new QueryClient({
        defaultOptions: { queries: { refetchOnWindowFocus: false } },
      }),
      afterLogin,
      afterLogout,
      casdoorOrigin: new URL(authorizationEndpoint).origin,
      applicationOwner,
      applicationName,
    };
  }, [
    afterLogin,
    afterLogout,
    allowInsecureHttp,
    applicationName,
    applicationOwner,
    authorizationEndpoint,
    avatarUploadCap,
    baseUrl,
    clientId,
    credentials,
    degradedReasonsKey,
    disableRefreshToken,
    expectedOrganization,
    hasExchangeCode,
    hasExternalStatusResolver,
    organization,
    passwordChangeCap,
    redirectUri,
    resourceUri,
    scopesKey,
    storageKey,
    tokenEndpoint,
  ]);

  const status = useStore(resources.store, (state) => state.status);
  const previousTokenRef = useRef<string | undefined>(resources.store.getState().tokens?.accessToken);
  const unauthorizedLogoutRef = useRef(false);

  useEffect(() => {
    unauthorizedLogoutRef.current = false;
    previousTokenRef.current = resources.store.getState().tokens?.accessToken;
    const unsubscribe = resources.store.subscribe((state) => {
      if (state.status === "authenticated") {
        unauthorizedLogoutRef.current = false;
      }
      const accessToken = state.tokens?.accessToken;
      if (previousTokenRef.current !== accessToken) {
        previousTokenRef.current = accessToken;
        resources.rotateScope();
        resources.queryClient.clear();
      }
    });
    return () => {
      unsubscribe();
      resources.queryClient.clear();
    };
  }, [resources]);

  useEffect(() => {
    if (!hasExternalStatusResolver) return;
    const resolver = callbacksRef.current.session?.resolveExternalStatus;
    if (!resolver) return;
    let cancelled = false;

    const runResolve = async () => {
      try {
        const resolved = await resolver();
        if (cancelled) return;
        if (resolved === "authenticated") {
          if (!resources.store.getState().tokens) {
            resources.store.getState().setExternalAuthenticated();
          }
          return;
        }
        if (!resources.store.getState().tokens) {
          resources.store.getState().clearTokens();
        }
      } catch {
        if (!cancelled && !resources.store.getState().tokens) {
          resources.store.getState().clearTokens();
        }
      }
    };

    if (resources.store.persist.hasHydrated()) {
      void runResolve();
      return () => {
        cancelled = true;
      };
    }

    const unsubHydrate = resources.store.persist.onFinishHydration(() => {
      void runResolve();
    });
    return () => {
      cancelled = true;
      unsubHydrate();
    };
  }, [hasExternalStatusResolver, resources]);

  const login = useCallback(
    (redirectTo?: string) => resources.oauth.login(redirectTo ?? resources.afterLogin),
    [resources],
  );

  const handleCallback = useCallback(() => resources.oauth.handleCallback(), [resources]);
  const handleCallbackWithResult = useCallback(
    (options?: { autoRedirect?: boolean }) => resources.oauth.handleCallbackWithResult(options),
    [resources],
  );
  const getAccessToken = useCallback(() => resources.oauth.getAccessToken(), [resources]);

  const logout = useCallback(async () => {
    if (typeof window === "undefined") return;
    const redirectTarget = getCurrentRedirectTarget({ stripSession: true });
    window.dispatchEvent(new CustomEvent("auth:exit-start", { detail: { reason: "logout" } }));
    let destination = localExitPath(
      resources.afterLogout,
      "logout",
      redirectTarget,
    );
    try {
      await callbacksRef.current.session?.clearExternalSession?.().catch(() => undefined);
      const result = await resources.adapter.logout("logout", redirectTarget);
      destination = result.logoutUrl || destination;
    } catch {
      resources.oauth.clear();
    } finally {
      await resources.store.flushPersistence();
      window.location.assign(destination);
    }
  }, [resources]);

  useEffect(() => {
    const handleUnauthorized = () => {
      if (unauthorizedLogoutRef.current) return;
      unauthorizedLogoutRef.current = true;
      const redirectTarget = getCurrentRedirectTarget({ stripSession: false });
      window.dispatchEvent(new CustomEvent("auth:exit-start", { detail: { reason: "unauthorized" } }));
      let destination = localExitPath(
        resources.afterLogout,
        "unauthorized",
        redirectTarget,
      );
      void Promise.resolve()
        .then(() => callbacksRef.current.session?.clearExternalSession?.().catch(() => undefined))
        .then(() => resources.adapter.logout("unauthorized", redirectTarget))
        .then((result) => {
          destination = result.logoutUrl || destination;
        })
        .catch(() => {
          try {
            destination = buildCasdoorLogoutUrl(
              resources.casdoorOrigin,
              resources.applicationOwner,
              resources.applicationName,
              resources.afterLogout,
              "unauthorized",
              redirectTarget,
            );
          } catch {
            // Invalid front-channel configuration must not prevent local exit.
          }
        })
        .finally(async () => {
          resources.oauth.clear();
          await resources.store.flushPersistence();
          window.location.replace(destination);
        });
    };
    window.addEventListener("auth:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("auth:unauthorized", handleUnauthorized);
  }, [resources]);

  const getCallbackErrorUrl = useCallback(
    (errorRedirectPath?: string) =>
      resources.oauth.getCallbackErrorUrl(errorRedirectPath ?? resources.afterLogout),
    [resources],
  );

  const value = useMemo<AccountCenterSpaContextValue>(() => ({
    adapter: resources.adapter,
    status,
    login,
    logout,
    handleCallback,
    handleCallbackWithResult,
    getAccessToken,
    getCallbackErrorUrl,
  }), [
    getAccessToken,
    getCallbackErrorUrl,
    handleCallback,
    handleCallbackWithResult,
    login,
    logout,
    resources.adapter,
    status,
  ]);

  return (
    <AccountCenterSpaContext.Provider value={value}>
      <QueryClientProvider client={resources.queryClient}>{children}</QueryClientProvider>
    </AccountCenterSpaContext.Provider>
  );
}

export function useAccountCenterAuth(): AccountCenterAuthApi {
  const value = useContext(AccountCenterSpaContext);
  if (!value) throw new Error("useAccountCenterAuth must be used inside AccountCenterProvider");
  return value;
}

export function useOptionalAccountCenterAuth(): AccountCenterAuthApi | undefined {
  return useContext(AccountCenterSpaContext) ?? undefined;
}

export function useAccountCenterAdapter(): AccountCenterAdapter {
  const value = useContext(AccountCenterSpaContext);
  if (!value) throw new Error("useAccountCenterAdapter must be used inside AccountCenterProvider");
  return value.adapter;
}

export function useOptionalAccountCenterAdapter(): AccountCenterAdapter | undefined {
  return useContext(AccountCenterSpaContext)?.adapter;
}

export interface AccountCenterCallbackProps {
  onSuccess?: (result: AccountCenterCallbackResult) => void;
  onError?: (error: unknown) => void;
  errorRedirectPath?: string;
}

export function AccountCenterCallback({
  onSuccess,
  onError,
  errorRedirectPath,
}: AccountCenterCallbackProps = {}) {
  const value = useContext(AccountCenterSpaContext);
  if (!value) throw new Error("AccountCenterCallback must be used inside AccountCenterProvider");
  const { handleCallbackWithResult, getCallbackErrorUrl } = value;

  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  useIsomorphicLayoutEffect(() => {
    onSuccessRef.current = onSuccess;
    onErrorRef.current = onError;
  });

  useEffect(() => {
    let cancelled = false;
    const hasOnSuccess = Boolean(onSuccessRef.current);
    void handleCallbackWithResult({ autoRedirect: !hasOnSuccess })
      .then((result) => {
        if (cancelled || !result.handled) return;
        onSuccessRef.current?.({
          redirectTo: result.redirectTo,
          organization: result.organization,
        });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (onErrorRef.current) {
          onErrorRef.current(error);
          return;
        }
        window.location.replace(getCallbackErrorUrl(errorRedirectPath));
      });
    return () => {
      cancelled = true;
    };
  }, [errorRedirectPath, getCallbackErrorUrl, handleCallbackWithResult]);

  return null;
}
