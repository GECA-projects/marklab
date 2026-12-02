import { del, get, put } from "@vercel/blob";

export interface StoredPdfResult {
  pathname: string;
  sizeBytes: number;
}

export interface StreamedPdfResult {
  stream: ReadableStream<Uint8Array>;
  contentType: string;
  sizeBytes: number;
}

/**
 * Storage adapter for private PDF files.
 * MVP uses Private Vercel Blob (OIDC via BLOB_STORE_ID + VERCEL_OIDC_TOKEN or BLOB_READ_WRITE_TOKEN).
 * Future switch to Cloudflare R2 only requires implementing these three functions against S3Client.
 */
export async function uploadPrivatePdf(
  pathname: string,
  buffer: Buffer,
): Promise<StoredPdfResult> {
  const result = await put(pathname, buffer, {
    access: "private",
    contentType: "application/pdf",
    addRandomSuffix: true,
  });
  return {
    pathname: result.pathname,
    sizeBytes: buffer.length,
  };
}

export async function getPrivatePdfStream(
  pathname: string,
): Promise<StreamedPdfResult | null> {
  const result = await get(pathname, { access: "private", useCache: false });
  if (!result || result.statusCode !== 200) {
    return null;
  }
  return {
    stream: result.stream,
    contentType: result.blob.contentType || "application/pdf",
    sizeBytes: result.blob.size,
  };
}

export async function deletePrivatePdf(pathname: string): Promise<void> {
  await del(pathname);
}
