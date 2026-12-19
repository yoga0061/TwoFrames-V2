import type { ChatMessage, ChatPresence } from "@/types/rooms";

export const MAX_CHAT_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB pre-compression limit
export const MAX_CHAT_VOICE_BYTES = 6 * 1024 * 1024; // 6 MB voice limit
export const MAX_CHAT_VOICE_DURATION_SEC = 120;

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const ALLOWED_VOICE_MIMES = new Set([
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
  "audio/x-m4a",
]);

export function validateRoomMediaFile(
  file: { type: string; size: number },
  kind: "image" | "voice"
): { valid: boolean; error?: string } {
  const baseType = (file.type || "").split(";")[0].trim().toLowerCase();

  if (file.size <= 0) {
    return { valid: false, error: "File is empty." };
  }

  if (kind === "image") {
    if (!ALLOWED_IMAGE_MIMES.has(baseType)) {
      return {
        valid: false,
        error: "Only JPG, PNG, WebP, or GIF images are supported.",
      };
    }
    if (file.size > MAX_CHAT_IMAGE_BYTES) {
      return {
        valid: false,
        error: "Image exceeds the 8 MB limit.",
      };
    }
    return { valid: true };
  }

  if (!ALLOWED_VOICE_MIMES.has(baseType) && !baseType.startsWith("audio/")) {
    return {
      valid: false,
      error: "Only audio recordings (WebM, MP4, OGG, MP3, WAV) are allowed.",
    };
  }
  if (file.size > MAX_CHAT_VOICE_BYTES) {
    return {
      valid: false,
      error: "Voice message exceeds the 6 MB size limit.",
    };
  }
  return { valid: true };
}

export function generateRoomInviteCode(length = 8): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    const bytes = new Uint8Array(length);
    globalThis.crypto.getRandomValues(bytes);
    let code = "";
    for (let i = 0; i < length; i++) {
      code += alphabet[bytes[i] % alphabet.length];
    }
    return code;
  }
  let code = "";
  for (let i = 0; i < length; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

export function normalizeInviteCode(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

export function extractTimestampMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === "number") return ts;
  if (
    typeof ts === "object" &&
    ts !== null &&
    "toMillis" in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === "function"
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

/**
 * Merges paginated older messages and live latest messages in strict chronological
 * order without duplicates. Pending messages whose serverTimestamp() has not resolved
 * yet (createdAt === null/undefined) sort to the END of the feed instead of 1970-01-01.
 */
export function mergeAndSortMessages(
  older: ChatMessage[],
  latest: ChatMessage[]
): ChatMessage[] {
  const map = new Map<string, ChatMessage>();
  older.forEach((m) => map.set(m.id, m));
  latest.forEach((m) => map.set(m.id, m));

  const sortMs = (m: ChatMessage): number => {
    const ms = extractTimestampMs(m.createdAt);
    return ms > 0 ? ms : Number.MAX_SAFE_INTEGER;
  };

  return Array.from(map.values()).sort((a, b) => {
    const diff = sortMs(a) - sortMs(b);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Prevents duplicate or annoying notifications when the recipient is actively
 * viewing the same room right now.
 */
export function shouldSendRoomPushNotification(params: {
  recipientPresence: Pick<ChatPresence, "online" | "activeRoomId" | "lastSeenAt"> | null;
  roomId: string;
  nowMs?: number;
  lastPushSentMs?: number | null;
  cooldownMs?: number;
}): boolean {
  const nowMs = params.nowMs ?? Date.now();
  const cooldownMs = params.cooldownMs ?? 15000;

  if (
    params.lastPushSentMs &&
    nowMs - params.lastPushSentMs < cooldownMs
  ) {
    return false;
  }

  const p = params.recipientPresence;
  if (p && p.online && p.activeRoomId === params.roomId) {
    const seenMs = extractTimestampMs(p.lastSeenAt);
    if (nowMs - seenMs <= 60000) {
      return false;
    }
  }

  return true;
}

export function formatAudioDuration(seconds: number | null | undefined): string {
  const safe = Math.max(0, Math.round(seconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = String(safe % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}
