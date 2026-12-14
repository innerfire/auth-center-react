"use client";

import * as React from "react";
import { Loader2, Lock, LogOut, Pencil, RefreshCw } from "lucide-react";
import {
  type AccountCenterProps,
  useAccountCenterMenuState,
} from "@innerfire/auth-center-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { AccountAvatar } from "./account-avatar";
import { ChangePasswordDialog } from "./change-password-dialog";
import { EditProfileDialog } from "./edit-profile-dialog";

export interface AccountCenterBlockProps extends AccountCenterProps {
  /** Optional notification callback wired to host toast/sonner system. */
  onNotify?: (notice: { type: "success" | "error"; message: string }) => void;
  className?: string;
}

export function AccountCenter({
  avatarSize = 32,
  adapter: injectedAdapter,
  authScope,
  onNotify,
  className,
}: AccountCenterBlockProps) {
  const safeAvatarSize =
    Number.isInteger(avatarSize) && avatarSize >= 24 && avatarSize <= 96
      ? avatarSize
      : 32;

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

  const menuContent = (
    <div
      ref={containerRef}
      onKeyDown={handleMenuKeyDown}
      role="menu"
      aria-label="账户操作"
      className="flex w-full min-w-56 flex-col gap-0.5 text-foreground outline-none"
    >
      <div className="flex items-center gap-3 px-2.5 py-2">
        <AccountAvatar src={profile?.avatarUrl} size={40} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex items-center justify-between gap-2">
            <span
              className="truncate text-sm font-semibold text-foreground"
              title={summaryLabel}
            >
              {summaryLabel}
            </span>
            {profileError ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-1.5 text-xs text-muted-foreground"
                aria-label="重试加载资料"
                onClick={() => void refetchProfile()}
              >
                <RefreshCw className="mr-1 h-3 w-3" aria-hidden="true" />
                重试
              </Button>
            ) : null}
          </div>
          {profile?.username ? (
            <span
              className="truncate text-xs text-muted-foreground"
              title={`用户名: ${profile.username}`}
            >
              用户名: {profile.username}
            </span>
          ) : null}
        </div>
      </div>

      <div className="my-1 h-px w-full bg-border" role="separator" />

      <div className="flex flex-col gap-0.5">
        <button
          type="button"
          role="menuitem"
          onClick={openEdit}
          disabled={profileActionDisabled}
          className="flex min-h-10 w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium text-foreground transition-colors outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
        >
          <Pencil className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>编辑资料</span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={openPassword}
          disabled={profileActionDisabled || !canChangePassword}
          title={!canChangePassword ? "密码修改功能尚未启用" : undefined}
          className="flex min-h-10 w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium text-foreground transition-colors outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
        >
          <Lock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>修改密码</span>
        </button>
      </div>

      <div className="my-1 h-px w-full bg-border" role="separator" />

      <button
        type="button"
        role="menuitem"
        onClick={openLogoutConfirm}
        className="flex min-h-10 w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium text-destructive transition-colors outline-none hover:bg-destructive/10 focus-visible:bg-destructive/10 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>退出系统</span>
      </button>
    </div>
  );

  const triggerClassName =
    "inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-transparent bg-transparent p-1.5 transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring";

  const rootClassName = ["inline-flex items-center", className]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={rootClassName}>
      {isMobile ? (
        <>
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            className={triggerClassName}
            aria-label="账户菜单"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            <AccountAvatar src={profile?.avatarUrl} size={safeAvatarSize} />
          </button>

          <Drawer
            open={menuOpen}
            onOpenChange={(nextOpen) => {
              if (nextOpen) setMenuOpen(true);
              else closeMenu();
            }}
          >
            <DrawerContent className="bg-background text-foreground">
              <DrawerHeader className="sr-only">
                <DrawerTitle>账户菜单</DrawerTitle>
              </DrawerHeader>
              <div className="p-4">{menuContent}</div>
            </DrawerContent>
          </Drawer>
        </>
      ) : (
        <Popover
          open={menuOpen}
          onOpenChange={(nextOpen) => {
            if (nextOpen) setMenuOpen(true);
            else closeMenu();
          }}
        >
          <PopoverTrigger
            ref={triggerRef}
            type="button"
            className={triggerClassName}
            aria-label="账户菜单"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            <AccountAvatar src={profile?.avatarUrl} size={safeAvatarSize} />
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className="w-60 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-md"
          >
            {menuContent}
          </PopoverContent>
        </Popover>
      )}

      <EditProfileDialog
        open={editOpen}
        onClose={closeEdit}
        adapter={adapter}
        allowAvatarUpload={canUploadAvatar}
        onNotify={onNotify}
      />

      <ChangePasswordDialog
        open={passwordOpen}
        onClose={closePassword}
        adapter={adapter}
        onNotify={onNotify}
      />

      <Dialog
        open={logoutConfirmOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !isLoggingOut) closeLogoutConfirm();
        }}
      >
        <DialogContent className="max-w-sm bg-background text-foreground">
          <DialogHeader>
            <DialogTitle>确认退出</DialogTitle>
            <DialogDescription>
              退出后需要重新登录才能继续使用。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={isLoggingOut}
              onClick={closeLogoutConfirm}
              autoFocus
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isLoggingOut}
              onClick={() => void confirmLogout()}
            >
              {isLoggingOut ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              退出系统
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
