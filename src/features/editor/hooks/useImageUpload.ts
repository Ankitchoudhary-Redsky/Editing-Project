import { useRef } from "react";
import type { UseImageUploadOptions } from "../model/types";
import { hasTransparentPixels } from "../operations/removeImageBackground";
import { fitImageInsideCanvas, loadLocalImage } from "../operations/loadLocalImage";

export function useImageUpload({
  canvasRef,
  imageObjectRef,
  imageSourceRef,
  suppressHistoryRef,
  selectedFilterRef,
  filterIntensityRef,
  backgroundRemovedRef,
  backgroundColorRef,
  resetTables,
  resetDrawing,
  setBackgroundRemoved,
  setBackgroundColor,
  setIsRemovingBackground,
  setBackgroundProgress,
  setSelectedFilter,
  setFilterIntensity,
  setDimensions,
  setResizeDimensions,
  setHasDocument,
  setImageThumbnail,
  setBrightness,
  setContrast,
  setSaturation,
  setZoom,
  resizeDisplay,
  initializeHistory,
  syncObjects,
  setNotice,
  setDraggingFile,
  markUserInteractionBeforeDraftLoad,
  beforeAddImage,
  beforeReplaceCanvas,
  onUploadedImage,
}: UseImageUploadOptions) {
  const uploadRequestRef = useRef(0);

  return async function uploadFile(
    file?: File,
    onProgress?: (progress: number) => void,
    options?: { replaceExisting?: boolean },
  ): Promise<string | null> {
    if (!file) return null;
    const requestId = ++uploadRequestRef.current;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      const message = "Choose a PNG, JPG, or WebP image.";
      setNotice(message);
      return message;
    }
    if (file.size > 30 * 1024 * 1024) {
      const message = "Images must be smaller than 30 MB.";
      setNotice(message);
      return message;
    }
    markUserInteractionBeforeDraftLoad();

    try {
      const { image, source, thumbnail } = await loadLocalImage(
        file,
        (progress) => onProgress?.(Math.min(95, Math.round(progress * 0.95))),
      );
      if (requestId !== uploadRequestRef.current) return null;
      const alreadyTransparent = await hasTransparentPixels(source);
      if (requestId !== uploadRequestRef.current) return null;
      backgroundRemovedRef.current = alreadyTransparent;
      backgroundColorRef.current = "#ffffff";
      setBackgroundRemoved(alreadyTransparent);
      setBackgroundColor("#ffffff");
      setIsRemovingBackground(false);
      setBackgroundProgress("");
      const canvas = canvasRef.current;
      if (!canvas) return null;

      if (options?.replaceExisting) await beforeReplaceCanvas?.();
      else await beforeAddImage?.();
      if (requestId !== uploadRequestRef.current) return null;
      if (options?.replaceExisting && imageObjectRef.current) {
        if (canvas.getActiveObject() === imageObjectRef.current) {
          canvas.discardActiveObject();
        }
        canvas.remove(imageObjectRef.current);
        imageObjectRef.current = null;
        imageSourceRef.current = "";
      }
      const hasExistingCanvasImage = canvas.getObjects().some(
        (object) =>
          object.type === "image" ||
          object.get("isBaseImage") === true ||
          object.get("isLibraryImage") === true,
      )
      const isFirstImage = !hasExistingCanvasImage
      const becomesBaseImage = !imageObjectRef.current
      suppressHistoryRef.current = true
      const hasLayout = canvas.getObjects().some((object) =>
        String(object.get("name") ?? "").startsWith("layout-"),
      )
      let pageWidth = canvas.getWidth();
      let pageHeight = canvas.getHeight();
      if (isFirstImage && !hasLayout && !options?.replaceExisting) {
        canvas.clear();
        canvas.set('clipPath', undefined);
        resetTables();
        resetDrawing();
      }
      if (isFirstImage && !hasLayout) {
        pageWidth = image.width ?? pageWidth;
        pageHeight = image.height ?? pageHeight;
        canvas.setDimensions({ width: pageWidth, height: pageHeight });
        setDimensions({ width: pageWidth, height: pageHeight });
        setResizeDimensions(pageWidth, pageHeight);
      }
      canvas.backgroundColor = "rgba(0,0,0,0)";
      fitImageInsideCanvas(image, pageWidth, pageHeight);
      image.set({
        isBaseImage: becomesBaseImage,
        selectable: true,
        evented: true,
        lockMovementX: false,
        lockMovementY: false,
        lockScalingX: false,
        lockScalingY: false,
        lockRotation: true,
      });
      image.set(
        "name",
        file.name.replace(/\.[^.]+$/, "").slice(0, 24) || "Image",
      );
      canvas.add(image)
      if (becomesBaseImage) {
        imageObjectRef.current = image
        imageSourceRef.current = source
      }
      canvas.setActiveObject(image);
      canvas.requestRenderAll();
      if (becomesBaseImage) {
        selectedFilterRef.current = "original"
        filterIntensityRef.current = 100
        setSelectedFilter("original")
        setFilterIntensity(100)
        setImageThumbnail(thumbnail)
        setBrightness(0)
        setContrast(0)
        setSaturation(0)
        setZoom(1)
        initializeHistory(canvas)
      }
      setHasDocument(true);
      resizeDisplay();
      suppressHistoryRef.current = false
      syncObjects();
      onProgress?.(100);
      if (onUploadedImage) {
        void Promise.resolve()
          .then(() => onUploadedImage(file))
          .catch((error: unknown) => {
            if (requestId !== uploadRequestRef.current) return;
            const message = error instanceof Error
              ? error.message
              : "The shared image upload failed.";
            setNotice(`Image is ready locally, but cloud saving failed: ${message}`);
          });
      }
    } catch (error) {
      if (requestId === uploadRequestRef.current) {
        const message =
          error instanceof Error
            ? error.message
            : "The image could not be opened. Try another file.";
        setNotice(message);
        return message;
      }
    } finally {
      if (requestId === uploadRequestRef.current) {
        suppressHistoryRef.current = false;
        setDraggingFile(false);
      }
    }
    return null;
  };
}
