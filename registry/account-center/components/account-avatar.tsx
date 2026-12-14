"use client";

import * as React from "react";
import { User } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export interface AccountAvatarProps {
  src?: string | null;
  size?: number;
  className?: string;
}

export function AccountAvatar({
  src,
  size = 32,
  className,
}: AccountAvatarProps) {
  const safeSize = Number.isInteger(size) && size >= 24 && size <= 96 ? size : 32;
  const classes = [
    "shrink-0 rounded-full border border-border bg-muted text-muted-foreground",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Avatar
      className={classes}
      style={{ width: safeSize, height: safeSize }}
    >
      {src ? (
        <AvatarImage
          src={src}
          alt="用户头像"
          className="h-full w-full rounded-full object-cover"
        />
      ) : null}
      <AvatarFallback
        role={!src ? "img" : undefined}
        aria-label={!src ? "用户头像" : undefined}
        className="flex h-full w-full items-center justify-center rounded-full bg-muted text-muted-foreground"
      >
        <User className="h-4 w-4" aria-hidden="true" />
      </AvatarFallback>
    </Avatar>
  );
}
