import type { AccountProfile } from "../types";

export interface AccountCenterTokenSet {
  accessToken: string;
  refreshToken?: string;
  idToken?: string;
  tokenType: string;
  expiresAt: number;
  scope?: string;
}

export interface AccountCenterCasdoorConfig {
  /** Public browser authorization endpoint, usually `${endpoint}/login/oauth/authorize`. */
  authorizationEndpoint: string;
  /** Explicitly allow a plain HTTP public authorization endpoint and redirectUri outside localhost. */
  allowInsecureHttp?: boolean;
  /** Optional same-origin token endpoint override; defaults to `${gateway.baseUrl}/v1/auth/oauth/token` (pass `""` only with `session.exchangeCode`). */
  tokenEndpoint?: string;
  /** Public OAuth client id. Never configure a client secret in a SPA. */
  clientId: string;
  /** Casdoor owner segment used by this application's front-channel logout. */
  applicationOwner: string;
  /** Casdoor application name used by this application's front-channel logout. */
  applicationName: string;
  /**
   * Sign-in organization for a per-organization application.
   * When set, the authorize client id becomes `{clientId}-org-{organization}`.
   * Omit it to keep the original client id unchanged.
   */
  organization?: string;
  /**
   * Disable storing and using `refresh_token` in the browser.
   * Defaults to `true` when `organization` is configured to prevent Casdoor
   * shared-application cross-tenant refresh privilege escalation; otherwise `false`.
   */
  disableRefreshToken?: boolean;
  /**
   * Expected Casdoor user `owner` claim on OAuth callback and refresh.
   * Defaults to `pending.organization ?? config.casdoor.organization`.
   */
  expectedOrganization?: string;
  /**
   * Optional claim validation hook executed before accepting tokens on OAuth callback.
   * Throwing or rejecting clears tokens and aborts login.
   */
  validateTokenClaims?: (
    claims: Record<string, unknown>,
    context: { expectedOrganization?: string },
  ) => void | Promise<void>;
  redirectUri: string;
  scopes?: string[];
}

export interface AccountCenterGatewayConfig {
  /** Same-origin rewrite prefix, for example `/gateway`. */
  baseUrl: string;
  /** Optional RFC 8707 resource URI. Omit it when Casdoor client audiences are used directly. */
  resourceUri?: string;
  /** Fetch credentials policy for Gateway requests (defaults to `"omit"`). */
  credentials?: RequestCredentials;
}

export interface AccountCenterRouteConfig {
  afterLogin?: string;
  afterLogout?: string;
}

export interface AccountCenterExternalSessionMode {
  mode: "external";
}

export interface AccountCenterSessionExchangeInput {
  code: string;
  codeVerifier: string;
  redirectUri: string;
  organization?: string;
  state: string;
}

export interface AccountCenterSessionBridge {
  /**
   * Optional host-supplied code exchange hook (e.g., BFF endpoint setting HttpOnly cookies).
   * Return either a token set for built-in SPA mode or `{ mode: "external" }` when the host owns cookies.
   */
  exchangeCode?: (
    input: AccountCenterSessionExchangeInput,
  ) => Promise<AccountCenterTokenSet | AccountCenterExternalSessionMode>;
  /** Optional probe to resolve authenticated state for external cookie sessions on page load. */
  resolveExternalStatus?: () => Promise<"authenticated" | "unauthenticated">;
  /** Optional hook called on logout or 401 exit to clear external host/BFF cookies. */
  clearExternalSession?: () => Promise<void>;
}

export interface AccountCenterSpaConfig {
  casdoor: AccountCenterCasdoorConfig;
  gateway: AccountCenterGatewayConfig;
  routes?: AccountCenterRouteConfig;
  storageKey?: string;
  capabilities?: AccountProfile["capabilities"];
  degradedReasons?: string[];
  /** Optional non-intrusive session bridge for hosts that later adopt BFF/HttpOnly cookies. */
  session?: AccountCenterSessionBridge;
}

export type AccountCenterAuthStatus =
  | "hydrating"
  | "unauthenticated"
  | "authenticating"
  | "authenticated";

export interface AccountCenterCallbackResult {
  redirectTo: string;
  organization?: string;
}

export interface AccountCenterAuthApi {
  status: AccountCenterAuthStatus;
  login(redirectTo?: string): Promise<never>;
  logout(): Promise<void>;
  getAccessToken(): Promise<string>;
  handleCallback(): Promise<boolean>;
}
