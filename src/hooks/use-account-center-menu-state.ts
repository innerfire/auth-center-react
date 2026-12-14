import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createDefaultAdapter } from "../adapters/default-adapter";
import type { AccountCenterAuthScope } from "../auth-scope";
import {
  useOptionalAccountCenterAdapter,
  useOptionalAccountCenterAuth,
} from "../spa/provider";
import type { AccountCenterAdapter } from "../types";
import { useLogout, useProfile } from "./use-account";
import { useFocusTrap } from "./use-focus-trap";
import { useIsMobile } from "./use-is-mobile";

export interface UseAccountCenterMenuStateOptions {
  /** Injected adapter; defaults to AccountCenterProvider adapter or createDefaultAdapter(). */
  adapter?: AccountCenterAdapter;
  /** Optional auth scope passed to default adapter when no adapter/provider exists. */
  authScope?: AccountCenterAuthScope;
}

/**
 * Resolve the effective `AccountCenterAdapter` from props, `AccountCenterProvider`,
 * or the built-in default BFF adapter.
 */
export function useResolvedAccountCenterAdapter(
  options?: UseAccountCenterMenuStateOptions,
): AccountCenterAdapter {
  const injectedAdapter = options?.adapter;
  const authScope = options?.authScope;
  const scopeForDefault = useMemo(
    () => (authScope ? { getAuthScope: () => authScope } : undefined),
    [authScope],
  );
  const defaultAdapter = useMemo(
    () => createDefaultAdapter(globalThis.fetch.bind(globalThis), scopeForDefault),
    [scopeForDefault],
  );
  const providerAdapter = useOptionalAccountCenterAdapter();
  return injectedAdapter ?? providerAdapter ?? defaultAdapter;
}

/**
 * Pure headless controller hook for the AccountCenter menu, dialogs, focus management,
 * responsive desktop/mobile state, and logout flow.
 */
export function useAccountCenterMenuState(
  options?: UseAccountCenterMenuStateOptions,
) {
  const adapter = useResolvedAccountCenterAdapter(options);
  const providerAuth = useOptionalAccountCenterAuth();
  const isMobile = useIsMobile();
  const {
    data: profile,
    isError: profileError,
    isLoading: profileLoading,
    refetch: refetchProfile,
  } = useProfile(adapter);
  const logoutMutation = useLogout(adapter);

  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const { containerRef, handleKeyDown } = useFocusTrap(menuOpen);

  const focusTrigger = useCallback(() => {
    if (typeof window === "undefined") return;
    window.setTimeout(() => triggerRef.current?.focus(), 0);
  }, []);

  const closeMenu = useCallback(
    (restoreFocus = true) => {
      setMenuOpen(false);
      if (restoreFocus) focusTrigger();
    },
    [focusTrigger],
  );

  useEffect(() => {
    if (!menuOpen || typeof window === "undefined") return;
    const focusTimer = window.setTimeout(() => {
      containerRef.current
        ?.querySelector<HTMLButtonElement>('[role="menuitem"]:not([disabled])')
        ?.focus();
    }, 0);
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenu();
    };
    const handleRouteChange = () => closeMenu();
    window.addEventListener("keydown", handleEscape);
    window.addEventListener("popstate", handleRouteChange);
    window.addEventListener("hashchange", handleRouteChange);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleEscape);
      window.removeEventListener("popstate", handleRouteChange);
      window.removeEventListener("hashchange", handleRouteChange);
    };
  }, [closeMenu, containerRef, menuOpen]);

  const openEdit = useCallback(() => {
    closeMenu(false);
    setEditOpen(true);
  }, [closeMenu]);

  const closeEdit = useCallback(() => {
    setEditOpen(false);
    focusTrigger();
  }, [focusTrigger]);

  const openPassword = useCallback(() => {
    closeMenu(false);
    setPasswordOpen(true);
  }, [closeMenu]);

  const closePassword = useCallback(() => {
    setPasswordOpen(false);
    focusTrigger();
  }, [focusTrigger]);

  const openLogoutConfirm = useCallback(() => {
    closeMenu(false);
    setLogoutConfirmOpen(true);
  }, [closeMenu]);

  const closeLogoutConfirm = useCallback(() => {
    setLogoutConfirmOpen(false);
    focusTrigger();
  }, [focusTrigger]);

  const confirmLogout = useCallback(async () => {
    if (providerAuth) {
      await providerAuth.logout();
      return;
    }
    const result = await logoutMutation.mutateAsync();
    if (result?.logoutUrl && typeof window !== "undefined") {
      window.location.href = result.logoutUrl;
    }
  }, [logoutMutation, providerAuth]);

  const handleMenuKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      handleKeyDown(event);
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;

      const items = Array.from(
        event.currentTarget.querySelectorAll<HTMLButtonElement>(
          '[role="menuitem"]:not([disabled])',
        ),
      );
      if (!items.length) return;
      event.preventDefault();
      const current = items.indexOf(document.activeElement as HTMLButtonElement);
      if (event.key === "Home") {
        items[0].focus();
        return;
      }
      if (event.key === "End") {
        items[items.length - 1].focus();
        return;
      }
      const delta = event.key === "ArrowDown" ? 1 : -1;
      items[(current + delta + items.length) % items.length].focus();
    },
    [handleKeyDown],
  );

  const summaryLabel =
    profile?.nickname?.trim() ||
    (profileError ? "未获取到用户信息" : "加载中…");
  const profileActionDisabled = profileLoading || profileError || !profile;

  return {
    adapter,
    isMobile,
    profile,
    profileLoading,
    profileError,
    refetchProfile,
    summaryLabel,
    profileActionDisabled,
    canUploadAvatar: profile?.capabilities?.avatarUpload === true,
    canChangePassword: profile?.capabilities?.passwordChange !== false,
    menuOpen,
    setMenuOpen,
    closeMenu,
    editOpen,
    setEditOpen,
    openEdit,
    closeEdit,
    passwordOpen,
    setPasswordOpen,
    openPassword,
    closePassword,
    logoutConfirmOpen,
    setLogoutConfirmOpen,
    openLogoutConfirm,
    closeLogoutConfirm,
    confirmLogout,
    isLoggingOut: logoutMutation.isPending,
    triggerRef,
    containerRef,
    handleMenuKeyDown,
  };
}
