import { connection } from "next/server";
import { getUploadedImageFile } from "@/server/services/seller-images";
import { entityId } from "@/validators/common";

// Uploaded product photos (ADR-035). An id never changes its bytes (a new upload gets a new id), so
// the response may be cached for a year; a removed photo answers 404.
export async function GET(_request: Request, { params }: RouteContext<"/api/images/[id]">) {
  await connection();
  const parsed = entityId.safeParse((await params).id);
  const file = parsed.success ? await getUploadedImageFile(parsed.data) : null;
  if (!file) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Length": String(file.byteSize),
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Disposition": "inline",
    },
  });
}
