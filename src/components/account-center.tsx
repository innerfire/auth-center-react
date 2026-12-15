import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useAccountCenterMenuState } from "../hooks/use-account-center-menu-state";
import { useAvatarCropper } from "../hooks/use-avatar-cropper";
import { useChangePasswordForm } from "../hooks/use-change-password-form";
import { useEditProfileForm } from "../hooks/use-edit-profile-form";
import type { AccountCenterAdapter, AccountCenterProps } from "../types";
import { AvatarImage } from "./avatar-image";
import {
  CameraIcon,
  CheckIcon,
  EditIcon,
  LockIcon,
  LogoutIcon,
  RefreshIcon,
  UploadIcon,
} from "./icons";
import {
  ActionButton,
  isKeyboardFocus,
  ModalShell,
  PasswordInput,
  TextInput,
  ToastBanner,
  type ToastNotice,
} from "./primitives";
import {
  clampAvatarSize,
  RADII,
  resolveAccentColor,
  SHADOWS,
  TOKENS,
} from "./theme";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * Built-in zero-dependency AccountCenter UI.
 * Works out of the box with a single `<AccountCenter />` import, and automatically
 * adapts to host UnoCSS / Tailwind / Jolio semantic CSS variables and dark mode.
 */
export function AccountCenter({
  themeColor,
  avatarSize = 32,
  adapter: injectedAdapter,
  authScope,
  onNotify,
  className,
}: AccountCenterProps) {
  const safeAvatarSize = clampAvatarSize(avatarSize);
  const accentColor = resolveAccentColor(themeColor);
  const [fallbackNotice, setFallbackNotice] = useState<ToastNotice | null>(null);
  const [triggerHovered, setTriggerHovered] = useState(false);
  const [triggerKeyboardFocused, setTriggerKeyboardFocused] = useState(false);
  const noticeTimerRef = useRef<number | null>(null);

  const notify = useCallback(
    (notice: ToastNotice) => {
      if (onNotify) {
        onNotify(notice);
        return;
      }
      setFallbackNotice(notice);
      if (typeof window !== "undefined") {
        if (noticeTimerRef.current !== null) {
          window.clearTimeout(noticeTimerRef.current);
        }
        noticeTimerRef.current = window.setTimeout(() => {
          setFallbackNotice(null);
        }, 3000);
      }
    },
    [onNotify],
  );

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const {
    adapter,
    isMobile,
    profile,
    profileError,
    refetchProfile,
    summaryLabel,
    profileActionDisabled,
    canUploadAvatar,
    canChangePassword,
    menuOpen,
    setMenuOpen,
    closeMenu,
    editOpen,
    openEdit,
    closeEdit,
    passwordOpen,
    openPassword,
    closePassword,
    logoutConfirmOpen,
    openLogoutConfirm,
    closeLogoutConfirm,
    confirmLogout,
    isLoggingOut,
    triggerRef,
    containerRef,
    handleMenuKeyDown,
  } = useAccountCenterMenuState({ adapter: injectedAdapter, authScope });

  const popoverRef = useRef<HTMLDivElement>(null);

  const updatePopoverPosition = useCallback(() => {
    const trigger = triggerRef.current;
    const popover = popoverRef.current;
    if (!trigger || !popover || typeof window === "undefined") return;
    const rect = trigger.getBoundingClientRect();
    popover.style.top = `${Math.round(rect.bottom + 8)}px`;
    popover.style.right = `${Math.max(8, Math.round(window.innerWidth - rect.right))}px`;
  }, [triggerRef]);

  useIsomorphicLayoutEffect(() => {
    if (!menuOpen || isMobile) return;
    updatePopoverPosition();
  }, [isMobile, menuOpen, updatePopoverPosition]);

  useEffect(() => {
    if (!menuOpen || isMobile || typeof window === "undefined") return;
    const handleOutsidePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      closeMenu(false);
    };
    const handlePositionSync = () => updatePopoverPosition();
    window.addEventListener("mousedown", handleOutsidePointerDown);
    window.addEventListener("resize", handlePositionSync);
    window.addEventListener("scroll", handlePositionSync, true);
    return () => {
      window.removeEventListener("mousedown", handleOutsidePointerDown);
      window.removeEventListener("resize", handlePositionSync);
      window.removeEventListener("scroll", handlePositionSync, true);
    };
  }, [closeMenu, isMobile, menuOpen, triggerRef, updatePopoverPosition]);

  const menuBody = (
    <div
      ref={containerRef}
      onKeyDown={handleMenuKeyDown}
      role="menu"
      aria-label="账户操作"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 2,
        minWidth: 224,
        color: TOKENS.popoverForeground,
        outline: "none",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "10px 10px 10px",
        }}
      >
        <AvatarImage src={profile?.avatarUrl} size={40} themeColor={themeColor} />
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1, gap: 2 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
            <span
              title={summaryLabel}
              style={{
                fontSize: 14,
                fontWeight: 600,
                lineHeight: "20px",
                color: TOKENS.popoverForeground,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {summaryLabel}
            </span>
            {profileError ? (
              <ActionButton
                variant="ghost"
                compact
                aria-label="重试加载资料"
                onClick={() => void refetchProfile()}
              >
                <RefreshIcon size={12} />
                <span>重试</span>
              </ActionButton>
            ) : null}
          </div>
          {profile?.username ? (
            <span
              title={`用户名: ${profile.username}`}
              style={{
                fontSize: 12,
                lineHeight: "16px",
                color: TOKENS.mutedForeground,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              用户名: {profile.username}
            </span>
          ) : null}
        </div>
      </div>

      <div
        role="separator"
        style={{ height: 1, backgroundColor: TOKENS.border, margin: "4px 6px" }}
      />

      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <ActionButton
          variant="menu"
          role="menuitem"
          isMobile={isMobile}
          onClick={openEdit}
          disabled={profileActionDisabled}
        >
          <EditIcon size={16} />
          <span>编辑资料</span>
        </ActionButton>
        <ActionButton
          variant="menu"
          role="menuitem"
          isMobile={isMobile}
          onClick={openPassword}
          disabled={profileActionDisabled || !canChangePassword}
          title={!canChangePassword ? "密码修改功能尚未启用" : undefined}
        >
          <LockIcon size={16} />
          <span>修改密码</span>
        </ActionButton>
      </div>

      <div
        role="separator"
        style={{ height: 1, backgroundColor: TOKENS.border, margin: "4px 6px" }}
      />

      <ActionButton
        variant="menu-danger"
        role="menuitem"
        isMobile={isMobile}
        onClick={openLogoutConfirm}
      >
        <LogoutIcon size={16} />
        <span>退出系统</span>
      </ActionButton>
    </div>
  );

  return (
    <div
      className={className}
      style={{
        display: "inline-flex",
        alignItems: "center",
        fontFamily: "inherit",
      }}
    >
      <ToastBanner notice={fallbackNotice} />

      <button
        ref={triggerRef}
        type="button"
        onClick={() => (menuOpen ? closeMenu(false) : setMenuOpen(true))}
        onMouseEnter={() => setTriggerHovered(true)}
        onMouseLeave={() => setTriggerHovered(false)}
        onFocus={(event) => setTriggerKeyboardFocused(isKeyboardFocus(event.currentTarget))}
        onBlur={() => setTriggerKeyboardFocused(false)}
        aria-label="账户菜单"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          minWidth: 44,
          minHeight: 44,
          padding: 6,
          border: "none",
          borderRadius: RADII.control,
          backgroundColor: menuOpen || triggerHovered ? TOKENS.muted : "transparent",
          outline: triggerKeyboardFocused ? `2px solid ${TOKENS.ring}` : "none",
          outlineOffset: 2,
          cursor: "pointer",
          transition: "background-color 140ms ease",
          WebkitTapHighlightColor: "transparent",
        }}
      >
        <AvatarImage
          src={profile?.avatarUrl}
          size={safeAvatarSize}
          themeColor={themeColor}
        />
      </button>

      {isMobile ? (
        <ModalShell
          open={menuOpen}
          onClose={() => closeMenu()}
          isMobile
          ariaLabel="账户菜单"
        >
          {menuBody}
        </ModalShell>
      ) : menuOpen && typeof document !== "undefined" ? (
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: "fixed",
              top: 48,
              right: 16,
              zIndex: 990,
              width: 240,
              maxWidth: "calc(100vw - 32px)",
              padding: 6,
              borderRadius: RADII.popover,
              border: `1px solid ${TOKENS.border}`,
              backgroundColor: TOKENS.popover,
              color: TOKENS.popoverForeground,
              boxShadow: SHADOWS.popover,
              boxSizing: "border-box",
            }}
          >
            {menuBody}
          </div>,
          document.body,
        )
      ) : null}

      <EditProfileModal
        open={editOpen}
        onClose={closeEdit}
        adapter={adapter}
        allowAvatarUpload={canUploadAvatar}
        isMobile={isMobile}
        accentColor={accentColor}
        themeColor={themeColor}
        onNotify={notify}
      />

      <ChangePasswordModal
        open={passwordOpen}
        onClose={closePassword}
        adapter={adapter}
        isMobile={isMobile}
        accentColor={accentColor}
        onNotify={notify}
      />

      <ModalShell
        open={logoutConfirmOpen}
        onClose={closeLogoutConfirm}
        title="确认退出"
        maxWidth={400}
        preventClose={isLoggingOut}
        footer={
          <>
            <ActionButton
              variant="outline"
              disabled={isLoggingOut}
              onClick={closeLogoutConfirm}
              autoFocus
            >
              取消
            </ActionButton>
            <ActionButton
              variant="destructive"
              loading={isLoggingOut}
              onClick={() => void confirmLogout()}
            >
              退出系统
            </ActionButton>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: TOKENS.mutedForeground }}>
          退出后需要重新登录才能继续使用。
        </p>
      </ModalShell>
    </div>
  );
}

interface EditProfileModalProps {
  open: boolean;
  onClose: () => void;
  adapter: AccountCenterAdapter;
  allowAvatarUpload: boolean;
  isMobile: boolean;
  accentColor: string;
  themeColor?: string;
  onNotify: (notice: ToastNotice) => void;
}

function EditProfileModal({
  open,
  onClose,
  adapter,
  allowAvatarUpload,
  isMobile,
  accentColor,
  themeColor,
  onNotify,
}: EditProfileModalProps) {
  const formId = useId();
  const [showCropper, setShowCropper] = useState(false);
  const {
    profile,
    form,
    formError,
    isDirty,
    updateField,
    setPendingBlob,
    pendingPreview,
    isSaving,
    submit,
  } = useEditProfileForm({
    adapter,
    open,
    onSuccess: (message) => onNotify({ type: "success", message }),
    onError: (message) => onNotify({ type: "error", message }),
  });

  const handleClose = useCallback(() => {
    setShowCropper(false);
    onClose();
  }, [onClose]);

  const handleSave = useCallback(async () => {
    const ok = await submit();
    if (ok) handleClose();
  }, [handleClose, submit]);

  return (
    <>
      <ModalShell
        open={open}
        onClose={handleClose}
        title="编辑资料"
        isMobile={isMobile}
        maxWidth={460}
        preventClose={isSaving}
        footer={
          isMobile ? (
            <ActionButton
              type="submit"
              form={formId}
              variant="primary"
              block
              isMobile
              accentColor={accentColor}
              disabled={!isDirty}
              loading={isSaving}
            >
              保存
            </ActionButton>
          ) : (
            <>
              <ActionButton variant="outline" disabled={isSaving} onClick={handleClose}>
                取消
              </ActionButton>
              <ActionButton
                type="submit"
                form={formId}
                variant="primary"
                accentColor={accentColor}
                disabled={!isDirty}
                loading={isSaving}
              >
                保存
              </ActionButton>
            </>
          )
        }
      >
        <form
          id={formId}
          onSubmit={(event) => {
            event.preventDefault();
            void handleSave();
          }}
          style={{ display: "flex", flexDirection: "column", gap: 16 }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 14,
              padding: "12px 14px",
              borderRadius: RADII.popover,
              backgroundColor: TOKENS.muted,
              border: `1px solid ${TOKENS.border}`,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
              <AvatarImage
                src={pendingPreview ?? profile?.avatarUrl}
                size={56}
                themeColor={themeColor}
              />
              <div style={{ display: "flex", flexDirection: "column", minWidth: 0, gap: 2 }}>
                <span
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    color: TOKENS.foreground,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {profile?.nickname || profile?.username || "当前用户"}
                </span>
                {profile?.username ? (
                  <span style={{ fontSize: 12, color: TOKENS.mutedForeground }}>
                    @{profile.username}
                  </span>
                ) : null}
                {!allowAvatarUpload ? (
                  <span style={{ fontSize: 12, color: TOKENS.mutedForeground }}>
                    头像上传能力尚未启用
                  </span>
                ) : null}
              </div>
            </div>

            <ActionButton
              variant="outline"
              onClick={() => setShowCropper(true)}
              aria-label="更换头像"
              disabled={!allowAvatarUpload}
              title={allowAvatarUpload ? undefined : "头像上传能力尚未启用"}
            >
              <CameraIcon size={15} />
              <span>更换头像</span>
            </ActionButton>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <label
              htmlFor="account-nickname"
              style={{ fontSize: 14, fontWeight: 500, color: TOKENS.foreground }}
            >
              显示名称
            </label>
            <TextInput
              id="account-nickname"
              value={form.nickname}
              placeholder="输入显示名称"
              maxLength={100}
              autoComplete="nickname"
              invalid={Boolean(formError)}
              onChange={(value) => updateField("nickname", value)}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <label
              htmlFor="account-email"
              style={{ fontSize: 14, fontWeight: 500, color: TOKENS.foreground }}
            >
              邮箱
            </label>
            <TextInput
              id="account-email"
              value={form.email}
              placeholder="name@example.com"
              maxLength={254}
              autoComplete="email"
              invalid={Boolean(formError)}
              onChange={(value) => updateField("email", value)}
            />
          </div>

          {formError ? (
            <p
              role="alert"
              style={{ margin: 0, fontSize: 13, color: TOKENS.destructive }}
            >
              {formError}
            </p>
          ) : null}
        </form>
      </ModalShell>

      <AvatarCropperModal
        open={open && allowAvatarUpload && showCropper}
        onClose={() => setShowCropper(false)}
        accentColor={accentColor}
        onCropped={(blob) => {
          setPendingBlob(blob);
          setShowCropper(false);
        }}
        onError={(message) => onNotify({ type: "error", message })}
      />
    </>
  );
}

interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
  adapter: AccountCenterAdapter;
  isMobile: boolean;
  accentColor: string;
  onNotify: (notice: ToastNotice) => void;
}

function ChangePasswordModal({
  open,
  onClose,
  adapter,
  isMobile,
  accentColor,
  onNotify,
}: ChangePasswordModalProps) {
  const formId = useId();
  const {
    oldPassword,
    newPassword,
    confirmPassword,
    setOldPassword,
    setNewPassword,
    setConfirmPassword,
    error,
    isSubmitting,
    submit,
  } = useChangePasswordForm({
    adapter,
    open,
    onSuccess: (message) => onNotify({ type: "success", message }),
    onError: (message) => onNotify({ type: "error", message }),
  });

  const passwordRules = [
    { label: "8 位以上", ok: newPassword.length >= 8 },
    {
      label: "含字母和数字",
      ok: /[a-zA-Z]/.test(newPassword) && /[0-9]/.test(newPassword),
    },
    {
      label: "与原密码不同",
      ok: newPassword.length > 0 && newPassword !== oldPassword,
    },
  ];

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="修改密码"
      isMobile={isMobile}
      maxWidth={460}
      preventClose={isSubmitting}
      footer={
        isMobile ? (
          <ActionButton
            type="submit"
            form={formId}
            variant="primary"
            block
            isMobile
            accentColor={accentColor}
            loading={isSubmitting}
          >
            确认修改
          </ActionButton>
        ) : (
          <>
            <ActionButton variant="outline" disabled={isSubmitting} onClick={onClose}>
              取消
            </ActionButton>
            <ActionButton
              type="submit"
              form={formId}
              variant="primary"
              accentColor={accentColor}
              loading={isSubmitting}
            >
              确认修改
            </ActionButton>
          </>
        )
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        style={{ display: "flex", flexDirection: "column", gap: 16 }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label
            htmlFor="account-old-password"
            style={{ fontSize: 14, fontWeight: 500, color: TOKENS.foreground }}
          >
            原密码
          </label>
          <PasswordInput
            id="account-old-password"
            value={oldPassword}
            placeholder="输入当前密码"
            onChange={setOldPassword}
            autoComplete="current-password"
            prefixIcon={<LockIcon size={15} />}
          />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label
            htmlFor="account-new-password"
            style={{ fontSize: 14, fontWeight: 500, color: TOKENS.foreground }}
          >
            新密码
          </label>
          <PasswordInput
            id="account-new-password"
            value={newPassword}
            placeholder="输入新密码"
            onChange={setNewPassword}
            autoComplete="new-password"
            prefixIcon={<LockIcon size={15} />}
          />
          <div
            aria-label="密码规则"
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "6px 12px",
              marginTop: 2,
            }}
          >
            {passwordRules.map((rule) => (
              <span
                key={rule.label}
                data-satisfied={rule.ok ? "true" : "false"}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  fontSize: 12,
                  color: rule.ok ? TOKENS.success : TOKENS.mutedForeground,
                  transition: "color 140ms ease",
                }}
              >
                {rule.ok ? (
                  <CheckIcon size={12} />
                ) : (
                  <span
                    aria-hidden="true"
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: "9999px",
                      backgroundColor: "currentColor",
                      opacity: 0.45,
                      margin: "0 3px",
                    }}
                  />
                )}
                <span>{rule.label}</span>
              </span>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label
            htmlFor="account-confirm-password"
            style={{ fontSize: 14, fontWeight: 500, color: TOKENS.foreground }}
          >
            确认新密码
          </label>
          <PasswordInput
            id="account-confirm-password"
            value={confirmPassword}
            placeholder="再次输入新密码"
            onChange={setConfirmPassword}
            autoComplete="new-password"
            prefixIcon={<LockIcon size={15} />}
          />
        </div>

        {error ? (
          <p
            role="alert"
            aria-live="assertive"
            style={{ margin: 0, fontSize: 13, color: TOKENS.destructive }}
          >
            {error}
          </p>
        ) : null}
      </form>
    </ModalShell>
  );
}

interface AvatarCropperModalProps {
  open: boolean;
  onClose: () => void;
  accentColor: string;
  onCropped: (blob: Blob) => void;
  onError: (message: string) => void;
}

function AvatarCropperModal({
  open,
  onClose,
  accentColor,
  onCropped,
  onError,
}: AvatarCropperModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const {
    preview,
    image,
    stageSize,
    stageRect,
    renderPreview,
    scale,
    setScale,
    dragging,
    cropping,
    error,
    selectFile,
    crop,
    stageProps,
  } = useAvatarCropper({
    open,
    onCropped: (blob) => {
      onCropped(blob);
      onClose();
    },
    onError,
  });

  useEffect(() => {
    renderPreview(previewCanvasRef.current);
  }, [renderPreview]);

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void selectFile(file);
          event.currentTarget.value = "";
        }}
      />
      <ModalShell
        open={open}
        onClose={onClose}
        title="裁剪头像"
        maxWidth={420}
        preventClose={cropping}
        footer={
          <>
            <ActionButton variant="outline" disabled={cropping} onClick={onClose}>
              取消
            </ActionButton>
            <ActionButton
              variant="primary"
              accentColor={accentColor}
              disabled={!image}
              loading={cropping}
              onClick={() => void crop()}
            >
              确认裁剪
            </ActionButton>
          </>
        }
      >
        {!preview || !image || !stageRect ? (
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragOver(false);
              const file = event.dataTransfer.files?.[0];
              if (file) void selectFile(file);
            }}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
              padding: "36px 20px",
              borderRadius: RADII.popover,
              border: `1.5px dashed ${dragOver ? accentColor : TOKENS.border}`,
              backgroundColor: dragOver
                ? "color-mix(in srgb, var(--primary, #171717) 6%, transparent)"
                : TOKENS.muted,
              textAlign: "center",
              transition: "border-color 140ms ease, background-color 140ms ease",
            }}
          >
            <span style={{ color: TOKENS.mutedForeground }}>
              <UploadIcon size={24} />
            </span>
            <ActionButton
              variant="primary"
              accentColor={accentColor}
              onClick={() => fileInputRef.current?.click()}
            >
              选择图片
            </ActionButton>
            <p style={{ margin: 0, fontSize: 12, color: TOKENS.mutedForeground }}>
              支持拖拽或点击上传 JPG / PNG 图片
            </p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div
              {...stageProps}
              style={{
                position: "relative",
                width: stageSize,
                height: stageSize,
                boxSizing: "content-box",
                margin: "0 auto",
                overflow: "hidden",
                borderRadius: 0,
                backgroundColor: "#ffffff",
                cursor: dragging ? "grabbing" : "grab",
                touchAction: "none",
                userSelect: "none",
              }}
            >
              <canvas
                ref={previewCanvasRef}
                role="img"
                aria-label="裁剪预览"
                style={{
                  display: "block",
                  width: stageSize,
                  height: stageSize,
                  pointerEvents: "none",
                  userSelect: "none",
                }}
              />
              <div
                aria-hidden="true"
                data-crop-frame="square"
                style={{
                  position: "absolute",
                  inset: 0,
                  border: `2px solid ${accentColor}`,
                  boxSizing: "border-box",
                  pointerEvents: "none",
                }}
              >
                <span
                  style={{
                    position: "absolute",
                    left: "33.3333%",
                    right: "33.3333%",
                    top: 0,
                    bottom: 0,
                    borderLeft: "1px solid rgba(255, 255, 255, 0.45)",
                    borderRight: "1px solid rgba(255, 255, 255, 0.45)",
                    boxShadow: "inset 0 0 0 1px rgba(0, 0, 0, 0.08)",
                  }}
                />
                <span
                  style={{
                    position: "absolute",
                    top: "33.3333%",
                    bottom: "33.3333%",
                    left: 0,
                    right: 0,
                    borderTop: "1px solid rgba(255, 255, 255, 0.45)",
                    borderBottom: "1px solid rgba(255, 255, 255, 0.45)",
                    boxShadow: "inset 0 0 0 1px rgba(0, 0, 0, 0.08)",
                  }}
                />
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <label
                style={{
                  display: "flex",
                  flex: 1,
                  alignItems: "center",
                  gap: 10,
                  fontSize: 13,
                  color: TOKENS.foreground,
                }}
              >
                <span style={{ flexShrink: 0, color: TOKENS.mutedForeground }}>缩放</span>
                <input
                  type="range"
                  min={0.5}
                  max={4}
                  step={0.01}
                  value={scale}
                  onChange={(event) => setScale(Number.parseFloat(event.target.value))}
                  aria-label="缩放比例"
                  style={{ width: "100%", cursor: "pointer" }}
                />
                <span
                  style={{
                    minWidth: 38,
                    textAlign: "right",
                    fontSize: 12,
                    fontVariantNumeric: "tabular-nums",
                    color: TOKENS.mutedForeground,
                  }}
                >
                  {Math.round(scale * 100)}%
                </span>
              </label>
              <ActionButton
                variant="outline"
                compact
                onClick={() => fileInputRef.current?.click()}
              >
                重选
              </ActionButton>
            </div>
          </div>
        )}

        {error ? (
          <p
            role="alert"
            style={{ margin: "12px 0 0", fontSize: 13, color: TOKENS.destructive }}
          >
            {error}
          </p>
        ) : null}
      </ModalShell>
    </>
  );
}
