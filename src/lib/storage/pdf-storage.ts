import { del, get, put } from "@vercel/blob";

export interface StoredAssetResult {
  pathname: string;
  sizeBytes: number;
}

export interface StreamedAssetResult {
  stream: ReadableStream<Uint8Array>;
  contentType: string;
  sizeBytes: number;
}

export type StoredPdfResult = StoredAssetResult;
export type StreamedPdfResult = StreamedAssetResult;

/**
 * Storage adapter for private uploaded files (PDFs and private signature assets).
 * MVP uses Private Vercel Blob (OIDC via BLOB_STORE_ID + VERCEL_OIDC_TOKEN or BLOB_READ_WRITE_TOKEN).
 * Future switch to Cloudflare R2 only requires implementing these helpers against S3Client.
 */
export async function uploadPrivateAsset(
  pathname: string,
  buffer: Buffer,
  contentType: string,
): Promise<StoredAssetResult> {
  const result = await put(pathname, buffer, {
    access: "private",
    contentType,
    addRandomSuffix: true,
  });
  return {
    pathname: result.pathname,
    sizeBytes: buffer.length,
  };
}

export async function getPrivateAssetStream(
  pathname: string,
  fallbackContentType = "application/octet-stream",
): Promise<StreamedAssetResult | null> {
  const result = await get(pathname, { access: "private", useCache: false });
  if (!result || result.statusCode !== 200) {
    return null;
  }
  return {
    stream: result.stream,
    contentType: result.blob.contentType || fallbackContentType,
    sizeBytes: result.blob.size,
  };
}

export async function deletePrivateAsset(pathname: string): Promise<void> {
  await del(pathname);
}

export async function uploadPrivatePdf(
  pathname: string,
  buffer: Buffer,
): Promise<StoredPdfResult> {
  return uploadPrivateAsset(pathname, buffer, "application/pdf");
}

export async function getPrivatePdfStream(
  pathname: string,
): Promise<StreamedPdfResult | null> {
  return getPrivateAssetStream(pathname, "application/pdf");
}

export async function deletePrivatePdf(pathname: string): Promise<void> {
  return deletePrivateAsset(pathname);
}
