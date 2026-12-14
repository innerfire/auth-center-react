import React, { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon, EyeIcon, EyeOffIcon } from "./icons";
import { RADII, SHADOWS, TOKENS } from "./theme";

export function isKeyboardFocus(element: HTMLElement): boolean {
  try {
    return element.matches(":focus-visible");
  } catch {
    return true;
  }
}

export interface ActionButtonProps {
  children: React.ReactNode;
  variant?: "primary" | "outline" | "destructive" | "ghost" | "menu" | "menu-danger";
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  loading?: boolean;
  block?: boolean;
  compact?: boolean;
  isMobile?: boolean;
  accentColor?: string;
  autoFocus?: boolean;
  form?: string;
  role?: React.AriaRole;
  title?: string;
  "aria-label"?: string;
  type?: "button" | "submit" | "reset";
}

export function ActionButton({
  children,
  variant = "outline",
  onClick,
  disabled = false,
  loading = false,
  block = false,
  compact = false,
  isMobile = false,
  accentColor,
  autoFocus,
  form,
  role,
  title,
  "aria-label": ariaLabel,
  type = "button",
}: ActionButtonProps) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [keyboardFocused, setKeyboardFocused] = useState(false);
  const isDisabled = disabled || loading;

  const isMenu = variant === "menu" || variant === "menu-danger";
  const isPrimary = variant === "primary";
  const isDestructive = variant === "destructive";
  const isGhost = variant === "ghost";

  let backgroundColor: string = "transparent";
  let color: string = TOKENS.foreground;
  let borderColor: string = TOKENS.border;

  if (isPrimary) {
    backgroundColor = accentColor ?? TOKENS.primary;
    color = TOKENS.primaryForeground;
    borderColor = "transparent";
  } else if (isDestructive) {
    backgroundColor = TOKENS.destructive;
    color = TOKENS.destructiveForeground;
    borderColor = "transparent";
  } else if (variant === "outline") {
    backgroundColor = hovered && !isDisabled ? TOKENS.muted : TOKENS.background;
    color = TOKENS.foreground;
    borderColor = TOKENS.border;
  } else if (isGhost) {
    backgroundColor = hovered && !isDisabled ? TOKENS.muted : "transparent";
    color = TOKENS.mutedForeground;
    borderColor = "transparent";
  } else if (variant === "menu") {
    backgroundColor =
      (hovered || keyboardFocused) && !isDisabled ? TOKENS.muted : "transparent";
    color = TOKENS.popoverForeground;
    borderColor = "transparent";
  } else if (variant === "menu-danger") {
    backgroundColor =
      (hovered || keyboardFocused) && !isDisabled
        ? "color-mix(in srgb, var(--destructive, #d92d20) 10%, transparent)"
        : "transparent";
    color = TOKENS.destructive;
    borderColor = "transparent";
  }

  const minHeight = isMenu
    ? isMobile
      ? 48
      : 40
    : compact
      ? 28
      : isMobile
        ? 44
        : 36;

  return (
    <button
      type={type}
      form={form}
      role={role}
      title={title}
      aria-label={ariaLabel}
      autoFocus={autoFocus}
      disabled={isDisabled}
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setPressed(false);
      }}
      onMouseDown={() => !isDisabled && setPressed(true)}
      onMouseUp={() => setPressed(false)}
      onFocus={(event) => setKeyboardFocused(isKeyboardFocus(event.currentTarget))}
      onBlur={() => setKeyboardFocused(false)}
      style={{
        display: isMenu ? "flex" : "inline-flex",
        alignItems: "center",
        justifyContent: isMenu ? "flex-start" : "center",
        gap: isMenu ? 10 : 6,
        width: isMenu || block ? "100%" : "auto",
        minHeight,
        padding: isMenu ? "8px 10px" : compact ? "0 8px" : "0 14px",
        borderRadius: isMenu ? RADII.menuItem : RADII.control,
        border: `1px solid ${borderColor}`,
        backgroundColor,
        color,
        fontSize: compact ? 12 : 14,
        fontWeight: isMenu ? 500 : 500,
        lineHeight: 1.4,
        textAlign: isMenu ? "left" : "center",
        cursor: isDisabled ? "not-allowed" : "pointer",
        opacity: isDisabled ? 0.5 : isPrimary && hovered ? 0.9 : 1,
        transform: pressed && !isDisabled && !isMenu ? "scale(0.99)" : "none",
        outline: keyboardFocused ? `2px solid ${TOKENS.ring}` : "none",
        outlineOffset: isMenu ? -2 : 2,
        transition: "background-color 120ms ease, opacity 120ms ease, transform 80ms ease",
        boxSizing: "border-box",
        fontFamily: "inherit",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      {children}
    </button>
  );
}

export interface TextInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  autoComplete?: string;
  type?: string;
  invalid?: boolean;
  describedBy?: string;
  prefixIcon?: React.ReactNode;
  trailingSlot?: React.ReactNode;
}

export function TextInput({
  id,
  value,
  onChange,
  placeholder,
  maxLength,
  autoComplete,
  type = "text",
  invalid = false,
  describedBy,
  prefixIcon,
  trailingSlot,
}: TextInputProps) {
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);

  const activeBorder = invalid
    ? TOKENS.destructive
    : focused
      ? TOKENS.ring
      : hovered
        ? "color-mix(in srgb, var(--foreground, #000) 24%, transparent)"
        : TOKENS.input;

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        width: "100%",
        minHeight: 38,
        padding: "0 10px",
        borderRadius: RADII.control,
        border: `1px solid ${activeBorder}`,
        backgroundColor: TOKENS.background,
        color: TOKENS.foreground,
        boxShadow: focused
          ? `0 0 0 2px color-mix(in srgb, ${invalid ? TOKENS.destructive : TOKENS.ring} 24%, transparent)`
          : "none",
        boxSizing: "border-box",
        transition: "border-color 120ms ease, box-shadow 120ms ease",
      }}
    >
      {prefixIcon ? (
        <span style={{ color: TOKENS.mutedForeground, display: "inline-flex" }}>
          {prefixIcon}
        </span>
      ) : null}
      <input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete={autoComplete}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          flex: 1,
          minWidth: 0,
          border: "none",
          outline: "none",
          backgroundColor: "transparent",
          color: TOKENS.foreground,
          fontSize: 14,
          lineHeight: 1.5,
          padding: "6px 0",
          fontFamily: "inherit",
        }}
      />
      {trailingSlot}
    </div>
  );
}

export interface PasswordInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  invalid?: boolean;
  prefixIcon?: React.ReactNode;
}

export function PasswordInput({
  id,
  value,
  onChange,
  placeholder,
  autoComplete,
  invalid,
  prefixIcon,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <TextInput
      id={id}
      type={visible ? "text" : "password"}
      value={value}
      placeholder={placeholder}
      onChange={onChange}
      autoComplete={autoComplete}
      invalid={invalid}
      prefixIcon={prefixIcon}
      trailingSlot={
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? "隐藏密码" : "显示密码"}
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: 28,
            height: 28,
            padding: 0,
            border: "none",
            borderRadius: "4px",
            backgroundColor: "transparent",
            color: TOKENS.mutedForeground,
            cursor: "pointer",
          }}
        >
          {visible ? <EyeOffIcon size={15} /> : <EyeIcon size={15} />}
        </button>
      }
    />
  );
}

export interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  ariaLabel?: string;
  isMobile?: boolean;
  maxWidth?: number;
  preventClose?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export function ModalShell({
  open,
  onClose,
  title,
  ariaLabel,
  isMobile = false,
  maxWidth = 460,
  preventClose = false,
  footer,
  children,
}: ModalShellProps) {
  const titleId = useId();
  const [closeHovered, setCloseHovered] = useState(false);

  useEffect(() => {
    if (!open || typeof document === "undefined") return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !preventClose) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, open, preventClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        display: "flex",
        alignItems: isMobile ? "flex-end" : "center",
        justifyContent: "center",
        padding: isMobile ? 0 : 16,
        backgroundColor: "rgba(0, 0, 0, 0.36)",
        backdropFilter: "blur(2px)",
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !preventClose) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={!title ? ariaLabel : undefined}
        style={{
          width: "100%",
          maxWidth: isMobile ? "100%" : maxWidth,
          maxHeight: isMobile ? "85dvh" : "90dvh",
          display: "flex",
          flexDirection: "column",
          backgroundColor: TOKENS.background,
          color: TOKENS.foreground,
          border: `1px solid ${TOKENS.border}`,
          borderRadius: isMobile ? undefined : RADII.modal,
          borderTopLeftRadius: isMobile ? RADII.sheet : RADII.modal,
          borderTopRightRadius: isMobile ? RADII.sheet : RADII.modal,
          boxShadow: SHADOWS.modal,
          overflow: "hidden",
          boxSizing: "border-box",
          paddingBottom: isMobile ? "env(safe-area-inset-bottom, 0px)" : undefined,
        }}
      >
        {isMobile ? (
          <div
            aria-hidden="true"
            style={{
              display: "flex",
              justifyContent: "center",
              paddingTop: 10,
              paddingBottom: title ? 0 : 4,
            }}
          >
            <span
              style={{
                width: 36,
                height: 4,
                borderRadius: "9999px",
                backgroundColor: TOKENS.border,
              }}
            />
          </div>
        ) : null}

        {title ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              padding: "14px 20px 12px",
              borderBottom: `1px solid ${TOKENS.border}`,
            }}
          >
            <h2
              id={titleId}
              style={{
                margin: 0,
                fontSize: 16,
                fontWeight: 600,
                lineHeight: 1.4,
                color: TOKENS.foreground,
              }}
            >
              {title}
            </h2>
            <button
              type="button"
              onClick={() => !preventClose && onClose()}
              disabled={preventClose}
              aria-label="关闭"
              onMouseEnter={() => setCloseHovered(true)}
              onMouseLeave={() => setCloseHovered(false)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: 32,
                height: 32,
                border: "none",
                borderRadius: RADII.control,
                backgroundColor: closeHovered ? TOKENS.muted : "transparent",
                color: TOKENS.mutedForeground,
                cursor: preventClose ? "not-allowed" : "pointer",
                opacity: preventClose ? 0.45 : 1,
                transition: "background-color 120ms ease",
              }}
            >
              <CloseIcon size={16} />
            </button>
          </div>
        ) : null}

        <div
          style={{
            padding: title ? "16px 20px" : "8px 12px 16px",
            overflowY: "auto",
            flex: 1,
          }}
        >
          {children}
        </div>

        {footer ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: 8,
              padding: "12px 20px 16px",
              borderTop: `1px solid ${TOKENS.border}`,
              backgroundColor: "color-mix(in srgb, var(--muted, #f6f5f4) 45%, transparent)",
            }}
          >
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

export interface ToastNotice {
  type: "success" | "error";
  message: string;
}

export function ToastBanner({ notice }: { notice: ToastNotice | null }) {
  if (!notice || typeof document === "undefined") return null;
  const isError = notice.type === "error";
  return createPortal(
    <div
      role={isError ? "alert" : "status"}
      style={{
        position: "fixed",
        top: 16,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 1100,
        padding: "10px 16px",
        borderRadius: RADII.control,
        backgroundColor: isError ? TOKENS.destructive : TOKENS.popover,
        color: isError ? TOKENS.destructiveForeground : TOKENS.popoverForeground,
        border: `1px solid ${isError ? "transparent" : TOKENS.border}`,
        boxShadow: SHADOWS.toast,
        fontSize: 14,
        fontWeight: 500,
        pointerEvents: "none",
      }}
    >
      {notice.message}
    </div>,
    document.body,
  );
}
