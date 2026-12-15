import { createAccountCenterAuthScope, type AccountCenterAuthScope } from "../auth-scope";
import { AccountCenterError } from "../error";
import { decodeGatewayProfile, type GatewayProfilePatch } from "../gateway-profile";
import { sanitizeSameOriginRedirect } from "./redirect";
import type {
  AccountCenterAdapter,
  AccountProfile,
  LogoutResult,
  PasswordChangePayload,
  ProfilePatchPayload,
} from "../types";

type LogoutReason = "logout" | "unauthorized";

interface DirectGatewayAdapterOptions {
  baseUrl: string;
  getAccessToken(): Promise<string | undefined>;
  clearTokens(): void;
  getAuthScope?: () => AccountCenterAuthScope;
  capabilities?: AccountProfile["capabilities"];
  degradedReasons?: string[];
  /** Trusted Casdoor public origin used to construct front-channel logout. */
  casdoorOrigin: string;
  /** Application-owned Casdoor logout path segments. */
  casdoorApplicationOwner: string;
  casdoorApplicationName: string;
  /** Same-origin route that Casdoor returns to after a successful logout. */
  afterLogoutPath?: string;
  /** Fetch credentials policy for Gateway requests (defaults to `"omit"`). */
  credentials?: RequestCredentials;
  /** Allow sending Gateway requests without a local Bearer token (for external cookie sessions). */
  allowMissingAccessToken?: boolean;
}

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/u, "")}/${path.replace(/^\/+/, "")}`;
}

function profileFromGateway(
  body: unknown,
  capabilities: AccountProfile["capabilities"],
  degradedReasons: string[],
): AccountProfile {
  const patch: GatewayProfilePatch = decodeGatewayProfile(body);
  return {
    username: patch.username,
    nickname: patch.nickname,
    firstName: patch.firstName,
    lastName: patch.lastName,
    bio: patch.bio,
    avatarUrl: patch.avatarUrl,
    email: patch.email,
    phone: patch.phone,
    organization: patch.organization,
    capabilities,
    degradedReasons,
  };
}

function errorCodeForStatus(status: number): string {
  if (status === 401) return "UNAUTHORIZED";
  if (status === 403) return "FORBIDDEN";
  if (status === 404) return "NOT_FOUND";
  if (status === 413) return "PAYLOAD_TOO_LARGE";
  if (status === 415) return "UNSUPPORTED_MEDIA_TYPE";
  if (status === 422) return "FAILED_PRECONDITION";
  if (status === 429) return "RATE_LIMITED";
  if (status >= 500) return "UPSTREAM_ERROR";
  return "INVALID_REQUEST";
}

export function buildCasdoorLogoutUrl(
  casdoorOrigin: string,
  applicationOwner: string,
  applicationName: string,
  afterLogoutPath: string,
  reason: LogoutReason = "logout",
  redirectTo?: string,
): string {
  if (typeof window === "undefined") {
    throw new AccountCenterError({ code: "BROWSER_REQUIRED", message: "退出操作需要浏览器环境", retryable: false });
  }
  const logoutUrl = new URL(
    `/cas/${encodeURIComponent(applicationOwner)}/${encodeURIComponent(applicationName)}/logout`,
    casdoorOrigin,
  );
  const servicePath = sanitizeSameOriginRedirect(afterLogoutPath, { allowLoginPath: true }) ?? "/login";
  const serviceUrl = new URL(servicePath, window.location.origin);
  serviceUrl.searchParams.set("reason", reason);
  serviceUrl.searchParams.set("auto", "0");
  const safeRedirect = sanitizeSameOriginRedirect(redirectTo);
  if (safeRedirect && safeRedirect !== "/") {
    serviceUrl.searchParams.set("redirect", safeRedirect);
  }
  logoutUrl.searchParams.set("service", serviceUrl.toString());
  return logoutUrl.toString();
}

function buildGatewayLogoutUrl(
  body: unknown,
  casdoorOrigin: string,
  afterLogoutPath: string,
  reason: LogoutReason,
  redirectTo?: string,
): string | undefined {
  const redirectUrl = (body as { redirectUrl?: unknown } | null)?.redirectUrl;
  if (typeof redirectUrl !== "string") return undefined;

  let logoutUrl: URL;
  try {
    logoutUrl = new URL(redirectUrl);
  } catch {
    return undefined;
  }
  if (
    logoutUrl.origin !== casdoorOrigin
    || logoutUrl.search !== ""
    || logoutUrl.hash !== ""
    || !/^\/cas\/[^/?#]+\/[^/?#]+\/logout$/u.test(logoutUrl.pathname)
    || /%2f|%5c/iu.test(logoutUrl.pathname)
  ) {
    return undefined;
  }

  const servicePath = sanitizeSameOriginRedirect(afterLogoutPath, { allowLoginPath: true }) ?? "/login";
  const serviceUrl = new URL(servicePath, window.location.origin);
  serviceUrl.searchParams.set("reason", reason);
  serviceUrl.searchParams.set("auto", "0");
  const safeRedirect = sanitizeSameOriginRedirect(redirectTo);
  if (safeRedirect && safeRedirect !== "/") {
    serviceUrl.searchParams.set("redirect", safeRedirect);
  }
  logoutUrl.searchParams.set("service", serviceUrl.toString());
  return logoutUrl.toString();
}

async function gatewayError(response: Response): Promise<AccountCenterError> {
  let upstreamCode: string | undefined;
  try {
    const body = await response.json() as { code?: unknown };
    if (typeof body.code === "string" && /^[A-Z][A-Z0-9_]{1,63}$/u.test(body.code)) {
      upstreamCode = body.code;
    }
  } catch {
    // Fixed client messages intentionally do not expose an upstream body.
  }
  const code = upstreamCode ?? errorCodeForStatus(response.status);
  const uncertainPasswordResult = response.status === 502 || response.status === 504;
  let message = "账户服务请求失败";
  if (uncertainPasswordResult) {
    message = "请求结果不确定，请勿自动重试";
  } else if (response.status === 413) {
    message = "上传文件超出服务端允许的大小上限";
  } else if (response.status === 415) {
    message = "不支持的文件格式，请上传 JPG 或 PNG 图片";
  } else if (response.status === 503) {
    message = "账户服务暂时不可用，请稍后重试";
  }
  return new AccountCenterError({
    code,
    message,
    retryable: !uncertainPasswordResult && (response.status === 429 || response.status === 503),
    status: response.status,
  });
}

export function createDirectGatewayAdapter(options: DirectGatewayAdapterOptions): AccountCenterAdapter & {
  logout(reason?: LogoutReason, redirectTo?: string): Promise<LogoutResult>;
} {
  const capabilities = Object.freeze({
    avatarUpload: options.capabilities?.avatarUpload ?? true,
    passwordChange: options.capabilities?.passwordChange ?? true,
  });
  const degradedReasons = Object.freeze([...(options.degradedReasons ?? [])]);
  const fallbackScope = createAccountCenterAuthScope();
  const credentials = options.credentials ?? "omit";
  const allowMissingByPolicy =
    Boolean(options.allowMissingAccessToken) || credentials !== "omit";

  async function request(
    path: string,
    init: RequestInit,
    notifyUnauthorized = true,
    allowMissingToken = false,
  ): Promise<Response> {
    let accessToken: string | undefined;
    try {
      accessToken = await options.getAccessToken();
    } catch (error) {
      const canSkipMissingToken =
        allowMissingToken
        || (allowMissingByPolicy
          && error instanceof Error
          && error.message === "Authentication required");
      if (!canSkipMissingToken) throw error;
    }
    let response: Response;
    try {
      response = await fetch(joinUrl(options.baseUrl, path), {
        ...init,
        headers: {
          Accept: "application/json",
          ...init.headers,
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        credentials,
        cache: "no-store",
      });
    } catch {
      throw new AccountCenterError({ code: "NETWORK", message: "账户服务网络请求失败", retryable: true });
    }
    if (response.status === 401 && notifyUnauthorized) {
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("auth:unauthorized"));
      options.clearTokens();
    }
    if (!response.ok) throw await gatewayError(response);
    return response;
  }

  async function readProfile(response: Response): Promise<AccountProfile> {
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new AccountCenterError({ code: "INVALID_RESPONSE", message: "账户服务返回了无效资料", retryable: false });
    }
    try {
      return profileFromGateway(body, capabilities, [...degradedReasons]);
    } catch {
      throw new AccountCenterError({ code: "INVALID_RESPONSE", message: "账户服务返回了无效资料", retryable: false });
    }
  }

  return {
    getProfileAuthScope: () => options.getAuthScope?.() ?? fallbackScope,
    hasExplicitAuthScope: options.getAuthScope !== undefined,

    async getProfile() {
      return readProfile(await request("/v1/auth/profile", { method: "GET" }));
    },

    async patchProfile(payload: ProfilePatchPayload) {
      const gatewayPayload: Record<string, string> = {};
      if (payload.nickname !== undefined) gatewayPayload.displayName = payload.nickname;
      if (payload.firstName !== undefined) gatewayPayload.firstName = payload.firstName;
      if (payload.lastName !== undefined) gatewayPayload.lastName = payload.lastName;
      if (payload.bio !== undefined) gatewayPayload.bio = payload.bio;
      if (payload.email !== undefined) gatewayPayload.email = payload.email;
      if (payload.phone !== undefined) gatewayPayload.phone = payload.phone;
      return readProfile(await request("/v1/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(gatewayPayload),
      }));
    },

    async uploadAvatar(blob: Blob) {
      const formData = new FormData();
      formData.append("file", blob, blob.type === "image/png" ? "avatar.png" : "avatar.jpg");
      const profile = await readProfile(await request("/v1/auth/avatar", {
        method: "POST",
        body: formData,
      }));
      return { avatarUrl: profile.avatarUrl ?? "" };
    },

    async changePassword(payload: PasswordChangePayload) {
      const response = await request("/v1/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (response.status !== 204) {
        throw new AccountCenterError({ code: "INVALID_RESPONSE", message: "密码服务返回了无效响应", retryable: false });
      }
      return { ok: true, reauthRequired: true };
    },

    async logout(reason: LogoutReason = "logout", redirectTo?: string) {
      const fallbackLogoutUrl = buildCasdoorLogoutUrl(
        options.casdoorOrigin,
        options.casdoorApplicationOwner,
        options.casdoorApplicationName,
        options.afterLogoutPath ?? "/login",
        reason,
        redirectTo,
      );
      let logoutUrl = fallbackLogoutUrl;
      try {
        const response = await request("/v1/auth/logout", { method: "POST" }, false, true);
        const body = await response.json() as unknown;
        logoutUrl = buildGatewayLogoutUrl(
          body,
          options.casdoorOrigin,
          options.afterLogoutPath ?? "/login",
          reason,
          redirectTo,
        ) ?? fallbackLogoutUrl;
      } catch {
        // Missing tokens, invalid responses and upstream failures use the
        // application-owned front-channel fallback.
      } finally {
        // Local logout is an invariant and must never depend on go-zero.
        options.clearTokens();
      }
      return { logoutUrl };
    },
  };
}

export type { DirectGatewayAdapterOptions };
