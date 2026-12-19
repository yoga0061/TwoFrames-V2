import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { getFirebaseAuth, getFirebaseDb } from "./firebase";
import { createNotification } from "./playzone";
import { validateRoomMediaFile } from "./roomsPure";
import type {
  VoiceAlbum,
  VoiceRecording,
  VoiceReply,
} from "@/types/voiceRooms";

/**
 * Uploads private voice memories exclusively through the server-signed authenticated
 * Cloudinary endpoint (/api/media/sign-upload) — NEVER uses unsigned public presets.
 */
export async function uploadPrivateVoiceMemory(params: {
  coupleId: string;
  blob: Blob;
  mimeType: string;
}): Promise<{ storageAssetId: string; audioUrl: string; sizeBytes: number; format: string }> {
  const cleanMime = (params.mimeType || "audio/webm").split(";")[0].trim().toLowerCase();
  const check = validateRoomMediaFile({ type: cleanMime, size: params.blob.size }, "voice");
  if (!check.valid) {
    throw new Error(check.error || "Invalid voice recording.");
  }

  const auth = getFirebaseAuth();
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) {
    throw new Error("You must be signed in to upload a private voice memory.");
  }

  const signRes = await fetch("/api/media/sign-upload", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      scopeType: "couple",
      scopeId: params.coupleId,
      kind: "voice",
      mimeType: cleanMime,
      sizeBytes: params.blob.size,
    }),
  });

  if (!signRes.ok) {
    const err = (await signRes.json().catch(() => ({}))) as { error?: string };
    throw new Error(
      err.error ||
        "Private signed voice storage is not configured on the server yet. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, and FIREBASE_SERVICE_ACCOUNT_KEY."
    );
  }

  const signed = (await signRes.json()) as {
    uploadUrl: string;
    apiKey: string;
    timestamp: number;
    folder: string;
    publicId: string;
    type: string;
    signature: string;
  };

  const ext = cleanMime.includes("mp4")
    ? "m4a"
    : cleanMime.includes("ogg")
    ? "ogg"
    : cleanMime.includes("mpeg")
    ? "mp3"
    : "webm";

  const formData = new FormData();
  formData.append("file", new File([params.blob], `${signed.publicId}.${ext}`, { type: cleanMime }));
  formData.append("api_key", signed.apiKey);
  formData.append("timestamp", String(signed.timestamp));
  formData.append("folder", signed.folder);
  formData.append("public_id", signed.publicId);
  formData.append("type", signed.type);
  formData.append("signature", signed.signature);

  const upRes = await fetch(signed.uploadUrl, { method: "POST", body: formData });
  if (!upRes.ok) {
    throw new Error("Authenticated voice upload failed. Please retry.");
  }
  const uploaded = (await upRes.json()) as { public_id?: string; secure_url?: string };
  const storageAssetId = uploaded.public_id || `${signed.folder}/${signed.publicId}`;

  return {
    storageAssetId,
    audioUrl: uploaded.secure_url || "",
    sizeBytes: params.blob.size,
    format: ext,
  };
}

export async function requestSignedVoicePlaybackUrl(
  storageAssetId: string,
  format?: string
): Promise<string> {
  const auth = getFirebaseAuth();
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) throw new Error("Not authenticated.");

  const res = await fetch("/api/media/sign-url", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      publicId: storageAssetId,
      resourceType: "video",
      format,
      expiresInSec: 900,
    }),
  });
  if (!res.ok) {
    throw new Error("Could not authorize private audio playback.");
  }
  const data = (await res.json()) as { url: string };
  return data.url;
}

export async function createVoiceRecordingRecord(params: {
  coupleId: string;
  senderId: string;
  senderName: string;
  partnerId?: string;
  title: string;
  description?: string;
  category: string;
  storageAssetId: string;
  audioUrl: string;
  audioFormat: string;
  durationSec: number;
  fileSizeBytes: number;
  scheduledAt?: Date | null;
}): Promise<string> {
  const db = getFirebaseDb();
  const isScheduled = Boolean(
    params.scheduledAt && params.scheduledAt.getTime() > Date.now() + 60_000
  );
  const recipientIds = params.partnerId
    ? [params.senderId, params.partnerId]
    : [params.senderId];

  const ref = await addDoc(collection(db, "voice_recordings"), {
    coupleId: params.coupleId,
    senderId: params.senderId,
    senderName: params.senderName,
    recipientIds,
    title: params.title.trim(),
    description: params.description?.trim() || "",
    category: params.category,
    storageAssetId: params.storageAssetId,
    audioUrl: params.audioUrl,
    audioFormat: params.audioFormat,
    durationSec: params.durationSec,
    fileSizeBytes: params.fileSizeBytes,
    favouriteBy: [],
    listenedBy: [params.senderId],
    albumIds: [],
    scheduledAt:
      isScheduled && params.scheduledAt
        ? Timestamp.fromDate(params.scheduledAt)
        : null,
    status: isScheduled ? "scheduled" : "ready",
    accessPolicy: "couple_only",
    reactions: {},
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (params.partnerId && !isScheduled) {
    await createNotification({
      coupleId: params.coupleId,
      recipientId: params.partnerId,
      senderId: params.senderId,
      type: "chat_message",
      title: "New Voice Memory 💌",
      body: `${params.senderName} shared a private voice recording in Our Voice Rooms.`,
      category: "partner_activity",
      deepLink: "/voice",
    }).catch(() => {});
  }

  return ref.id;
}

export function subscribeToVoiceRecordings(
  coupleId: string,
  callback: (items: VoiceRecording[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(
    collection(db, "voice_recordings"),
    where("coupleId", "==", coupleId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as VoiceRecording)
        .sort((a, b) => {
          const aMs = a.createdAt && typeof (a.createdAt as { toMillis?: () => number }).toMillis === "function" ? (a.createdAt as { toMillis: () => number }).toMillis() : 0;
          const bMs = b.createdAt && typeof (b.createdAt as { toMillis?: () => number }).toMillis === "function" ? (b.createdAt as { toMillis: () => number }).toMillis() : 0;
          return bMs - aMs;
        });
      callback(items);
    },
    (err) => {
      console.warn("Voice recordings subscription warning:", err.code);
      onError?.(err);
    }
  );
}

export function subscribeToVoiceAlbums(
  coupleId: string,
  callback: (albums: VoiceAlbum[]) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(
    collection(db, "voice_albums"),
    where("coupleId", "==", coupleId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const albums = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as VoiceAlbum)
        .sort((a, b) => {
          const aMs = a.updatedAt && typeof (a.updatedAt as { toMillis?: () => number }).toMillis === "function" ? (a.updatedAt as { toMillis: () => number }).toMillis() : 0;
          const bMs = b.updatedAt && typeof (b.updatedAt as { toMillis?: () => number }).toMillis === "function" ? (b.updatedAt as { toMillis: () => number }).toMillis() : 0;
          return bMs - aMs;
        });
      callback(albums);
    },
    (err) => console.warn("Voice albums warning:", err.code)
  );
}

export function subscribeToVoiceReplies(
  recordingId: string,
  coupleId: string,
  callback: (replies: VoiceReply[]) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(
    collection(db, "voice_replies"),
    where("recordingId", "==", recordingId),
    where("coupleId", "==", coupleId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const replies = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as VoiceReply)
        .sort((a, b) => {
          const aMs = a.createdAt && typeof (a.createdAt as { toMillis?: () => number }).toMillis === "function" ? (a.createdAt as { toMillis: () => number }).toMillis() : 0;
          const bMs = b.createdAt && typeof (b.createdAt as { toMillis?: () => number }).toMillis === "function" ? (b.createdAt as { toMillis: () => number }).toMillis() : 0;
          return aMs - bMs;
        });
      callback(replies);
    },
    (err) => console.warn("Voice replies warning:", err.code)
  );
}

export async function toggleVoiceFavourite(
  recordingId: string,
  userId: string,
  isFav: boolean
): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, "voice_recordings", recordingId), {
    favouriteBy: isFav ? arrayRemove(userId) : arrayUnion(userId),
    updatedAt: serverTimestamp(),
  });
}

export async function markVoiceRecordingListened(
  recordingId: string,
  userId: string
): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, "voice_recordings", recordingId), {
    listenedBy: arrayUnion(userId),
  }).catch(() => {});
}

export async function toggleVoiceReaction(
  recordingId: string,
  emoji: string,
  userId: string
): Promise<void> {
  const db = getFirebaseDb();
  const ref = doc(db, "voice_recordings", recordingId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const data = snap.data() as VoiceRecording;
    const reactions = { ...(data.reactions || {}) };
    const set = new Set(reactions[emoji] || []);
    if (set.has(userId)) set.delete(userId);
    else set.add(userId);
    if (set.size === 0) delete reactions[emoji];
    else reactions[emoji] = Array.from(set);
    tx.update(ref, { reactions, updatedAt: serverTimestamp() });
  });
}

export async function addVoiceTextReply(params: {
  recordingId: string;
  coupleId: string;
  senderId: string;
  senderName: string;
  recipientId?: string;
  text: string;
}): Promise<void> {
  const db = getFirebaseDb();
  await addDoc(collection(db, "voice_replies"), {
    recordingId: params.recordingId,
    coupleId: params.coupleId,
    senderId: params.senderId,
    senderName: params.senderName,
    kind: "text",
    text: params.text.trim(),
    audioUrl: null,
    durationSec: null,
    createdAt: serverTimestamp(),
  });
  if (params.recipientId && params.recipientId !== params.senderId) {
    await createNotification({
      coupleId: params.coupleId,
      recipientId: params.recipientId,
      senderId: params.senderId,
      type: "message_reply",
      title: "Reply to your voice memory 💌",
      body: `${params.senderName} replied to your recording.`,
      category: "partner_activity",
      deepLink: "/voice",
    }).catch(() => {});
  }
}

export async function createVoiceAlbum(params: {
  coupleId: string;
  name: string;
  emoji: string;
  createdBy: string;
}): Promise<string> {
  const db = getFirebaseDb();
  const ref = await addDoc(collection(db, "voice_albums"), {
    coupleId: params.coupleId,
    name: params.name.trim(),
    emoji: params.emoji || "💌",
    createdBy: params.createdBy,
    recordingIds: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function toggleRecordingInAlbum(
  albumId: string,
  recordingId: string,
  add: boolean
): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, "voice_albums", albumId), {
    recordingIds: add ? arrayUnion(recordingId) : arrayRemove(recordingId),
    updatedAt: serverTimestamp(),
  });
  await updateDoc(doc(db, "voice_recordings", recordingId), {
    albumIds: add ? arrayUnion(albumId) : arrayRemove(albumId),
    updatedAt: serverTimestamp(),
  });
}

export async function cancelScheduledVoiceMessage(recordingId: string): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, "voice_recordings", recordingId), {
    status: "cancelled",
    updatedAt: serverTimestamp(),
  });
}

export async function deleteVoiceRecording(recordingId: string): Promise<void> {
  const db = getFirebaseDb();
  await deleteDoc(doc(db, "voice_recordings", recordingId));
}
