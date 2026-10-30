import "server-only";
import sharp, { type Metadata } from "sharp";
import { ValidationError } from "@/server/errors";

// Uploaded product photos (ADR-035). The file type is decided by decoding the bytes, never by the
// name or the browser's MIME type. Every image is re-encoded: EXIF/GPS metadata is dropped, the
// orientation is applied, and the result is a WebP of at most MAX_EDGE pixels per side.

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const ACCEPTED_FORMATS = new Set(["jpeg", "png", "webp"]);
const MIN_EDGE = 200;
const MAX_EDGE = 1200;
/** Decoder guard against decompression bombs (~40 MP). */
const MAX_INPUT_PIXELS = 40_000_000;

export type ProcessedImage = { data: Buffer; contentType: "image/webp"; width: number; height: number };

function invalid(messageKey: string): ValidationError {
  return new ValidationError({ file: [`validation.${messageKey}`] }, messageKey);
}

export async function processProductImage(input: Buffer): Promise<ProcessedImage> {
  if (input.byteLength === 0) throw invalid("imageEmpty");
  if (input.byteLength > MAX_UPLOAD_BYTES) throw invalid("imageTooLarge");

  let meta: Metadata;
  try {
    meta = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
  } catch {
    throw invalid("imageUnreadable");
  }
  if (!meta.format || !ACCEPTED_FORMATS.has(meta.format)) throw invalid("imageType");
  if ((meta.width ?? 0) < MIN_EDGE || (meta.height ?? 0) < MIN_EDGE) throw invalid("imageTooSmall");

  try {
    const { data, info } = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, animated: false })
      .rotate()
      .resize(MAX_EDGE, MAX_EDGE, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    return { data, contentType: "image/webp", width: info.width, height: info.height };
  } catch {
    throw invalid("imageUnreadable");
  }
}
