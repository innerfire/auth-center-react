import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type React from "react";
import { blobToDataUrl, validateAvatarFile } from "../utils";

export interface UseAvatarCropperOptions {
  open?: boolean;
  outputSize?: number;
  stageSize?: number;
  onCropped?: (blob: Blob) => void;
  onError?: (message: string) => void;
}

export interface AvatarCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const DEFAULT_OUTPUT_SIZE = 512;
const DEFAULT_STAGE_SIZE = 240;

function computeCropBaseSize(
  naturalWidth: number,
  naturalHeight: number,
  stageSize: number,
): { width: number; height: number } {
  const aspect = naturalWidth / naturalHeight;
  if (aspect > 1) {
    return { width: stageSize, height: stageSize / aspect };
  }
  return { width: stageSize * aspect, height: stageSize };
}

function drawCropToCanvas(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  stageRect: AvatarCropRect,
  canvasSize: number,
  stageSize: number,
): void {
  const ratio = canvasSize / stageSize;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvasSize, canvasSize);
  context.drawImage(
    image,
    stageRect.x * ratio,
    stageRect.y * ratio,
    stageRect.width * ratio,
    stageRect.height * ratio,
  );
}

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
  const [transform, setTransform] = useState({
    scale: 1,
    offset: { x: 0, y: 0 },
  });
  const [dragging, setDragging] = useState(false);
  const [cropping, setCropping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const { scale, offset } = transform;

  const setScale = useCallback<React.Dispatch<React.SetStateAction<number>>>(
    (action) => {
      setTransform((prev) => {
        const nextScale = typeof action === "function" ? action(prev.scale) : action;
        if (!Number.isFinite(nextScale) || nextScale <= 0) return prev;
        if (prev.scale > 0 && nextScale !== prev.scale) {
          const ratio = nextScale / prev.scale;
          return {
            scale: nextScale,
            offset: {
              x: prev.offset.x * ratio,
              y: prev.offset.y * ratio,
            },
          };
        }
        return { ...prev, scale: nextScale };
      });
    },
    [],
  );

  const reset = useCallback(() => {
    setPreview(null);
    setImage(null);
    setTransform({ scale: 1, offset: { x: 0, y: 0 } });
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
          setTransform({ scale: 1, offset: { x: 0, y: 0 } });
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

  const baseSize = useMemo(
    () =>
      image && image.naturalWidth > 0 && image.naturalHeight > 0
        ? computeCropBaseSize(image.naturalWidth, image.naturalHeight, stageSize)
        : null,
    [image, stageSize],
  );

  const stageRect = useMemo<AvatarCropRect | null>(() => {
    if (!baseSize) return null;
    const width = baseSize.width * scale;
    const height = baseSize.height * scale;
    return {
      x: (stageSize - width) / 2 + offset.x,
      y: (stageSize - height) / 2 + offset.y,
      width,
      height,
    };
  }, [baseSize, offset.x, offset.y, scale, stageSize]);

  const renderPreview = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (!canvas || !image || !stageRect) return;
      const dpr =
        typeof window !== "undefined" && window.devicePixelRatio > 0
          ? window.devicePixelRatio
          : 1;
      const pixelSize = Math.round(stageSize * dpr);
      if (canvas.width !== pixelSize) canvas.width = pixelSize;
      if (canvas.height !== pixelSize) canvas.height = pixelSize;
      const context = canvas.getContext("2d");
      if (!context) return;
      drawCropToCanvas(context, image, stageRect, pixelSize, stageSize);
    },
    [image, stageRect, stageSize],
  );

  const getCroppedBlob = useCallback(async (): Promise<Blob | null> => {
    if (!image || !stageRect) return null;
    const canvas = document.createElement("canvas");
    canvas.width = outputSize;
    canvas.height = outputSize;
    const context = canvas.getContext("2d");
    if (!context) return null;

    drawCropToCanvas(context, image, stageRect, outputSize, stageSize);

    return new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.92),
    );
  }, [image, outputSize, stageRect, stageSize]);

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
      setTransform((prev) => ({
        ...prev,
        offset: {
          x: dragStart.current.ox + event.clientX - dragStart.current.x,
          y: dragStart.current.oy + event.clientY - dragStart.current.y,
        },
      }));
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
    baseSize,
    stageSize,
    stageRect,
    renderPreview,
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
