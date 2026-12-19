import { createHash, randomUUID } from "node:crypto";

export interface CloudinarySigningConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export function getCloudinarySigningConfig(): CloudinarySigningConfig | null {
  const cloudName =
    process.env.CLOUDINARY_CLOUD_NAME?.trim() ||
    process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    return null;
  }

  return { cloudName, apiKey, apiSecret };
}

export function isCloudinarySigningConfigured(): boolean {
  return getCloudinarySigningConfig() !== null;
}

/**
 * Builds a Cloudinary SHA-1 upload signature over alphabetically sorted params.
 * Runs exclusively on the server — CLOUDINARY_API_SECRET is never sent to browsers.
 */
export function buildCloudinarySignature(
  params: Record<string, string | number>,
  apiSecret: string
): string {
  const sorted = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1")
    .update(`${sorted}${apiSecret}`)
    .digest("hex");
}

export function createSignedAuthenticatedUploadParams(params: {
  config: CloudinarySigningConfig;
  scopeType: "couple" | "room";
  scopeId: string;
  kind: "image" | "voice";
}): {
  uploadUrl: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  publicId: string;
  type: "authenticated";
  resourceType: "image" | "video";
  signature: string;
} {
  const timestamp = Math.floor(Date.now() / 1000);
  const resourceType = params.kind === "voice" ? "video" : "image";
  const folderPrefix = params.scopeType === "couple" ? "couples" : "rooms";
  const folder = `twoframes/${folderPrefix}/${params.scopeId}/${params.kind}`;
  const publicId = `${params.kind}_${timestamp}_${randomUUID().slice(0, 8)}`;

  const signFields = {
    folder,
    public_id: publicId,
    timestamp,
    type: "authenticated",
  };

  const signature = buildCloudinarySignature(
    signFields,
    params.config.apiSecret
  );

  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${params.config.cloudName}/${resourceType}/upload`,
    apiKey: params.config.apiKey,
    timestamp,
    folder,
    publicId,
    type: "authenticated",
    resourceType,
    signature,
  };
}

/**
 * Generates a short-lived expiring signed delivery URL for authenticated Cloudinary assets.
 */
export function createExpiringSignedDeliveryUrl(params: {
  config: CloudinarySigningConfig;
  publicId: string;
  resourceType: "image" | "video";
  format?: string;
  expiresInSec?: number;
}): { url: string; expiresAt: number } {
  const expiresAt =
    Math.floor(Date.now() / 1000) + Math.min(Math.max(params.expiresInSec ?? 900, 60), 3600);
  const cleanId = params.publicId.replace(/^\/+/, "");
  const ext = params.format ? `.${params.format.replace(/^\./, "")}` : "";
  const toSign = `${cleanId}${ext}${expiresAt}${params.config.apiSecret}`;
  const token = createHash("sha256")
    .update(toSign)
    .digest("base64url")
    .slice(0, 24);

  const url = `https://res.cloudinary.com/${params.config.cloudName}/${params.resourceType}/authenticated/s--${token}--/v1/${cleanId}${ext}?_exp=${expiresAt}`;
  return { url, expiresAt };
}
