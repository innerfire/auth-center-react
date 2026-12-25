// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { webcrypto } from "node:crypto";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AccountCenterCallback,
  AccountCenterProvider,
  useAccountCenterAdapter,
  useAccountCenterAuth,
} from "../spa/provider";
import type { AccountCenterSpaConfig } from "../spa/types";

function LogoutButton() {
  const { logout } = useAccountCenterAuth();
  return <button type="button" onClick={() => void logout()}>logout</button>;
}

function LoginButton() {
  const { login, status } = useAccountCenterAuth();
  return (
    <div>
      <span data-testid="auth-status">{status}</span>
      <button type="button" onClick={() => void login("/workspace")}>login</button>
    </div>
  );
}

function createSpaConfig(overrides: Partial<AccountCenterSpaConfig> = {}): AccountCenterSpaConfig {
  return {
    casdoor: {
      authorizationEndpoint: "https://casdoor.example.com/login/oauth/authorize",
      tokenEndpoint: "/casdoor-spa/token",
      clientId: "public-client",
      applicationOwner: "built-in",
      applicationName: "genaiw-app",
      redirectUri: "http://localhost:3000/login/callback",
      ...overrides.casdoor,
    },
    gateway: {
      baseUrl: "/gateway",
      ...overrides.gateway,
    },
    routes: {
      afterLogout: "/login",
      ...overrides.routes,
    },
    ...(overrides.storageKey !== undefined ? { storageKey: overrides.storageKey } : {}),
    ...(overrides.session !== undefined ? { session: overrides.session } : {}),
  };
}

beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => vi.unstubAllGlobals());

describe("AccountCenterProvider unauthorized termination & multi-tenant switching", () => {
  it("prefers the Gateway logout URL for unauthorized termination", async () => {
    const replace = vi.fn();
    const assign = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { origin: "http://localhost:3000", replace, assign },
    });
    const fetchMock = vi.fn().mockResolvedValue(Response.json({
      redirectUrl: "https://casdoor.example.com/cas/server-owner/server-app/logout",
    }));
    vi.stubGlobal("fetch", fetchMock);

    const view = render(
      <AccountCenterProvider config={createSpaConfig({ storageKey: "provider-unauthorized-test" })}>
        <div>child</div>
      </AccountCenterProvider>,
    );

    await act(async () => {
      window.dispatchEvent(new CustomEvent("auth:unauthorized"));
    });

    await waitFor(() => expect(replace).toHaveBeenCalledWith(
      "https://casdoor.example.com/cas/server-owner/server-app/logout?service=http%3A%2F%2Flocalhost%3A3000%2Flogin%3Freason%3Dunauthorized%26auto%3D0",
    ));
    expect(fetchMock).toHaveBeenCalledWith("/gateway/v1/auth/logout", expect.objectContaining({
      method: "POST",
    }));
    expect(assign).not.toHaveBeenCalled();
    expect(localStorage.getItem("account-center:cipher:provider-unauthorized-test")).toBeNull();
    view.unmount();
  });

  it("announces explicit exit and completes local logout when no token is available", async () => {
    const replace = vi.fn();
    const assign = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { origin: "http://localhost:3000", replace, assign },
    });
    const exitStarted = vi.fn();
    window.addEventListener("auth:exit-start", exitStarted, { once: true });
    const fetchMock = vi.fn().mockResolvedValue(Response.json({
      remoteLogout: "browser_required",
      localLogoutRequired: true,
    }));
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AccountCenterProvider config={createSpaConfig({ storageKey: "provider-explicit-logout-test" })}>
        <LogoutButton />
      </AccountCenterProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "logout" }));

    await waitFor(() => expect(assign).toHaveBeenCalledWith(
      "https://casdoor.example.com/cas/built-in/genaiw-app/logout?service=http%3A%2F%2Flocalhost%3A3000%2Flogin%3Freason%3Dlogout%26auto%3D0",
    ));
    expect(exitStarted).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith("/gateway/v1/auth/logout", expect.objectContaining({
      method: "POST",
      headers: expect.not.objectContaining({ Authorization: expect.anything() }),
    }));
  });

  it("preserves non-root redirect target on unauthorized termination and flushes persistence before replace", async () => {
    const storageKey = "provider-unauthorized-redirect-test";
    const cipherKey = `account-center:cipher:${storageKey}`;
    localStorage.setItem(cipherKey, JSON.stringify({
      version: 0,
      raw: JSON.stringify({
        state: {
          tokens: {
            accessToken: "stale-access-token",
            tokenType: "Bearer",
            expiresAt: Date.now() + 60_000,
          },
        },
        version: 0,
      }),
    }));
    let storedAtReplace: string | null = "uninitialized";
    const replace = vi.fn<(url: string) => void>(() => {
      storedAtReplace = localStorage.getItem(cipherKey);
    });
    const assign = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        origin: "http://localhost:3000",
        pathname: "/chat/agent-1/session-1",
        search: "?foo=bar",
        replace,
        assign,
      },
    });
    const fetchMock = vi.fn().mockResolvedValue(Response.json({
      redirectUrl: "https://casdoor.example.com/cas/server-owner/server-app/logout",
    }));
    vi.stubGlobal("fetch", fetchMock);

    const view = render(
      <AccountCenterProvider config={createSpaConfig({ storageKey })}>
        <div>child</div>
      </AccountCenterProvider>,
    );

    await act(async () => {
      window.dispatchEvent(new CustomEvent("auth:unauthorized"));
    });

    await waitFor(() => expect(replace).toHaveBeenCalledOnce());
    const targetUrl = new URL(replace.mock.calls[0]?.[0] as string);
    const serviceUrl = new URL(targetUrl.searchParams.get("service") ?? "");
    expect(serviceUrl.pathname).toBe("/login");
    expect(serviceUrl.searchParams.get("reason")).toBe("unauthorized");
    expect(serviceUrl.searchParams.get("redirect")).toBe("/chat/agent-1/session-1?foo=bar");
    expect(storedAtReplace).toBeNull();
    view.unmount();
  });

  it("strips sessionId and preserves agent path on explicit logout and flushes persistence before assign", async () => {
    const storageKey = "provider-explicit-logout-redirect-test";
    const cipherKey = `account-center:cipher:${storageKey}`;
    localStorage.setItem(cipherKey, JSON.stringify({
      version: 0,
      raw: JSON.stringify({
        state: {
          tokens: {
            accessToken: "stale-access-token",
            tokenType: "Bearer",
            expiresAt: Date.now() + 60_000,
          },
        },
        version: 0,
      }),
    }));
    let storedAtAssign: string | null = "uninitialized";
    const replace = vi.fn();
    const assign = vi.fn<(url: string) => void>(() => {
      storedAtAssign = localStorage.getItem(cipherKey);
    });
    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        origin: "http://localhost:3000",
        pathname: "/chat/agent-1/session-1",
        search: "",
        replace,
        assign,
      },
    });
    const fetchMock = vi.fn().mockResolvedValue(Response.json({
      remoteLogout: "browser_required",
      localLogoutRequired: true,
    }));
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AccountCenterProvider config={createSpaConfig({ storageKey })}>
        <LogoutButton />
      </AccountCenterProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "logout" }));

    await waitFor(() => expect(assign).toHaveBeenCalledOnce());
    const targetUrl = new URL(assign.mock.calls[0]?.[0] as string);
    const serviceUrl = new URL(targetUrl.searchParams.get("service") ?? "");
    expect(serviceUrl.pathname).toBe("/login");
    expect(serviceUrl.searchParams.get("reason")).toBe("logout");
    expect(serviceUrl.searchParams.get("redirect")).toBe("/chat/agent-1");
    expect(storedAtAssign).toBeNull();
  });

  it("reactively rebuilds store, oauth client, and storageKey when organization changes and resets unauthorized guard", async () => {
    const assign = vi.fn();
    const replace = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        origin: "http://localhost:3000",
        pathname: "/",
        search: "",
        href: "http://localhost:3000/",
        assign,
        replace,
      },
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      redirectUrl: "https://casdoor.example.com/cas/built-in/genaiw-app/logout",
    })));

    const configAcme = createSpaConfig({
      casdoor: {
        authorizationEndpoint: "https://casdoor.example.com/login/oauth/authorize",
        tokenEndpoint: "/casdoor-spa/token",
        clientId: "public-client",
        applicationOwner: "built-in",
        applicationName: "genaiw-app",
        organization: "acme",
        redirectUri: "http://localhost:3000/login/callback",
      },
      routes: { afterLogout: "/t/acme/login" },
    });

    const { rerender } = render(
      <AccountCenterProvider config={configAcme}>
        <LoginButton />
      </AccountCenterProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "login" }));
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    const firstUrl = new URL(assign.mock.calls[0]?.[0] as string);
    expect(firstUrl.searchParams.get("client_id")).toBe("public-client-org-acme");
    expect(sessionStorage.getItem("account-center:public-client:acme:pkce")).toBeTruthy();

    // Trigger unauthorized once under acme
    await act(async () => {
      window.dispatchEvent(new CustomEvent("auth:unauthorized"));
    });
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));

    // Switch tenant route from acme -> beta
    const configBeta = createSpaConfig({
      casdoor: {
        authorizationEndpoint: "https://casdoor.example.com/login/oauth/authorize",
        tokenEndpoint: "/casdoor-spa/token",
        clientId: "public-client",
        applicationOwner: "built-in",
        applicationName: "genaiw-app",
        organization: "beta",
        redirectUri: "http://localhost:3000/login/callback",
      },
      routes: { afterLogout: "/t/beta/login" },
    });

    rerender(
      <AccountCenterProvider config={configBeta}>
        <LoginButton />
      </AccountCenterProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "login" }));
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));
    const secondUrl = new URL(assign.mock.calls[1]?.[0] as string);
    expect(secondUrl.searchParams.get("client_id")).toBe("public-client-org-beta");
    expect(sessionStorage.getItem("account-center:public-client:beta:pkce")).toBeTruthy();

    // unauthorized guard must be reset after config switch and point to beta's afterLogout
    await act(async () => {
      window.dispatchEvent(new CustomEvent("auth:unauthorized"));
    });
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(2));
    const secondLogoutUrl = new URL(replace.mock.calls[1]?.[0] as string);
    expect(secondLogoutUrl.searchParams.get("service")).toContain("/t/beta/login");
  });

  it("supports external session bridge status resolution and logout cleanup", async () => {
    const assign = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { origin: "http://localhost:3000", pathname: "/profile", search: "", assign, replace: vi.fn() },
    });
    const resolveExternalStatus = vi.fn().mockResolvedValue("authenticated");
    const clearExternalSession = vi.fn().mockResolvedValue(undefined);
    const fetchMock = vi.fn().mockResolvedValue(Response.json({
      username: "bob",
      displayName: "Bob",
      firstName: "",
      lastName: "",
      bio: "",
      avatar: "https://cdn.example.com/bob.png",
      email: "bob@example.com",
      phone: "",
      organization: "acme",
    }));
    vi.stubGlobal("fetch", fetchMock);

    function Probe() {
      const { status } = useAccountCenterAuth();
      const adapter = useAccountCenterAdapter();
      return (
        <div>
          <span data-testid="status">{status}</span>
          <button type="button" onClick={() => void adapter.getProfile()}>load</button>
          <LogoutButton />
        </div>
      );
    }

    render(
      <AccountCenterProvider
        config={createSpaConfig({
          storageKey: `external-bridge-${crypto.randomUUID()}`,
          gateway: { baseUrl: "/gateway", credentials: "same-origin" },
          session: { resolveExternalStatus, clearExternalSession },
        })}
      >
        <Probe />
      </AccountCenterProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("authenticated"));
    expect(resolveExternalStatus).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole("button", { name: "load" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/gateway/v1/auth/profile",
        expect.objectContaining({ credentials: "same-origin" }),
      ),
    );

    fireEvent.click(screen.getByRole("button", { name: "logout" }));
    await waitFor(() => expect(clearExternalSession).toHaveBeenCalledOnce());
    await waitFor(() => expect(assign).toHaveBeenCalledOnce());
  });

  it("prevents stale resolveExternalStatus from overwriting external callback authentication", async () => {
    const current = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        origin: "http://localhost:3000",
        pathname: "/login/callback",
        search: "?code=bff-code&state=bff-state",
        href: "http://localhost:3000/login/callback?code=bff-code&state=bff-state",
        replace: vi.fn(),
        assign: vi.fn(),
      },
    });
    try {
      const storageKey = `external-race-${crypto.randomUUID()}`;
      sessionStorage.setItem(`${storageKey}:pkce`, JSON.stringify({
        state: "bff-state",
        verifier: "bff-verifier",
        redirectTo: "/dashboard",
        createdAt: Date.now(),
      }));

      let finishProbe!: (status: "authenticated" | "unauthenticated") => void;
      const resolveExternalStatus = vi.fn(() => new Promise<"authenticated" | "unauthenticated">((resolve) => {
        finishProbe = resolve;
      }));
      const exchangeCode = vi.fn().mockResolvedValue({ mode: "external" as const });
      const onSuccess = vi.fn();

      function StatusProbe() {
        const { status } = useAccountCenterAuth();
        return <span data-testid="bff-status">{status}</span>;
      }

      render(
        <AccountCenterProvider
          config={createSpaConfig({
            storageKey,
            session: { resolveExternalStatus, exchangeCode },
          })}
        >
          <StatusProbe />
          <AccountCenterCallback onSuccess={onSuccess} />
        </AccountCenterProvider>,
      );

      await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
      expect(screen.getByTestId("bff-status")).toHaveTextContent("authenticated");

      // Even if a probe resolves late as unauthenticated, status must stay authenticated.
      if (finishProbe) {
        await act(async () => {
          finishProbe("unauthenticated");
        });
      }
      expect(screen.getByTestId("bff-status")).toHaveTextContent("authenticated");
      expect(localStorage.getItem(`account-center:cipher:${storageKey}`)).toBeNull();
    } finally {
      Object.defineProperty(window, "location", { configurable: true, value: current });
    }
  });
});

describe("AccountCenterCallback", () => {
  it("uses errorRedirectPath or afterLogout with safe URL query joining when callback fails", async () => {
    const replace = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        origin: "http://localhost:3000",
        pathname: "/login/callback",
        search: "?code=bad&state=missing",
        href: "http://localhost:3000/login/callback?code=bad&state=missing",
        replace,
        assign: vi.fn(),
      },
    });

    render(
      <AccountCenterProvider
        config={createSpaConfig({
          routes: { afterLogout: "/t/acme/login" },
        })}
      >
        <AccountCenterCallback errorRedirectPath="/custom-login?tab=sso" />
      </AccountCenterProvider>,
    );

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/custom-login?tab=sso&error=oauth_callback_failed"),
    );
  });

  it("falls back to config.routes.afterLogout when errorRedirectPath is omitted", async () => {
    const replace = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        origin: "http://localhost:3000",
        pathname: "/login/callback",
        search: "?code=bad&state=missing",
        href: "http://localhost:3000/login/callback?code=bad&state=missing",
        replace,
        assign: vi.fn(),
      },
    });

    render(
      <AccountCenterProvider
        config={createSpaConfig({
          routes: { afterLogout: "/t/acme/login" },
        })}
      >
        <AccountCenterCallback />
      </AccountCenterProvider>,
    );

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/t/acme/login?error=oauth_callback_failed"),
    );
  });

  it("invokes onError and onSuccess callbacks when provided", async () => {
    const replace = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        origin: "http://localhost:3000",
        pathname: "/login/callback",
        search: "?code=valid-code&state=valid-state",
        href: "http://localhost:3000/login/callback?code=valid-code&state=valid-state",
        replace,
        assign: vi.fn(),
      },
    });

    const onError = vi.fn();
    const firstView = render(
      <AccountCenterProvider config={createSpaConfig()}>
        <AccountCenterCallback onError={onError} />
      </AccountCenterProvider>,
    );

    await waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(replace).not.toHaveBeenCalled();
    firstView.unmount();

    const storageKey = "account-center:public-client:acme";
    sessionStorage.setItem(`${storageKey}:pkce`, JSON.stringify({
      state: "valid-state",
      verifier: "pkce-verifier",
      redirectTo: "/t/acme/home",
      organization: "acme",
      createdAt: Date.now(),
    }));
    const encode = (v: unknown) =>
      Buffer.from(JSON.stringify(v)).toString("base64url");
    const jwt = `${encode({ alg: "HS256" })}.${encode({ sub: "u1", owner: "acme" })}.sig`;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      access_token: jwt,
      expires_in: 3600,
    })));

    const onSuccess = vi.fn();
    render(
      <AccountCenterProvider
        config={createSpaConfig({
          casdoor: {
            authorizationEndpoint: "https://casdoor.example.com/login/oauth/authorize",
            tokenEndpoint: "/casdoor-spa/token",
            clientId: "public-client",
            applicationOwner: "built-in",
            applicationName: "genaiw-app",
            organization: "acme",
            redirectUri: "http://localhost:3000/login/callback",
          },
        })}
      >
        <AccountCenterCallback onSuccess={onSuccess} />
      </AccountCenterProvider>,
    );

    await waitFor(() =>
      expect(onSuccess).toHaveBeenCalledWith({
        redirectTo: "/t/acme/home",
        organization: "acme",
      }),
    );
    expect(replace).not.toHaveBeenCalled();
  });

  it("exchanges authorization code via Gateway /v1/auth/oauth/token when tokenEndpoint is omitted", async () => {
    const current = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        origin: "http://localhost:3000",
        pathname: "/login/callback",
        search: "?code=gw-code&state=gw-state",
        href: "http://localhost:3000/login/callback?code=gw-code&state=gw-state",
        replace: vi.fn(),
        assign: vi.fn(),
      },
    });
    try {
      const storageKey = `account-center:public-client:${crypto.randomUUID()}`;
      sessionStorage.setItem(`${storageKey}:pkce`, JSON.stringify({
        state: "gw-state",
        verifier: "gw-verifier",
        redirectTo: "/workspace",
        createdAt: Date.now(),
      }));
      const encode = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
      const jwt = `${encode({ alg: "HS256" })}.${encode({ sub: "u1", owner: "built-in" })}.sig`;
      const fetchMock = vi.fn().mockResolvedValue(Response.json({
        access_token: jwt,
        refresh_token: "gw-refresh",
        expires_in: 3600,
      }));
      vi.stubGlobal("fetch", fetchMock);

      const onSuccess = vi.fn();
      render(
        <AccountCenterProvider
          config={{
            storageKey,
            casdoor: {
              authorizationEndpoint: "https://casdoor.example.com/login/oauth/authorize",
              clientId: "public-client",
              applicationOwner: "built-in",
              applicationName: "genaiw-app",
              redirectUri: "http://localhost:3000/login/callback",
            },
            gateway: { baseUrl: "/gateway" },
          }}
        >
          <AccountCenterCallback onSuccess={onSuccess} />
        </AccountCenterProvider>,
      );

      await waitFor(() =>
        expect(onSuccess).toHaveBeenCalledWith({
          redirectTo: "/workspace",
          organization: undefined,
        }),
      );
      expect(fetchMock).toHaveBeenCalledOnce();
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe("/gateway/v1/auth/oauth/token");
      expect(init.method).toBe("POST");
      expect(init.headers).toMatchObject({
        "Content-Type": "application/x-www-form-urlencoded",
      });
      const form = init.body as URLSearchParams;
      expect(form.get("grant_type")).toBe("authorization_code");
      expect(form.get("client_id")).toBe("public-client");
      expect(form.get("code")).toBe("gw-code");
      expect(form.get("redirect_uri")).toBe("http://localhost:3000/login/callback");
      expect(form.get("code_verifier")).toBe("gw-verifier");
      expect(form.get("client_secret")).toBeNull();
    } finally {
      Object.defineProperty(window, "location", { configurable: true, value: current });
    }
  });
});
