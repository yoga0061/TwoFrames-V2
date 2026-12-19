import test from "node:test";
import assert from "node:assert/strict";
import {
  formatAudioDuration,
  generateRoomInviteCode,
  MAX_CHAT_IMAGE_BYTES,
  MAX_CHAT_VOICE_BYTES,
  mergeAndSortMessages,
  normalizeInviteCode,
  shouldSendRoomPushNotification,
  validateRoomMediaFile,
} from "../roomsPure.ts";
import type { ChatMessage } from "../../types/rooms.ts";

test("validateRoomMediaFile validates image and voice MIME types and size limits", () => {
  assert.deepEqual(
    validateRoomMediaFile({ type: "image/jpeg", size: 500_000 }, "image"),
    { valid: true }
  );
  assert.equal(
    validateRoomMediaFile({ type: "application/pdf", size: 500_000 }, "image").valid,
    false
  );
  assert.equal(
    validateRoomMediaFile(
      { type: "image/png", size: MAX_CHAT_IMAGE_BYTES + 1 },
      "image"
    ).valid,
    false
  );

  assert.deepEqual(
    validateRoomMediaFile(
      { type: "audio/webm;codecs=opus", size: 120_000 },
      "voice"
    ),
    { valid: true }
  );
  assert.equal(
    validateRoomMediaFile({ type: "video/mp4", size: 120_000 }, "voice").valid,
    false
  );
  assert.equal(
    validateRoomMediaFile(
      { type: "audio/webm", size: MAX_CHAT_VOICE_BYTES + 1 },
      "voice"
    ).valid,
    false
  );
});

test("generateRoomInviteCode & normalizeInviteCode produce valid alphanumeric codes", () => {
  const code = generateRoomInviteCode(6);
  assert.equal(code.length, 6);
  assert.match(code, /^[A-Z0-9]{6}$/);
  assert.equal(normalizeInviteCode(" ab-9k 2z "), "AB9K2Z");
});

test("mergeAndSortMessages combines paginated history and latest messages chronologically without duplicates", () => {
  const mkMsg = (id: string, ms: number): ChatMessage =>
    ({
      id,
      roomId: "r1",
      senderId: "u1",
      senderName: "A",
      type: "text",
      text: id,
      reactions: {},
      readBy: ["u1"],
      createdAt: { toMillis: () => ms },
    }) as unknown as ChatMessage;

  const older = [mkMsg("m1", 1000), mkMsg("m2", 2000)];
  const latest = [mkMsg("m2", 2000), mkMsg("m3", 3000)];
  const merged = mergeAndSortMessages(older, latest);
  assert.deepEqual(
    merged.map((m) => m.id),
    ["m1", "m2", "m3"]
  );

  // Pending message with unresolved serverTimestamp (createdAt: null) stays at the END
  const pending = {
    id: "m4-pending",
    roomId: "r1",
    senderId: "u1",
    senderName: "A",
    type: "text",
    text: "Hello",
    reactions: {},
    readBy: ["u1"],
    createdAt: null,
  } as unknown as ChatMessage;
  const withPending = mergeAndSortMessages(older, [...latest, pending]);
  assert.deepEqual(
    withPending.map((m) => m.id),
    ["m1", "m2", "m3", "m4-pending"]
  );
});

test("shouldSendRoomPushNotification suppresses notifications when recipient is actively viewing the room or during cooldown", () => {
  const now = 1_000_000;

  // Actively viewing this room recently -> suppress
  assert.equal(
    shouldSendRoomPushNotification({
      recipientPresence: {
        online: true,
        activeRoomId: "room-1",
        lastSeenAt: { toMillis: () => now - 10_000 } as never,
      },
      roomId: "room-1",
      nowMs: now,
    }),
    false
  );

  // Viewing a DIFFERENT room -> allow
  assert.equal(
    shouldSendRoomPushNotification({
      recipientPresence: {
        online: true,
        activeRoomId: "room-2",
        lastSeenAt: { toMillis: () => now - 10_000 } as never,
      },
      roomId: "room-1",
      nowMs: now,
    }),
    true
  );

  // Rapid burst cooldown -> suppress
  assert.equal(
    shouldSendRoomPushNotification({
      recipientPresence: null,
      roomId: "room-1",
      nowMs: now,
      lastPushSentMs: now - 5_000,
      cooldownMs: 12_000,
    }),
    false
  );

  assert.equal(formatAudioDuration(65), "1:05");
});
