import { MAX_SCREENSHOT_BYTES } from "@/lib/schemas/bug-report";

const MAX_LONGEST_SIDE_PX = 1600;
const JPEG_QUALITY = 0.8;

export interface ProcessedScreenshot {
  id: string;
  file: File;
  previewUrl: string;
  name: string;
  sizeBytes: number;
}

/**
 * Downscales an image file on a canvas so its longest side is <= 1600 px and
 * re-encodes as JPEG ~0.8 quality. Re-encoding on canvas strips EXIF/GPS metadata
 * and keeps uploads compact.
 */
export async function processScreenshotFile(inputFile: File): Promise<ProcessedScreenshot> {
  if (!inputFile.type.startsWith("image/")) {
    throw new Error("Please select an image file (JPEG, PNG, or WebP).");
  }

  const objectUrl = URL.createObjectURL(inputFile);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode the selected image."));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (srcW <= 0 || srcH <= 0) {
      throw new Error("Image has invalid dimensions.");
    }

    const scale = Math.min(1, MAX_LONGEST_SIDE_PX / Math.max(srcW, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas image processing is unavailable in this browser.");
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error("Failed to encode screenshot."));
        },
        "image/jpeg",
        JPEG_QUALITY,
      );
    });

    if (blob.size > MAX_SCREENSHOT_BYTES) {
      throw new Error("Screenshot is still larger than 1.2 MB after compression.");
    }

    const cleanName = inputFile.name.replace(/\.[^.]+$/, "") || "screenshot";
    const file = new File([blob], `${cleanName}.jpg`, { type: "image/jpeg" });
    const previewUrl = URL.createObjectURL(file);

    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      file,
      previewUrl,
      name: file.name,
      sizeBytes: file.size,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
