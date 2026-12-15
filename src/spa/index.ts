"use client";

export {
  AccountCenterProvider,
  AccountCenterCallback,
  useAccountCenterAuth,
  useOptionalAccountCenterAuth,
  useAccountCenterAdapter,
  useOptionalAccountCenterAdapter,
} from "./provider";
export type {
  AccountCenterProviderProps,
  AccountCenterCallbackProps,
} from "./provider";
export { createDirectGatewayAdapter } from "./direct-gateway-adapter";
export type { DirectGatewayAdapterOptions } from "./direct-gateway-adapter";
export { sanitizeSameOriginRedirect } from "./redirect";
export type { SanitizeRedirectOptions } from "./redirect";
export {
  validateAccountCenterSpaConfig,
  resolveTokenEndpoint,
  isRefreshTokenDisabled,
  resolveStorageKey,
} from "./config";
export { decodeJwtPayload } from "./jwt";
export type {
  AccountCenterAuthApi,
  AccountCenterAuthStatus,
  AccountCenterCallbackResult,
  AccountCenterCasdoorConfig,
  AccountCenterExternalSessionMode,
  AccountCenterGatewayConfig,
  AccountCenterRouteConfig,
  AccountCenterSessionBridge,
  AccountCenterSessionExchangeInput,
  AccountCenterSpaConfig,
  AccountCenterTokenSet,
} from "./types";
