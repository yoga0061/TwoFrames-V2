import { createHmac } from "node:crypto";
import type { LiveSpaceRole } from "@/types/liveSpaces";

export interface LiveKitConfig {
  url: string;
  apiKey: string;
  apiSecret: string;
}

export function getLiveKitConfig(): LiveKitConfig | null {
  const url =
    process.env.LIVEKIT_URL?.trim() ||
    process.env.NEXT_PUBLIC_LIVEKIT_URL?.trim();
  const apiKey = process.env.LIVEKIT_API_KEY?.trim();
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim();

  if (!url || !apiKey || !apiSecret) {
    return null;
  }
  return { url, apiKey, apiSecret };
}

export function isLiveKitConfigured(): boolean {
  return getLiveKitConfig() !== null;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

/**
 * Generates a short-lived LiveKit HS256 JWT access token purely on the server.
 * Zero external dependencies and never exposes LIVEKIT_API_SECRET to clients.
 */
export function mintLiveKitToken(params: {
  config: LiveKitConfig;
  roomName: string;
  identity: string;
  displayName: string;
  role: LiveSpaceRole;
  ttlSeconds?: number;
}): { token: string; expiresAt: number; canPublish: boolean } {
  const nowSec = Math.floor(Date.now() / 1000);
  const ttl = Math.min(Math.max(params.ttlSeconds ?? 3600, 300), 14400);
  const expiresAt = nowSec + ttl;

  const canPublish =
    params.role === "host" ||
    params.role === "co_host" ||
    params.role === "speaker";

  const header = { alg: "HS256", typ: "JWT" };
  const payload = {
    iss: params.config.apiKey,
    sub: params.identity,
    name: params.displayName,
    nbf: nowSec - 10,
    exp: expiresAt,
    metadata: JSON.stringify({ role: params.role }),
    video: {
      room: params.roomName,
      roomJoin: true,
      roomAdmin: params.role === "host",
      canPublish,
      canSubscribe: true,
      canPublishData: true,
      canPublishSources: canPublish ? ["microphone"] : [],
    },
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = createHmac("sha256", params.config.apiSecret)
    .update(signingInput)
    .digest();

  return {
    token: `${signingInput}.${base64UrlEncode(signature)}`,
    expiresAt,
    canPublish,
  };
}
