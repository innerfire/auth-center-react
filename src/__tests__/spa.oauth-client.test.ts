// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAccountCenterAuthStore, type AccountCenterAuthStore } from "../spa/auth-store";
import { AccountCenterOAuthClient } from "../spa/oauth-client";
import type { AccountCenterCasdoorConfig, AccountCenterSessionBridge } from "../spa/types";

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/u, "");
}

function makeTestJwt(claims: Record<string, unknown>): string {
  const header = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encodeBase64Url(JSON.stringify(claims));
  return `${header}.${payload}.sig`;
}

beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState({}, "", "/");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

const createdStores: AccountCenterAuthStore[] = [];

afterEach(async () => {
  await Promise.all(
    createdStores.map((store) => store.whenHydrated().then(() => store.flushPersistence())),
  );
  createdStores.length = 0;
  vi.unstubAllGlobals();
});

function createClient(
  resourceUri?: string,
  organization?: string,
  extraConfig?: Partial<AccountCenterCasdoorConfig>,
  sessionBridge?: AccountCenterSessionBridge,
) {
  const casdoorConfig: AccountCenterCasdoorConfig = {
    authorizationEndpoint: "https://casdoor.example.com/login/oauth/authorize",
    tokenEndpoint: "/casdoor-spa/api/login/oauth/access_token",
    clientId: "public-client",
    applicationOwner: "built-in",
    applicationName: "genaiw-app",
    redirectUri: `${window.location.origin}/login/callback`,
    ...(organization ? { organization } : {}),
    ...extraConfig,
  };
  const store = createAccountCenterAuthStore(`oauth-test-${crypto.randomUUID()}`, {
    disableRefreshToken:
      typeof casdoorConfig.disableRefreshToken === "boolean"
        ? casdoorConfig.disableRefreshToken
        : Boolean(casdoorConfig.organization?.trim()),
  });
  createdStores.push(store);
  const client = new AccountCenterOAuthClient(
    casdoorConfig,
    resourceUri,
    store,
    "oauth-test",
    sessionBridge ? { getSessionBridge: () => sessionBridge } : undefined,
  );
  return { store, client };
}

function mockLocationAssign() {
  const assign = vi.fn();
  const current = window.location;
  Object.defineProperty(window, "location", {
    configurable: true,
    value: {
      origin: current.origin,
      href: current.href,
      pathname: current.pathname,
      assign,
      replace: vi.fn(),
    },
  });
  return {
    assign,
    restore: () => {
      Object.defineProperty(window, "location", { configurable: true, value: current });
    },
  };
}

describe("AccountCenterOAuthClient", () => {
  it("pins a configured sign-in organization onto the authorize URL and pending state", async () => {
    const location = mockLocationAssign();
    try {
      const { client } = createClient(undefined, "org-a");

      void client.login("/chat/agent-1");

      await vi.waitFor(() => expect(location.assign).toHaveBeenCalledOnce());
      const url = new URL(location.assign.mock.calls[0]?.[0] as string);
      expect(url.searchParams.get("client_id")).toBe("public-client-org-org-a");
      expect(url.searchParams.has("organization")).toBe(false);
      const pending = JSON.parse(sessionStorage.getItem("oauth-test:pkce")!) as {
        organization?: string;
        redirectTo: string;
      };
      expect(pending.organization).toBe("org-a");
      expect(pending.redirectTo).toBe("/chat/agent-1");
    } finally {
      location.restore();
    }
  });

  it("leaves the authorize URL organization unset for a shared application", async () => {
    const location = mockLocationAssign();
    try {
      const { client } = createClient();

      void client.login("/");

      await vi.waitFor(() => expect(location.assign).toHaveBeenCalledOnce());
      const url = new URL(location.assign.mock.calls[0]?.[0] as string);
      expect(url.searchParams.get("client_id")).toBe("public-client");
      expect(url.searchParams.has("organization")).toBe(false);
      const pending = JSON.parse(sessionStorage.getItem("oauth-test:pkce")!) as {
        organization?: string;
      };
      expect(pending.organization).toBeUndefined();
    } finally {
      location.restore();
    }
  });

  it("coalesces React StrictMode callback effects into one token exchange", async () => {
    const { store, client } = createClient();
    window.history.replaceState({}, "", "/login/callback?code=valid-code&state=valid-state");
    sessionStorage.setItem("oauth-test:pkce", JSON.stringify({
      state: "valid-state",
      verifier: "pkce-verifier",
      redirectTo: "/",
      createdAt: Date.now(),
    }));
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      access_token: "callback-token",
      refresh_token: "callback-refresh",
      expires_in: 3600,
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(Promise.all([client.handleCallback(), client.handleCallback()]))
      .resolves.toEqual([true, true]);
    expect(fetchMock).toHaveBeenCalledOnce();
    const body = fetchMock.mock.calls[0]?.[1]?.body as URLSearchParams;
    expect(body.get("resource")).toBeNull();
    expect(store.getState().tokens?.accessToken).toBe("callback-token");
  });

  it("returns a still-valid access token without a network request", async () => {
    const { store, client } = createClient();
    store.getState().setTokens({
      accessToken: "valid-token",
      refreshToken: "refresh",
      tokenType: "Bearer",
      expiresAt: Date.now() + 120_000,
    });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(client.getAccessToken()).resolves.toBe("valid-token");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refreshes an expired token once when sub and owner match, and persists the rotated token set", async () => {
    const oldJwt = makeTestJwt({ sub: "user-1", owner: "innerfire" });
    const newJwt = makeTestJwt({ sub: "user-1", owner: "innerfire" });
    const { store, client } = createClient();
    store.getState().setTokens({
      accessToken: oldJwt,
      refreshToken: "refresh-token",
      tokenType: "Bearer",
      expiresAt: Date.now() - 1,
    });
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      access_token: newJwt,
      refresh_token: "new-refresh",
      token_type: "Bearer",
      expires_in: 3600,
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(Promise.all([client.getAccessToken(), client.getAccessToken()]))
      .resolves.toEqual([newJwt, newJwt]);
    expect(fetchMock).toHaveBeenCalledOnce();
    const body = fetchMock.mock.calls[0]?.[1]?.body as URLSearchParams;
    expect(body.get("grant_type")).toBe("refresh_token");
    expect(body.get("resource")).toBeNull();
    expect(body.get("client_secret")).toBeNull();
    expect(store.getState().tokens?.refreshToken).toBe("new-refresh");
  });

  it("rejects refresh response when owner changes across tenants (shared app escalation defense)", async () => {
    const oldJwt = makeTestJwt({ sub: "admin-1", owner: "innerfire" });
    const escalatedJwt = makeTestJwt({ sub: "admin-1", owner: "built-in" });
    const { store, client } = createClient();
    store.getState().setTokens({
      accessToken: oldJwt,
      refreshToken: "refresh-token",
      tokenType: "Bearer",
      expiresAt: Date.now() - 1,
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      access_token: escalatedJwt,
      refresh_token: "new-refresh",
      token_type: "Bearer",
      expires_in: 3600,
    }), { status: 200 })));

    await expect(client.getAccessToken()).rejects.toMatchObject({
      name: "AccountCenterError",
      code: "TENANT_MISMATCH",
    });
    expect(store.getState().tokens).toBeNull();
    expect(store.getState().status).toBe("unauthenticated");
  });

  it("rejects refresh response when sub changes", async () => {
    const oldJwt = makeTestJwt({ sub: "user-1", owner: "innerfire" });
    const otherUserJwt = makeTestJwt({ sub: "user-2", owner: "innerfire" });
    const { store, client } = createClient();
    store.getState().setTokens({
      accessToken: oldJwt,
      refreshToken: "refresh-token",
      tokenType: "Bearer",
      expiresAt: Date.now() - 1,
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      access_token: otherUserJwt,
      refresh_token: "new-refresh",
      token_type: "Bearer",
      expires_in: 3600,
    }), { status: 200 })));

    await expect(client.getAccessToken()).rejects.toMatchObject({
      name: "AccountCenterError",
      code: "TENANT_MISMATCH",
    });
    expect(store.getState().tokens).toBeNull();
    expect(store.getState().status).toBe("unauthenticated");
  });

  it("discards refresh_token and refuses refresh when disableRefreshToken is true (or defaults true via organization)", async () => {
    const jwt = makeTestJwt({ sub: "user-1", owner: "innerfire" });
    const { store, client } = createClient(undefined, "innerfire");
    window.history.replaceState({}, "", "/login/callback?code=valid-code&state=valid-state");
    sessionStorage.setItem("oauth-test:pkce", JSON.stringify({
      state: "valid-state",
      verifier: "pkce-verifier",
      redirectTo: "/",
      organization: "innerfire",
      createdAt: Date.now(),
    }));
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      access_token: jwt,
      refresh_token: "should-be-dropped",
      expires_in: 3600,
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(client.handleCallback()).resolves.toBe(true);
    expect(store.getState().tokens?.refreshToken).toBeUndefined();

    // Force token expiration and confirm no refresh network call is ever attempted
    store.getState().setTokens({
      accessToken: jwt,
      refreshToken: "injected-refresh",
      tokenType: "Bearer",
      expiresAt: Date.now() - 1,
    });
    expect(store.getState().tokens?.refreshToken).toBeUndefined();
    fetchMock.mockClear();

    await expect(client.getAccessToken()).rejects.toThrow("Authentication expired");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(store.getState().tokens).toBeNull();
    expect(store.getState().status).toBe("unauthenticated");
  });

  it("validates expected organization owner from id_token/access_token on callback", async () => {
    const wrongIdToken = makeTestJwt({ sub: "admin-1", owner: "built-in" });
    const { store, client } = createClient(undefined, "acme");
    window.history.replaceState({}, "", "/login/callback?code=valid-code&state=valid-state");
    sessionStorage.setItem("oauth-test:pkce", JSON.stringify({
      state: "valid-state",
      verifier: "pkce-verifier",
      redirectTo: "/",
      organization: "acme",
      createdAt: Date.now(),
    }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      access_token: makeTestJwt({ sub: "admin-1", owner: "acme" }),
      id_token: wrongIdToken,
      expires_in: 3600,
    }), { status: 200 })));

    await expect(client.handleCallback()).rejects.toMatchObject({
      name: "AccountCenterError",
      code: "TENANT_MISMATCH",
      message: "登录账号不属于当前组织",
    });
    expect(store.getState().tokens).toBeNull();
    expect(store.getState().status).toBe("unauthenticated");
  });

  it("runs custom validateTokenClaims hook and aborts login when it rejects", async () => {
    const validateTokenClaims = vi.fn().mockRejectedValue(new Error("claim disallowed"));
    const { store, client } = createClient(undefined, undefined, {
      expectedOrganization: "acme",
      validateTokenClaims,
    });
    const validJwt = makeTestJwt({ sub: "u-1", owner: "acme", role: "guest" });
    window.history.replaceState({}, "", "/login/callback?code=valid-code&state=valid-state");
    sessionStorage.setItem("oauth-test:pkce", JSON.stringify({
      state: "valid-state",
      verifier: "pkce-verifier",
      redirectTo: "/",
      createdAt: Date.now(),
    }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      access_token: validJwt,
      expires_in: 3600,
    }), { status: 200 })));

    await expect(client.handleCallback()).rejects.toThrow("claim disallowed");
    expect(validateTokenClaims).toHaveBeenCalledWith(
      expect.objectContaining({ sub: "u-1", owner: "acme", role: "guest" }),
      { expectedOrganization: "acme" },
    );
    expect(store.getState().tokens).toBeNull();
    expect(store.getState().status).toBe("unauthenticated");
  });

  it("supports optional session.exchangeCode returning external cookie mode", async () => {
    const exchangeCode = vi.fn().mockResolvedValue({ mode: "external" as const });
    const { store, client } = createClient(undefined, "acme", undefined, { exchangeCode });
    window.history.replaceState({}, "", "/login/callback?code=bff-code&state=valid-state");
    sessionStorage.setItem("oauth-test:pkce", JSON.stringify({
      state: "valid-state",
      verifier: "pkce-verifier",
      redirectTo: "/dashboard",
      organization: "acme",
      createdAt: Date.now(),
    }));
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(client.handleCallbackWithResult({ autoRedirect: false })).resolves.toEqual({
      handled: true,
      redirectTo: "/dashboard",
      organization: "acme",
    });
    expect(exchangeCode).toHaveBeenCalledWith({
      code: "bff-code",
      codeVerifier: "pkce-verifier",
      redirectUri: `${window.location.origin}/login/callback`,
      organization: "acme",
      state: "valid-state",
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(store.getState().status).toBe("authenticated");
    expect(store.getState().tokens).toBeNull();
  });

  it("sends the optional resource URI when explicitly configured", async () => {
    const { client } = createClient("urn:innerfire:platform-gateway");
    window.history.replaceState({}, "", "/login/callback?code=valid-code&state=valid-state");
    sessionStorage.setItem("oauth-test:pkce", JSON.stringify({
      state: "valid-state",
      verifier: "pkce-verifier",
      redirectTo: "/",
      createdAt: Date.now(),
    }));
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      access_token: "callback-token",
      expires_in: 3600,
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(client.handleCallback()).resolves.toBe(true);
    const body = fetchMock.mock.calls[0]?.[1]?.body as URLSearchParams;
    expect(body.get("resource")).toBe("urn:innerfire:platform-gateway");
  });

  it("clears authentication when refresh fails", async () => {
    const { store, client } = createClient();
    store.getState().setTokens({
      accessToken: makeTestJwt({ sub: "user-1", owner: "innerfire" }),
      refreshToken: "bad-refresh",
      tokenType: "Bearer",
      expiresAt: Date.now() - 1,
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));

    await expect(client.getAccessToken()).rejects.toThrow("token exchange failed");
    expect(store.getState().tokens).toBeNull();
    expect(store.getState().status).toBe("unauthenticated");
  });

  it("sanitizes open redirects and login paths to root", async () => {
    const location = mockLocationAssign();
    try {
      for (const bad of ["/\\evil.com", "//evil.com", "https://evil.com/x", "/login?foo=1"]) {
        sessionStorage.clear();
        const { client } = createClient();
        void client.login(bad);
        await vi.waitFor(() => expect(sessionStorage.getItem("oauth-test:pkce")).not.toBeNull());
        const pending = JSON.parse(sessionStorage.getItem("oauth-test:pkce")!) as { redirectTo: string };
        expect(pending.redirectTo).toBe("/");
      }
    } finally {
      location.restore();
    }
  });

  it("flushes encrypted token persistence before navigating on callback", async () => {
    const current = window.location;
    let storageCountAtReplace = 0;
    const replace = vi.fn(() => {
      storageCountAtReplace = localStorage.length;
    });
    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        origin: current.origin,
        pathname: "/login/callback",
        search: "?code=valid-code&state=valid-state",
        href: `${current.origin}/login/callback?code=valid-code&state=valid-state`,
        assign: vi.fn(),
        replace,
      },
    });
    try {
      const { client } = createClient();
      sessionStorage.setItem("oauth-test:pkce", JSON.stringify({
        state: "valid-state",
        verifier: "pkce-verifier",
        redirectTo: "/chat/agent-1?from=share&new=1",
        createdAt: Date.now(),
      }));
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
        access_token: "callback-token",
        refresh_token: "callback-refresh",
        expires_in: 3600,
      }), { status: 200 })));

      await expect(client.handleCallback()).resolves.toBe(true);
      expect(replace).toHaveBeenCalledWith("/chat/agent-1?from=share&new=1");
      expect(storageCountAtReplace).toBeGreaterThan(0);
    } finally {
      Object.defineProperty(window, "location", { configurable: true, value: current });
    }
  });

  it("preserves redirect target and avoids duplicate question marks in callback error URL", async () => {
    const { client } = createClient();
    window.history.replaceState({}, "", "/login/callback?code=valid-code&state=valid-state");
    sessionStorage.setItem("oauth-test:pkce", JSON.stringify({
      state: "valid-state",
      verifier: "pkce-verifier",
      redirectTo: "/chat/agent-1?from=share&new=1",
      createdAt: Date.now(),
    }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 500 })));

    await expect(client.handleCallback()).rejects.toThrow("Casdoor token exchange failed");
    expect(client.getCallbackErrorUrl("/t/acme/login?tab=sso")).toBe(
      "/t/acme/login?tab=sso&error=oauth_callback_failed&redirect=%2Fchat%2Fagent-1%3Ffrom%3Dshare%26new%3D1",
    );
  });
});
