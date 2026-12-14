"use client";

import * as React from "react";
import { Camera, Loader2 } from "lucide-react";
import {
  type AccountCenterAdapter,
  useEditProfileForm,
  useIsMobile,
} from "@innerfire/auth-center-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AccountAvatar } from "./account-avatar";
import { AvatarCropperDialog } from "./avatar-cropper-dialog";

export interface EditProfileDialogProps {
  open: boolean;
  onClose: () => void;
  adapter: AccountCenterAdapter;
  allowAvatarUpload: boolean;
  onNotify?: (notice: { type: "success" | "error"; message: string }) => void;
}

export function EditProfileDialog({
  open,
  onClose,
  adapter,
  allowAvatarUpload,
  onNotify,
}: EditProfileDialogProps) {
  const formId = React.useId();
  const isMobile = useIsMobile();
  const [showCropper, setShowCropper] = React.useState(false);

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
    onSuccess: (message) => {
      onNotify?.({ type: "success", message });
    },
    onError: (message) => {
      onNotify?.({ type: "error", message });
    },
  });

  const handleClose = React.useCallback(() => {
    setShowCropper(false);
    onClose();
  }, [onClose]);

  const handleSave = React.useCallback(async () => {
    const ok = await submit();
    if (ok) handleClose();
  }, [handleClose, submit]);

  const body = (
    <form
      id={formId}
      onSubmit={(event) => {
        event.preventDefault();
        void handleSave();
      }}
      className="flex flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/50 px-3.5 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <AccountAvatar src={pendingPreview ?? profile?.avatarUrl} size={56} />
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold text-foreground">
              {profile?.nickname || profile?.username || "当前用户"}
            </span>
            {profile?.username ? (
              <span className="truncate text-xs text-muted-foreground">
                @{profile.username}
              </span>
            ) : null}
            {!allowAvatarUpload ? (
              <span className="text-xs text-muted-foreground">
                头像上传能力尚未启用
              </span>
            ) : null}
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShowCropper(true)}
          aria-label="更换头像"
          disabled={!allowAvatarUpload}
          title={allowAvatarUpload ? undefined : "头像上传能力尚未启用"}
        >
          <Camera className="mr-1.5 h-4 w-4" aria-hidden="true" />
          更换头像
        </Button>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="account-nickname">显示名称</Label>
        <Input
          id="account-nickname"
          value={form.nickname}
          placeholder="输入显示名称"
          maxLength={100}
          autoComplete="nickname"
          onChange={(event) => updateField("nickname", event.target.value)}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="account-email">邮箱</Label>
        <Input
          id="account-email"
          value={form.email}
          placeholder="name@example.com"
          maxLength={254}
          autoComplete="email"
          onChange={(event) => updateField("email", event.target.value)}
        />
      </div>

      {formError ? (
        <p className="text-sm text-destructive" role="alert">
          {formError}
        </p>
      ) : null}

      <AvatarCropperDialog
        open={open && allowAvatarUpload && showCropper}
        onClose={() => setShowCropper(false)}
        onCropped={(blob) => {
          setPendingBlob(blob);
          setShowCropper(false);
        }}
        onNotify={onNotify}
      />
    </form>
  );

  if (isMobile) {
    return (
      <Drawer
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !isSaving) handleClose();
        }}
      >
        <DrawerContent className="max-h-[85vh] bg-background text-foreground">
          <DrawerHeader>
            <DrawerTitle>编辑资料</DrawerTitle>
          </DrawerHeader>
          <div className="overflow-y-auto px-4 py-2">{body}</div>
          <DrawerFooter>
            <Button
              type="submit"
              form={formId}
              className="min-h-11 w-full"
              disabled={!isDirty || isSaving}
            >
              {isSaving ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              保存
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isSaving) handleClose();
      }}
    >
      <DialogContent className="max-w-md bg-background text-foreground">
        <DialogHeader>
          <DialogTitle>编辑资料</DialogTitle>
        </DialogHeader>
        {body}
        <DialogFooter className="gap-2 sm:justify-end">
          <Button type="button" variant="outline" disabled={isSaving} onClick={handleClose}>
            取消
          </Button>
          <Button
            type="submit"
            form={formId}
            disabled={!isDirty || isSaving}
          >
            {isSaving ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
            ) : null}
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
