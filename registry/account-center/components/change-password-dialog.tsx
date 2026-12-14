"use client";

import * as React from "react";
import { Check, Loader2, Lock } from "lucide-react";
import {
  type AccountCenterAdapter,
  useChangePasswordForm,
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

export interface ChangePasswordDialogProps {
  open: boolean;
  onClose: () => void;
  adapter: AccountCenterAdapter;
  onNotify?: (notice: { type: "success" | "error"; message: string }) => void;
}

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  autoComplete: string;
}

function PasswordField({
  id,
  label,
  value,
  placeholder,
  onChange,
  autoComplete,
}: PasswordFieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative flex items-center">
        <Lock
          className="pointer-events-none absolute left-2.5 h-4 w-4 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          id={id}
          type="password"
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          className="pl-8"
        />
      </div>
    </div>
  );
}

export function ChangePasswordDialog({
  open,
  onClose,
  adapter,
  onNotify,
}: ChangePasswordDialogProps) {
  const formId = React.useId();
  const isMobile = useIsMobile();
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
    onSuccess: (message) => onNotify?.({ type: "success", message }),
    onError: (message) => onNotify?.({ type: "error", message }),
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

  const body = (
    <form
      id={formId}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-4"
    >
      <PasswordField
        id="account-old-password"
        label="原密码"
        placeholder="输入当前密码"
        value={oldPassword}
        onChange={setOldPassword}
        autoComplete="current-password"
      />
      <div className="flex flex-col gap-1.5">
        <PasswordField
          id="account-new-password"
          label="新密码"
          placeholder="输入新密码"
          value={newPassword}
          onChange={setNewPassword}
          autoComplete="new-password"
        />
        <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5" aria-label="密码规则">
          {passwordRules.map((rule) => (
            <span
              key={rule.label}
              className={[
                "inline-flex items-center gap-1 text-xs transition-colors",
                rule.ok ? "text-primary" : "text-muted-foreground",
              ].join(" ")}
            >
              {rule.ok ? (
                <Check className="h-3 w-3" aria-hidden="true" />
              ) : (
                <span
                  aria-hidden="true"
                  className="mx-0.5 inline-block h-1.5 w-1.5 rounded-full bg-current opacity-45"
                />
              )}
              <span>{rule.label}</span>
            </span>
          ))}
        </div>
      </div>
      <PasswordField
        id="account-confirm-password"
        label="确认新密码"
        placeholder="再次输入新密码"
        value={confirmPassword}
        onChange={setConfirmPassword}
        autoComplete="new-password"
      />
      {error ? (
        <p className="text-sm text-destructive" role="alert" aria-live="assertive">
          {error}
        </p>
      ) : null}
    </form>
  );

  if (isMobile) {
    return (
      <Drawer
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !isSubmitting) onClose();
        }}
      >
        <DrawerContent className="max-h-[85vh] bg-background text-foreground">
          <DrawerHeader>
            <DrawerTitle>修改密码</DrawerTitle>
          </DrawerHeader>
          <div className="overflow-y-auto px-4 py-2">{body}</div>
          <DrawerFooter>
            <Button
              type="submit"
              form={formId}
              className="min-h-11 w-full"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              确认修改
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
        if (!nextOpen && !isSubmitting) onClose();
      }}
    >
      <DialogContent className="max-w-md bg-background text-foreground">
        <DialogHeader>
          <DialogTitle>修改密码</DialogTitle>
        </DialogHeader>
        {body}
        <DialogFooter className="gap-2 sm:justify-end">
          <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose}>
            取消
          </Button>
          <Button
            type="submit"
            form={formId}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
            ) : null}
            确认修改
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
