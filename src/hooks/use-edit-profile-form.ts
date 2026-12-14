import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AccountCenterAdapter, AccountProfile, ProfilePatchPayload } from "../types";
import { validateProfileForm, type ProfileFormValues } from "../utils";
import { usePatchProfile, useProfile, useUploadAvatar } from "./use-account";

const EMPTY_FORM: ProfileFormValues = { nickname: "", email: "" };

function formFromProfile(profile: AccountProfile | undefined): ProfileFormValues {
  return {
    nickname: profile?.nickname ?? "",
    email: profile?.email ?? "",
  };
}

export interface UseEditProfileFormOptions {
  adapter: AccountCenterAdapter;
  open: boolean;
  onSuccess?: (message: string) => void;
  onError?: (message: string, error: unknown) => void;
}

/**
 * Headless state & submission controller for editing display name, email, and staged avatar.
 */
export function useEditProfileForm({
  adapter,
  open,
  onSuccess,
  onError,
}: UseEditProfileFormOptions) {
  const { data: profile, refetch } = useProfile(adapter);
  const patchProfile = usePatchProfile(adapter);
  const uploadAvatar = useUploadAvatar(adapter);
  const saveLockRef = useRef(false);

  const [form, setForm] = useState<ProfileFormValues>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);

  const pendingPreview = useMemo(
    () => (pendingBlob ? URL.createObjectURL(pendingBlob) : null),
    [pendingBlob],
  );

  useEffect(() => {
    return () => {
      if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    };
  }, [pendingPreview]);

  useEffect(() => {
    if (!open) return;
    setForm(formFromProfile(profile));
    setFormError(null);
    setPendingBlob(null);
  }, [open, profile]);

  const updateField = useCallback((field: keyof ProfileFormValues, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setFormError(null);
  }, []);

  const submit = useCallback(async (): Promise<boolean> => {
    if (saveLockRef.current) return false;
    const validationError = validateProfileForm(form);
    if (validationError) {
      setFormError(validationError);
      return false;
    }

    const normalized: ProfileFormValues = {
      nickname: form.nickname.normalize("NFC").trim(),
      email: form.email.trim(),
    };
    const original = formFromProfile(profile);
    const changedFields = (Object.keys(normalized) as Array<keyof ProfileFormValues>)
      .reduce<ProfilePatchPayload>((result, field) => {
        if (normalized[field] !== original[field]) result[field] = normalized[field];
        return result;
      }, {});

    saveLockRef.current = true;
    try {
      if (pendingBlob) await uploadAvatar.mutateAsync(pendingBlob);
      if (Object.keys(changedFields).length > 0) await patchProfile.mutateAsync(changedFields);
      onSuccess?.("资料已更新");
      return true;
    } catch (error: unknown) {
      await refetch();
      const message = error instanceof Error ? error.message : "更新失败，请重试";
      setFormError(message);
      onError?.(message, error);
      return false;
    } finally {
      saveLockRef.current = false;
    }
  }, [form, onError, onSuccess, patchProfile, pendingBlob, profile, refetch, uploadAvatar]);

  const original = useMemo(() => formFromProfile(profile), [profile]);
  const isDirty = useMemo(
    () =>
      pendingBlob !== null
      || form.nickname.normalize("NFC").trim() !== original.nickname
      || form.email.trim() !== original.email,
    [form.email, form.nickname, original.email, original.nickname, pendingBlob],
  );

  return {
    profile,
    form,
    formError,
    isDirty,
    updateField,
    pendingBlob,
    setPendingBlob,
    pendingPreview,
    isSaving: patchProfile.isPending || uploadAvatar.isPending,
    submit,
  };
}
