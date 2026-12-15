"use client";

/**
 * @innerfire/auth-center-react — public headless API surface.
 *
 * UI components are distributed separately as UnoCSS / Tailwind compatible
 * shadcn/jolio registry blocks under `registry/account-center/`.
 */

// ─── Types ──────────────────────────────────────────────────────
export type {
  AccountProfile,
  PasswordChangePayload,
  PasswordChangeResult,
  ProfilePatchPayload,
  AccountCenterAdapter,
  AccountCenterProps,
} from "./types";

// ─── Auth scope (GENAIWDE-7) ──────────────────────────────────
export type { AccountCenterAuthScope } from "./auth-scope";
export { createAccountCenterAuthScope } from "./auth-scope";

// ─── Error (GENAIWDE-7) ───────────────────────────────────────
export { AccountCenterError, isAccountCenterError } from "./error";

// ─── Built-in Zero-Dependency UI Components ─────────────────────
export { AccountCenter, AvatarImage } from "./components";
export type { AvatarImageProps } from "./components";

// ─── SPA Auth & Provider ────────────────────────────────────────
export {
  AccountCenterProvider,
  AccountCenterCallback,
  useAccountCenterAuth,
  useOptionalAccountCenterAuth,
  useAccountCenterAdapter,
  useOptionalAccountCenterAdapter,
  createDirectGatewayAdapter,
  sanitizeSameOriginRedirect,
  validateAccountCenterSpaConfig,
  resolveTokenEndpoint,
  isRefreshTokenDisabled,
  resolveStorageKey,
  decodeJwtPayload,
} from "./spa";
export type {
  AccountCenterProviderProps,
  AccountCenterCallbackProps,
  SanitizeRedirectOptions,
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
  DirectGatewayAdapterOptions,
} from "./spa";

// ─── Adapter ────────────────────────────────────────────────────
export { createDefaultAdapter } from "./adapters";
export type { DefaultAdapterOptions } from "./adapters";

// ─── Gateway Profile (GENAIWDE-5) ──────────────────────────────
// Public: safe combined entry + result/error types.
// Raw decoder, raw mapper, and CapabilityMetadata are intentionally
// not exported — callers must use `decodeGatewayProfile`.
export type { GatewayProfilePatch } from "./gateway-profile";
export {
  GatewayProfileError,
  decodeGatewayProfile,
} from "./gateway-profile";

// ─── Gateway Profile Adapter (GENAIWDE-6) ──────────────────────
// Public: factory + error class + options type.
// Raw decoder/mapper are intentionally not exported.
export {
  createGatewayProfileAdapter,
  GatewayProfileAdapterError,
} from "./adapters/gateway-profile-adapter";
export type { GatewayProfileAdapterOptions } from "./adapters/gateway-profile-adapter";

// ─── Headless Hooks ─────────────────────────────────────────────
export {
  useProfile,
  useCapabilities,
  usePatchProfile,
  useUploadAvatar,
  useChangePassword,
  useLogout,
  useIsMobile,
  useFocusTrap,
  useResolvedAccountCenterAdapter,
  useAccountCenterMenuState,
  useEditProfileForm,
  useChangePasswordForm,
  useAvatarCropper,
  getProfileKey,
  shouldRetryProfileQuery,
  cancelAllProfileQueries,
  removeAllProfileCache,
} from "./hooks";
export type {
  UseAccountCenterMenuStateOptions,
  UseEditProfileFormOptions,
  UseChangePasswordFormOptions,
  UseAvatarCropperOptions,
  AvatarCropRect,
} from "./hooks";

// ─── Utils ──────────────────────────────────────────────────────
export {
  validateNickname,
  validateProfileForm,
  validatePasswordChange,
  validateAvatarFile,
  blobToDataUrl,
  cropSquare,
  AVATAR_PLACEHOLDER,
} from "./utils";
export type { ProfileFormValues } from "./utils";
