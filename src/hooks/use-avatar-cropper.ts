import { useCallback, useEffect, useRef, useState } from "react";
import type React from "react";
import { blobToDataUrl, validateAvatarFile } from "../utils";

export interface UseAvatarCropperOptions {
  open?: boolean;
  outputSize?: number;
  stageSize?: number;
  onCropped?: (blob: Blob) => void;
  onError?: (message: string) => void;
}

const DEFAULT_OUTPUT_SIZE = 512;
const DEFAULT_STAGE_SIZE = 240;

/**
 * Pure headless 1:1 avatar image validation, pan/zoom interaction, and canvas cropper hook.
 */
export function useAvatarCropper(options: UseAvatarCropperOptions = {}) {
  const {
    open = true,
    outputSize = DEFAULT_OUTPUT_SIZE,
    stageSize = DEFAULT_STAGE_SIZE,
    onCropped,
    onError,
  } = options;

  const [preview, setPreview] = useState<string | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [cropping, setCropping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });

  const reset = useCallback(() => {
    setPreview(null);
    setImage(null);
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setDragging(false);
    setError(null);
  }, []);

  useEffect(() => {
    if (!open) return;
    reset();
  }, [open, reset]);

  const selectFile = useCallback(
    async (file: File): Promise<boolean> => {
      const validationError = validateAvatarFile(file);
      if (validationError) {
        setError(validationError);
        onError?.(validationError);
        return false;
      }

      setError(null);
      try {
        const dataUrl = await blobToDataUrl(file);
        const nextImage = new Image();
        nextImage.onload = () => {
          setImage(nextImage);
          setPreview(dataUrl);
          setScale(1);
          setOffset({ x: 0, y: 0 });
        };
        nextImage.onerror = () => {
          const msg = "无法读取图片，请重新选择";
          setError(msg);
          onError?.(msg);
        };
        nextImage.src = dataUrl;
        return true;
      } catch {
        const msg = "无法读取图片，请重新选择";
        setError(msg);
        onError?.(msg);
        return false;
      }
    },
    [onError],
  );

  const getCroppedBlob = useCallback(async (): Promise<Blob | null> => {
    if (!image) return null;
    const canvas = document.createElement("canvas");
    canvas.width = outputSize;
    canvas.height = outputSize;
    const context = canvas.getContext("2d");
    if (!context) return null;

    const imageAspect = image.naturalWidth / image.naturalHeight;
    let drawWidth: number;
    let drawHeight: number;
    if (imageAspect > 1) {
      drawHeight = outputSize * scale;
      drawWidth = drawHeight * imageAspect;
    } else {
      drawWidth = outputSize * scale;
      drawHeight = drawWidth / imageAspect;
    }

    const stageToOutput = outputSize / stageSize;
    const x = (outputSize - drawWidth) / 2 + offset.x * stageToOutput;
    const y = (outputSize - drawHeight) / 2 + offset.y * stageToOutput;
    context.drawImage(image, x, y, drawWidth, drawHeight);

    return new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.92),
    );
  }, [image, offset.x, offset.y, outputSize, scale, stageSize]);

  const crop = useCallback(async (): Promise<Blob | null> => {
    setCropping(true);
    try {
      const blob = await getCroppedBlob();
      if (!blob) {
        const msg = "裁剪失败，请重试";
        setError(msg);
        onError?.(msg);
        return null;
      }
      onCropped?.(blob);
      return blob;
    } finally {
      setCropping(false);
    }
  }, [getCroppedBlob, onCropped, onError]);

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      setDragging(true);
      dragStart.current = {
        x: event.clientX,
        y: event.clientY,
        ox: offset.x,
        oy: offset.y,
      };
      event.currentTarget.setPointerCapture?.(event.pointerId);
    },
    [offset.x, offset.y],
  );

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      if (!dragging) return;
      setOffset({
        x: dragStart.current.ox + event.clientX - dragStart.current.x,
        y: dragStart.current.oy + event.clientY - dragStart.current.y,
      });
    },
    [dragging],
  );

  const onPointerUp = useCallback((event: React.PointerEvent<HTMLElement>) => {
    setDragging(false);
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  }, []);

  const onPointerCancel = useCallback(() => {
    setDragging(false);
  }, []);

  return {
    preview,
    image,
    scale,
    setScale,
    offset,
    dragging,
    cropping,
    error,
    selectFile,
    reset,
    getCroppedBlob,
    crop,
    stageProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
    },
  };
}
