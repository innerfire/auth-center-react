"use client";

import * as React from "react";
import { Loader2, Upload } from "lucide-react";
import { useAvatarCropper } from "@innerfire/auth-center-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

export interface AvatarCropperDialogProps {
  open: boolean;
  onClose: () => void;
  onCropped: (blob: Blob) => void;
  onNotify?: (notice: { type: "success" | "error"; message: string }) => void;
}

export function AvatarCropperDialog({
  open,
  onClose,
  onCropped,
  onNotify,
}: AvatarCropperDialogProps) {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const previewCanvasRef = React.useRef<HTMLCanvasElement>(null);
  const [dragOver, setDragOver] = React.useState(false);
  const {
    preview,
    image,
    stageSize,
    stageRect,
    renderPreview,
    scale,
    setScale,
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
    onError: (message) => onNotify?.({ type: "error", message }),
  });

  React.useEffect(() => {
    renderPreview(previewCanvasRef.current);
  }, [renderPreview]);

  const handleConfirm = React.useCallback(() => {
    void crop();
  }, [crop]);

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
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !cropping) onClose();
        }}
      >
        <DialogContent className="max-w-md bg-background text-foreground">
          <DialogHeader>
            <DialogTitle>裁剪头像</DialogTitle>
          </DialogHeader>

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
              className={[
                "flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed px-4 py-9 text-center transition-colors",
                dragOver
                  ? "border-primary bg-primary/5"
                  : "border-border bg-muted/40",
              ].join(" ")}
            >
              <Upload className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
              <Button
                type="button"
                onClick={() => fileInputRef.current?.click()}
              >
                选择图片
              </Button>
              <p className="text-xs text-muted-foreground">
                支持拖拽或点击上传 JPG / PNG 图片
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div
                {...stageProps}
                className="relative mx-auto h-60 w-60 cursor-grab touch-none overflow-hidden rounded-none bg-background select-none active:cursor-grabbing"
                style={{ width: stageSize, height: stageSize }}
              >
                <canvas
                  ref={previewCanvasRef}
                  role="img"
                  aria-label="裁剪预览"
                  className="pointer-events-none block h-full w-full select-none"
                />
                <div
                  aria-hidden="true"
                  data-crop-frame="square"
                  className="pointer-events-none absolute inset-0 border-2 border-primary/80"
                >
                  <span className="absolute inset-y-0 left-1/3 right-1/3 border-x border-background/45" />
                  <span className="absolute inset-x-0 top-1/3 bottom-1/3 border-y border-background/45" />
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Label htmlFor="account-avatar-zoom" className="shrink-0 text-xs text-muted-foreground">
                  缩放
                </Label>
                <input
                  id="account-avatar-zoom"
                  type="range"
                  min={0.5}
                  max={4}
                  step={0.01}
                  value={scale}
                  onChange={(event) =>
                    setScale(Number.parseFloat(event.target.value))
                  }
                  aria-label="缩放比例"
                  className="h-2 w-full cursor-pointer accent-primary"
                />
                <span className="w-10 text-right text-xs text-muted-foreground">
                  {Math.round(scale * 100)}%
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  重选
                </Button>
              </div>
            </div>
          )}

          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}

          <DialogFooter className="gap-2 sm:justify-end">
            <Button type="button" variant="outline" disabled={cropping} onClick={onClose}>
              取消
            </Button>
            <Button
              type="button"
              disabled={!image || cropping}
              onClick={handleConfirm}
            >
              {cropping ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              确认裁剪
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
