import { useCallback, useEffect, useRef, useState } from "react";
import { isAccountCenterError } from "../error";
import { useOptionalAccountCenterAuth } from "../spa/provider";
import type { AccountCenterAdapter } from "../types";
import { validatePasswordChange } from "../utils";
import { useChangePassword } from "./use-account";

export interface UseChangePasswordFormOptions {
  adapter: AccountCenterAdapter;
  open: boolean;
  onSuccess?: (message: string) => void;
  onError?: (message: string, error: unknown) => void;
}

/**
 * Headless state & submission controller for changing the current user's password.
 */
export function useChangePasswordForm({
  adapter,
  open,
  onSuccess,
  onError,
}: UseChangePasswordFormOptions) {
  const providerAuth = useOptionalAccountCenterAuth();
  const changePassword = useChangePassword(adapter);
  const submitLockRef = useRef(false);

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setOldPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setError(null);
  }, [open]);

  const updateOldPassword = useCallback((value: string) => {
    setOldPassword(value);
    setError(null);
  }, []);

  const updateNewPassword = useCallback((value: string) => {
    setNewPassword(value);
    setError(null);
  }, []);

  const updateConfirmPassword = useCallback((value: string) => {
    setConfirmPassword(value);
    setError(null);
  }, []);

  const submit = useCallback(async (): Promise<boolean> => {
    if (submitLockRef.current) return false;
    const validationError = validatePasswordChange(
      oldPassword,
      newPassword,
      confirmPassword,
    );
    if (validationError) {
      setError(validationError);
      return false;
    }

    setError(null);
    submitLockRef.current = true;
    try {
      const result = await changePassword.mutateAsync({
        oldPassword,
        newPassword,
      });
      if (result.ok) {
        onSuccess?.("密码已修改，请重新登录");
        if (result.reauthRequired !== false) {
          if (providerAuth) {
            await providerAuth.logout();
          } else {
            const logoutResult = await adapter.logout();
            if (logoutResult.logoutUrl && typeof window !== "undefined") {
              window.location.href = logoutResult.logoutUrl;
            }
          }
        }
        return true;
      }
      return false;
    } catch (submitError: unknown) {
      const message =
        isAccountCenterError(submitError) && (submitError.status === 502 || submitError.status === 504)
          ? "密码修改结果暂时无法确认，请使用新密码尝试重新登录，且不要自动重试"
          : submitError instanceof Error
            ? submitError.message
            : "修改失败，请重试";
      setError(message);
      onError?.(message, submitError);
      return false;
    } finally {
      submitLockRef.current = false;
    }
  }, [
    adapter,
    changePassword,
    confirmPassword,
    newPassword,
    oldPassword,
    onError,
    onSuccess,
    providerAuth,
  ]);

  return {
    oldPassword,
    newPassword,
    confirmPassword,
    setOldPassword: updateOldPassword,
    setNewPassword: updateNewPassword,
    setConfirmPassword: updateConfirmPassword,
    error,
    isSubmitting: changePassword.isPending,
    submit,
  };
}
