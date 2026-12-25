import { AccountCenterError } from "../error";
import type { AccountCenterAuthStore } from "./auth-store";
import { isRefreshTokenDisabled } from "./config";
import { extractTokenClaims } from "./jwt";
import { sanitizeSameOriginRedirect } from "./redirect";
import type {
  AccountCenterCallbackResult,
  AccountCenterCasdoorConfig,
  AccountCenterExternalSessionMode,
  AccountCenterSessionBridge,
  AccountCenterTokenSet,
} from "./types";

interface PendingAuthorization {
  state: string;
  verifier: string;
  redirectTo: string;
  organization?: string;
  createdAt: number;
}

interface OAuthTokenResponse {
  access_token?: unknown;
  refresh_token?: unknown;
  id_token?: unknown;
  token_type?: unknown;
  expires_in?: unknown;
  scope?: unknown;
}

export interface AccountCenterOAuthClientOptions {
  getValidateTokenClaims?: () => AccountCenterCasdoorConfig["validateTokenClaims"];
  getSessionBridge?: () => AccountCenterSessionBridge | undefined;
}

export interface HandleCallbackResult extends AccountCenterCallbackResult {
  handled: boolean;
}

const PENDING_TTL = 10 * 60_000;

const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function sha256Fallback(data: Uint8Array): Uint8Array {
  let H0 = 0x6a09e667, H1 = 0xbb67ae85, H2 = 0x3c6ef372, H3 = 0xa54ff53a;
  let H4 = 0x510e527f, H5 = 0x9b05688c, H6 = 0x1f83d9ab, H7 = 0x5be0cd19;

  const len = data.length;
  const bitLen = len * 8;
  const padLen = ((len + 8) >> 6 << 6) + 64;
  const buf = new Uint8Array(padLen);
  buf.set(data);
  buf[len] = 0x80;

  const view = new DataView(buf.buffer);
  view.setUint32(padLen - 4, bitLen, false);

  const W = new Uint32Array(64);

  for (let i = 0; i < padLen; i += 64) {
    for (let t = 0; t < 16; t++) {
      W[t] = view.getUint32(i + t * 4, false);
    }
    for (let t = 16; t < 64; t++) {
      const s0 = ((W[t - 15] >>> 7) | (W[t - 15] << 25)) ^ ((W[t - 15] >>> 18) | (W[t - 15] << 14)) ^ (W[t - 15] >>> 3);
      const s1 = ((W[t - 2] >>> 17) | (W[t - 2] << 15)) ^ ((W[t - 2] >>> 19) | (W[t - 2] << 13)) ^ (W[t - 2] >>> 10);
      W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
    }

    let a = H0, b = H1, c = H2, d = H3, e = H4, f = H5, g = H6, h = H7;

    for (let t = 0; t < 64; t++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[t] + W[t]) | 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }

    H0 = (H0 + a) | 0;
    H1 = (H1 + b) | 0;
    H2 = (H2 + c) | 0;
    H3 = (H3 + d) | 0;
    H4 = (H4 + e) | 0;
    H5 = (H5 + f) | 0;
    H6 = (H6 + g) | 0;
    H7 = (H7 + h) | 0;
  }

  const result = new Uint8Array(32);
  const outView = new DataView(result.buffer);
  outView.setUint32(0, H0, false);
  outView.setUint32(4, H1, false);
  outView.setUint32(8, H2, false);
  outView.setUint32(12, H3, false);
  outView.setUint32(16, H4, false);
  outView.setUint32(20, H5, false);
  outView.setUint32(24, H6, false);
  outView.setUint32(28, H7, false);
  return result;
}

function randomBase64Url(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/u, "");
}

async function sha256Base64Url(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  if (typeof crypto !== "undefined" && crypto.subtle && typeof crypto.subtle.digest === "function") {
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    let binary = "";
    for (const byte of new Uint8Array(digest)) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/u, "");
  }
  const digest = sha256Fallback(bytes);
  let binary = "";
  for (const byte of digest) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/u, "");
}

function normalizeTokenSet(
  tokens: AccountCenterTokenSet,
  disableRefreshToken: boolean,
): AccountCenterTokenSet {
  if (!disableRefreshToken) return tokens;
  const sanitized = { ...tokens };
  delete sanitized.refreshToken;
  return sanitized;
}

function parseTokenResponse(
  body: OAuthTokenResponse,
  options: { disableRefreshToken: boolean; previousRefreshToken?: string },
): AccountCenterTokenSet {
  if (typeof body.access_token !== "string" || !body.access_token.trim()) {
    throw new Error("Casdoor returned an invalid access token response");
  }
  const expiresIn = typeof body.expires_in === "number" && Number.isFinite(body.expires_in)
    ? Math.max(0, body.expires_in)
    : 3600;
  const tokenSet: AccountCenterTokenSet = {
    accessToken: body.access_token,
    idToken: typeof body.id_token === "string" ? body.id_token : undefined,
    tokenType: typeof body.token_type === "string" ? body.token_type : "Bearer",
    expiresAt: Date.now() + expiresIn * 1000,
    scope: typeof body.scope === "string" ? body.scope : undefined,
  };
  if (!options.disableRefreshToken) {
    tokenSet.refreshToken =
      typeof body.refresh_token === "string" ? body.refresh_token : options.previousRefreshToken;
  }
  return tokenSet;
}

async function readTokenResponse(
  response: Response,
  options: { disableRefreshToken: boolean; previousRefreshToken?: string },
): Promise<AccountCenterTokenSet> {
  if (!response.ok) throw new Error("Casdoor token exchange failed");
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error("Casdoor returned an invalid token response");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("Casdoor returned an invalid token response");
  }
  return parseTokenResponse(body as OAuthTokenResponse, options);
}

function isExternalSessionResult(
  value: AccountCenterTokenSet | AccountCenterExternalSessionMode,
): value is AccountCenterExternalSessionMode {
  return "mode" in value && value.mode === "external";
}

export class AccountCenterOAuthClient {
  private readonly pendingKey: string;
  private callbackPromise: Promise<HandleCallbackResult> | null = null;
  private loginPromise: Promise<never> | null = null;
  private refreshPromise: Promise<string> | null = null;
  private lastCallbackRedirectTo: string | undefined;

  constructor(
    private readonly config: AccountCenterCasdoorConfig,
    private readonly resourceUri: string | undefined,
    private readonly store: AccountCenterAuthStore,
    storageKey: string,
    private readonly options?: AccountCenterOAuthClientOptions,
  ) {
    this.pendingKey = `${storageKey}:pkce`;
  }

  private isRefreshDisabled(): boolean {
    return isRefreshTokenDisabled(this.config);
  }

  getCallbackErrorUrl(afterLogoutPath = "/login"): string {
    const base = sanitizeSameOriginRedirect(afterLogoutPath, { allowLoginPath: true }) ?? "/login";
    const url = new URL(base, "http://localhost");
    url.searchParams.set("error", "oauth_callback_failed");
    const safeRedirect = sanitizeSameOriginRedirect(this.lastCallbackRedirectTo);
    if (safeRedirect && safeRedirect !== "/") {
      url.searchParams.set("redirect", safeRedirect);
    }
    return `${url.pathname}${url.search}${url.hash}`;
  }

  login(redirectTo = "/"): Promise<never> {
    if (!this.loginPromise) {
      this.loginPromise = this.startLogin(redirectTo).catch((error) => {
        this.loginPromise = null;
        throw error;
      });
    }
    return this.loginPromise;
  }

  private async startLogin(redirectTo: string): Promise<never> {
    if (typeof window === "undefined") throw new Error("Login requires a browser environment");
    const verifier = randomBase64Url(64);
    const state = randomBase64Url(32);
    const challenge = await sha256Base64Url(verifier);
    const organization = this.config.organization?.trim() || undefined;
    const pending: PendingAuthorization = {
      state,
      verifier,
      redirectTo: sanitizeSameOriginRedirect(redirectTo) ?? "/",
      ...(organization ? { organization } : {}),
      createdAt: Date.now(),
    };
    window.sessionStorage.setItem(this.pendingKey, JSON.stringify(pending));

    const authorizeUrl = new URL(this.config.authorizationEndpoint);
    const clientId = organization ? `${this.config.clientId}-org-${organization}` : this.config.clientId;
    authorizeUrl.searchParams.set("client_id", clientId);
    const resourceUri = this.resourceUri?.trim();
    if (resourceUri) authorizeUrl.searchParams.set("resource", resourceUri);
    authorizeUrl.searchParams.set("response_type", "code");
    authorizeUrl.searchParams.set("redirect_uri", this.config.redirectUri);
    authorizeUrl.searchParams.set("scope", (this.config.scopes ?? ["openid", "profile", "email"]).join(" "));
    authorizeUrl.searchParams.set("state", state);
    authorizeUrl.searchParams.set("code_challenge", challenge);
    authorizeUrl.searchParams.set("code_challenge_method", "S256");
    window.location.assign(authorizeUrl.toString());
    return await new Promise<never>(() => undefined);
  }

  handleCallback(): Promise<boolean> {
    return this.handleCallbackWithResult({ autoRedirect: true }).then((result) => result.handled);
  }

  async handleCallbackWithResult(
    options?: { autoRedirect?: boolean },
  ): Promise<HandleCallbackResult> {
    const autoRedirect = options?.autoRedirect ?? true;
    if (!this.callbackPromise) {
      this.callbackPromise = this.processCallback();
    }
    const result = await this.callbackPromise;
    if (result.handled && autoRedirect && typeof window !== "undefined") {
      window.location.replace(result.redirectTo);
    }
    return result;
  }

  private async processCallback(): Promise<HandleCallbackResult> {
    if (typeof window === "undefined") {
      return { handled: false, redirectTo: "/" };
    }
    this.lastCallbackRedirectTo = undefined;
    const callback = new URL(this.config.redirectUri);
    if (window.location.origin !== callback.origin || window.location.pathname !== callback.pathname) {
      return { handled: false, redirectTo: "/" };
    }

    const current = new URL(window.location.href);
    const code = current.searchParams.get("code");
    const returnedState = current.searchParams.get("state");
    if (!code || !returnedState) {
      return { handled: false, redirectTo: "/" };
    }

    const rawPending = window.sessionStorage.getItem(this.pendingKey);
    window.sessionStorage.removeItem(this.pendingKey);
    if (!rawPending) throw new Error("Missing OAuth login state");

    let pending: PendingAuthorization;
    try {
      pending = JSON.parse(rawPending) as PendingAuthorization;
    } catch {
      throw new Error("Invalid OAuth login state");
    }
    this.lastCallbackRedirectTo = sanitizeSameOriginRedirect(pending.redirectTo);
    if (
      pending.state !== returnedState
      || typeof pending.verifier !== "string"
      || Date.now() - pending.createdAt > PENDING_TTL
    ) {
      throw new Error("Invalid or expired OAuth login state");
    }

    const pendingOrganization =
      typeof pending.organization === "string" && pending.organization.trim()
        ? pending.organization.trim()
        : undefined;
    const expectedOrganization =
      this.config.expectedOrganization?.trim()
      || pendingOrganization
      || this.config.organization?.trim()
      || undefined;

    this.store.getState().setStatus("authenticating");
    try {
      const sessionBridge = this.options?.getSessionBridge?.();
      let tokens: AccountCenterTokenSet;

      if (sessionBridge?.exchangeCode) {
        const exchanged = await sessionBridge.exchangeCode({
          code,
          codeVerifier: pending.verifier,
          redirectUri: this.config.redirectUri,
          organization: pendingOrganization,
          state: returnedState,
        });
        if (isExternalSessionResult(exchanged)) {
          this.store.getState().setExternalAuthenticated();
          await this.store.flushPersistence();
          const target = sanitizeSameOriginRedirect(pending.redirectTo) ?? "/";
          this.lastCallbackRedirectTo = undefined;
          return { handled: true, redirectTo: target, organization: pendingOrganization };
        }
        tokens = normalizeTokenSet(exchanged, this.isRefreshDisabled());
      } else {
        const tokenEndpoint = this.config.tokenEndpoint;
        if (!tokenEndpoint) throw new Error("OAuth tokenEndpoint is required");
        const form = new URLSearchParams({
          grant_type: "authorization_code",
          client_id: this.config.clientId,
          code,
          redirect_uri: this.config.redirectUri,
          code_verifier: pending.verifier,
        });
        const resourceUri = this.resourceUri?.trim();
        if (resourceUri) form.set("resource", resourceUri);
        const response = await fetch(tokenEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
          body: form,
          credentials: "same-origin",
          cache: "no-store",
        });
        tokens = await readTokenResponse(response, {
          disableRefreshToken: this.isRefreshDisabled(),
        });
      }

      const claims = extractTokenClaims(tokens);
      if (expectedOrganization && claims?.owner !== expectedOrganization) {
        this.store.getState().clearTokens();
        throw new AccountCenterError({
          code: "TENANT_MISMATCH",
          message: "登录账号不属于当前组织",
          retryable: false,
        });
      }

      const validateTokenClaims =
        this.options?.getValidateTokenClaims?.() ?? this.config.validateTokenClaims;
      if (validateTokenClaims) {
        await validateTokenClaims(claims ?? {}, { expectedOrganization });
      }

      this.store.getState().setTokens(tokens);
      await this.store.flushPersistence();
      const target = sanitizeSameOriginRedirect(pending.redirectTo) ?? "/";
      this.lastCallbackRedirectTo = undefined;
      return { handled: true, redirectTo: target, organization: pendingOrganization };
    } catch (error) {
      this.store.getState().clearTokens();
      await this.store.flushPersistence();
      throw error;
    }
  }

  async getAccessToken(): Promise<string> {
    const tokens = this.store.getState().tokens;
    if (!tokens) throw new Error("Authentication required");
    if (tokens.expiresAt - 30_000 > Date.now()) return tokens.accessToken;
    if (this.isRefreshDisabled() || !tokens.refreshToken) {
      this.store.getState().clearTokens();
      throw new Error("Authentication expired");
    }
    if (!this.refreshPromise) {
      this.refreshPromise = this.refresh(tokens.refreshToken, tokens).finally(() => {
        this.refreshPromise = null;
      });
    }
    return this.refreshPromise;
  }

  clear(): void {
    if (typeof window !== "undefined") window.sessionStorage.removeItem(this.pendingKey);
    this.store.getState().clearTokens();
  }

  private async refresh(
    refreshToken: string,
    previousTokens: AccountCenterTokenSet,
  ): Promise<string> {
    if (this.isRefreshDisabled()) {
      this.store.getState().clearTokens();
      throw new Error("Authentication expired");
    }
    const tokenEndpoint = this.config.tokenEndpoint;
    if (!tokenEndpoint) throw new Error("OAuth tokenEndpoint is required");
    const form = new URLSearchParams({
      grant_type: "refresh_token",
      client_id: this.config.clientId,
      refresh_token: refreshToken,
    });
    const resourceUri = this.resourceUri?.trim();
    if (resourceUri) form.set("resource", resourceUri);
    try {
      const response = await fetch(tokenEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
        body: form,
        credentials: "same-origin",
        cache: "no-store",
      });
      const tokens = await readTokenResponse(response, {
        disableRefreshToken: false,
        previousRefreshToken: refreshToken,
      });

      const oldClaims = extractTokenClaims(previousTokens);
      const newClaims = extractTokenClaims(tokens);
      const oldSub = typeof oldClaims?.sub === "string" ? oldClaims.sub : "";
      const newSub = typeof newClaims?.sub === "string" ? newClaims.sub : "";
      const oldOwner = typeof oldClaims?.owner === "string" ? oldClaims.owner : "";
      const newOwner = typeof newClaims?.owner === "string" ? newClaims.owner : "";
      const expectedOrg =
        (this.config.expectedOrganization ?? this.config.organization)?.trim() || undefined;

      if (
        !oldSub
        || !newSub
        || !oldOwner
        || !newOwner
        || oldSub !== newSub
        || oldOwner !== newOwner
        || (expectedOrg && newOwner !== expectedOrg)
      ) {
        this.store.getState().clearTokens();
        throw new AccountCenterError({
          code: "TENANT_MISMATCH",
          message: "刷新令牌返回了不匹配的账号或组织",
          retryable: false,
        });
      }

      this.store.getState().setTokens(tokens);
      return tokens.accessToken;
    } catch (error) {
      this.store.getState().clearTokens();
      throw error;
    }
  }
}
