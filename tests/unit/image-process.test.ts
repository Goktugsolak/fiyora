import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { ValidationError } from "@/server/errors";
import { MAX_UPLOAD_BYTES, processProductImage } from "@/server/images/process";

const solid = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: { r: 40, g: 110, b: 120 } } });

async function rejectsWith(input: Buffer, messageKey: string) {
  const error = await processProductImage(input).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ValidationError);
  expect((error as ValidationError).messageKey).toBe(messageKey);
}

describe("processProductImage (seller uploads)", () => {
  it("re-encodes JPEG/PNG to WebP and limits the longest edge to 1200 px", async () => {
    const out = await processProductImage(await solid(3000, 1500).jpeg().toBuffer());
    expect(out.contentType).toBe("image/webp");
    expect([out.width, out.height]).toEqual([1200, 600]);
    expect((await sharp(out.data).metadata()).format).toBe("webp");

    const small = await processProductImage(await solid(400, 300).png().toBuffer());
    expect([small.width, small.height]).toEqual([400, 300]); // never enlarged
  });

  it("drops EXIF metadata such as GPS and camera data", async () => {
    const withExif = await solid(800, 600)
      .jpeg()
      .withExif({ IFD0: { Make: "TestCam", Copyright: "gizli" } })
      .toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();
    const out = await processProductImage(withExif);
    expect((await sharp(out.data).metadata()).exif).toBeUndefined();
  });

  it("decides the type from the bytes, not the file name", async () => {
    await rejectsWith(
      Buffer.from(
        "<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><rect width='400' height='400'/></svg>",
      ),
      "imageType",
    );
    await rejectsWith(Buffer.from("not an image at all"), "imageUnreadable");
    await rejectsWith(await solid(300, 300).gif().toBuffer(), "imageType");
  });

  it("rejects empty, oversized and tiny images", async () => {
    await rejectsWith(Buffer.alloc(0), "imageEmpty");
    await rejectsWith(Buffer.alloc(MAX_UPLOAD_BYTES + 1), "imageTooLarge");
    await rejectsWith(await solid(150, 600).png().toBuffer(), "imageTooSmall");
  });
});
