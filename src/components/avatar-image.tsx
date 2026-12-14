import React, { useState } from "react";
import { UserIcon } from "./icons";
import { clampAvatarSize, TOKENS } from "./theme";

export interface AvatarImageProps {
  src?: string | null;
  size?: number;
  themeColor?: string;
  className?: string;
}

export function AvatarImage({
  src,
  size = 32,
  themeColor,
  className,
}: AvatarImageProps) {
  const safeSize = clampAvatarSize(size);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const isFailed = !src || failedSrc === src;
  const hasExplicitRing =
    typeof themeColor === "string" && /^#[0-9a-f]{6}$/i.test(themeColor);

  if (isFailed) {
    return (
      <span
        role="img"
        aria-label="用户头像"
        className={className}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: safeSize,
          height: safeSize,
          borderRadius: "9999px",
          backgroundColor: TOKENS.muted,
          color: TOKENS.mutedForeground,
          border: `1px solid ${hasExplicitRing ? themeColor : TOKENS.border}`,
          flexShrink: 0,
          boxSizing: "border-box",
          userSelect: "none",
        }}
      >
        <UserIcon size={Math.max(14, Math.round(safeSize * 0.48))} />
      </span>
    );
  }

  return (
    <img
      src={src}
      alt="用户头像"
      width={safeSize}
      height={safeSize}
      className={className}
      onError={() => setFailedSrc(src)}
      style={{
        display: "block",
        width: safeSize,
        height: safeSize,
        borderRadius: "9999px",
        objectFit: "cover",
        border: hasExplicitRing ? `1.5px solid ${themeColor}` : "none",
        boxShadow: hasExplicitRing ? undefined : "inset 0 0 0 1px rgba(0, 0, 0, 0.06)",
        flexShrink: 0,
        boxSizing: "border-box",
      }}
    />
  );
}
