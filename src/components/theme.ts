/**
 * Semantic CSS variable tokens compatible with shadcn/ui, Jolio, Tailwind, and UnoCSS.
 * Warm-neutral fallbacks match DESIGN.md when a host defines no theme variables.
 */
export const TOKENS = {
  background: "var(--background, #ffffff)",
  foreground: "var(--foreground, rgba(0, 0, 0, 0.92))",
  popover: "var(--popover, #ffffff)",
  popoverForeground: "var(--popover-foreground, rgba(0, 0, 0, 0.92))",
  muted: "var(--muted, #f6f5f4)",
  mutedForeground: "var(--muted-foreground, #615d59)",
  border: "var(--border, rgba(0, 0, 0, 0.08))",
  input: "var(--input, rgba(0, 0, 0, 0.12))",
  primary: "var(--primary, #171717)",
  primaryForeground: "var(--primary-foreground, #ffffff)",
  destructive: "var(--destructive, #d92d20)",
  destructiveForeground: "var(--destructive-foreground, #ffffff)",
  success: "var(--color-success, #16a34a)",
  ring: "var(--ring, #097fe8)",
  radius: "var(--radius, 0.5rem)",
} as const;

export const RADII = {
  menuItem: "min(var(--radius-sm, 6px), 6px)",
  control: "min(var(--radius-sm, 8px), 8px)",
  popover: "min(var(--radius-md, var(--radius, 10px)), 12px)",
  modal: "min(var(--radius-md, var(--radius, 12px)), 14px)",
  sheet: "16px",
} as const;

export const SHADOWS = {
  popover:
    "0 4px 18px rgba(0, 0, 0, 0.06), 0 2px 6px rgba(0, 0, 0, 0.035)",
  modal:
    "0 14px 32px rgba(0, 0, 0, 0.08), 0 4px 12px rgba(0, 0, 0, 0.04)",
  toast: "0 8px 24px rgba(0, 0, 0, 0.1)",
} as const;

export function resolveAccentColor(themeColor?: string): string {
  if (typeof themeColor === "string" && /^#[0-9a-f]{6}$/i.test(themeColor)) {
    return themeColor;
  }
  return TOKENS.primary;
}

export function clampAvatarSize(size?: number): number {
  return typeof size === "number" && Number.isInteger(size) && size >= 24 && size <= 96
    ? size
    : 32;
}
