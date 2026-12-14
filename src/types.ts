/**
 * @innerfire/auth-center-react — public types & adapter interface.
 *
 * The package is headless and framework-agnostic: all network & auth
 * behaviour is encapsulated in adapters and SPA primitives, while UI
 * components are distributed as unstyled/token-driven source via shadcn Registry.
 *
 * BFF envelope:
 *   Success → { data: T }
 *   Error   → { error: { code, message, retryable } }
 */

// ─── BFF Envelope ───────────────────────────────────────────────────
export interface ApiEnvelopeSuccess<T> {
  data: T;
}

export interface ApiEnvelopeError {
  error: { code: string; message: string; retryable: boolean };
}

export type ApiEnvelope<T> = ApiEnvelopeSuccess<T> | ApiEnvelopeError;

// ─── Profile ────────────────────────────────────────────────────────
export interface AccountProfile {
  /** Casdoor subject / user-id (optional for Gateway profile compatibility) */
  subject?: string;
  /** Read-only login name from the Gateway profile DTO. */
  username?: string;
  /** Display nickname; maps to Gateway displayName. */
  nickname: string | null;
  /** Editable first name. */
  firstName?: string;
  /** Editable last name. */
  lastName?: string;
  /** Editable biography. */
  bio?: string;
  /** Editable email address. */
  email?: string;
  /** Editable phone number. */
  phone?: string;
  /** Read-only organization identifier. */
  organization?: string;
  /** Absolute avatar URL — null when unset */
  avatarUrl: string | null;
  /** Capability flags from server */
  capabilities: {
    avatarUpload: boolean;
    passwordChange: boolean;
  };
  /** Reasons the UI should hide certain features */
  degradedReasons: string[];
}

// ─── Password change request ────────────────────────────────────────
export interface PasswordChangePayload {
  oldPassword: string;
  newPassword: string;
}

export interface PasswordChangeResult {
  ok: boolean;
  /** When true the caller MUST clear local auth state & redirect to login */
  reauthRequired?: boolean;
  message?: string;
}

// ─── Profile patch request ──────────────────────────────────────────
export interface ProfilePatchPayload {
  nickname?: string;
  firstName?: string;
  lastName?: string;
  bio?: string;
  email?: string;
  phone?: string;
}

// ─── Logout result ──────────────────────────────────────────────────
export interface LogoutResult {
  logoutUrl: string;
}

// ─── Auth scope (GENAIWDE-7) ────────────────────────────────────────
import type { AccountCenterAuthScope } from "./auth-scope";

// ─── Adapter contract ───────────────────────────────────────────────
export interface AccountCenterAdapter {
  /** Read the authenticated user's profile. */
  getProfile(): Promise<AccountProfile>;

  /**
   * Optional lifecycle hook: return the current auth scope.
   * Used by hooks to key profile queries by auth state.
   * When omitted, hooks use a default internal scope.
   */
  getProfileAuthScope?: () => AccountCenterAuthScope;

  /**
   * Capability marker: true when the adapter has an explicit,
   * externally-provided auth scope that the host controls.
   *
   * When present and true, the profile query uses staleTime=5min.
   * When absent or false, staleTime=0 to avoid stale static cache.
   */
  readonly hasExplicitAuthScope?: boolean;

  /** Apply an allowed partial profile update. */
  patchProfile(payload: ProfilePatchPayload): Promise<AccountProfile>;

  /** Upload a JPEG/PNG avatar. */
  uploadAvatar(blob: Blob): Promise<{ avatarUrl: string }>;

  /** Change the current user's password. */
  changePassword(payload: PasswordChangePayload): Promise<PasswordChangeResult>;

  /** End the account session and return the browser logout destination. */
  logout(): Promise<LogoutResult>;
}

// ─── Component & controller props (public surface) ──────────────────
export interface AccountCenterProps {
  /** Optional accent hex color; defaults to host `--primary` CSS variable. */
  themeColor?: string;
  /** Diameter of the trigger avatar in px (24–96, default 32). */
  avatarSize?: number;
  /** Injected adapter. When omitted the controller uses AccountCenterProvider or default adapter. */
  adapter?: AccountCenterAdapter;

  /**
   * Optional opaque auth scope for the default adapter.
   *
   * When provided AND no `adapter` prop is given, the built-in default
   * adapter uses this scope for cache keying and auth-aware behaviour.
   * Must be created via `createAccountCenterAuthScope()` — raw strings,
   * tokens, subjects, or plain objects are NOT accepted.
   */
  authScope?: AccountCenterAuthScope;

  /** Optional notification callback wired to host toast/message system. */
  onNotify?: (notice: { type: "success" | "error"; message: string }) => void;

  /** Optional CSS class applied to the root wrapper. */
  className?: string;
}
