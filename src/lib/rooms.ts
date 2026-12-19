import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from "firebase/firestore";
import { getFirebaseDb } from "./firebase";
import { createNotification } from "./playzone";
import {
  generateRoomInviteCode,
  mergeAndSortMessages,
  normalizeInviteCode,
  shouldSendRoomPushNotification,
} from "./roomsPure";
import type {
  ChatAttachment,
  ChatGameInviteRef,
  ChatMessage,
  ChatMessageType,
  ChatPresence,
  ChatReplyRef,
  ChatRoom,
  ChatRoomMember,
  ChatRoomSettings,
  ChatTypingStatus,
  ChatVirtualGift,
  RoomActivityEntry,
  RoomBackgroundId,
  RoomRole,
  RoomThemeId,
} from "@/types/rooms";

const lastPushSentByRoom = new Map<string, number>();

function makeActivityEntry(text: string, actorName: string): RoomActivityEntry {
  return {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    text,
    actorName,
    createdAtMs: Date.now(),
  };
}

// ── Room Creation & Invite Management ──

export async function createPrivateRoom(params: {
  ownerId: string;
  ownerName: string;
  ownerAvatar?: string | null;
  name: string;
  description: string;
  avatarUrl?: string | null;
  theme?: RoomThemeId;
  isPrivate?: boolean;
  coupleId?: string | null;
  partnerId?: string;
  partnerName?: string;
  invitePartner?: boolean;
}): Promise<{ roomId: string; inviteCode: string }> {
  const db = getFirebaseDb();
  const cleanName = params.name.trim();
  if (!cleanName) throw new Error("Room name is required.");

  const inviteCode = generateRoomInviteCode(6);
  const shouldIncludePartner = Boolean(params.invitePartner && params.partnerId);
  const memberIds =
    shouldIncludePartner && params.partnerId
      ? [params.ownerId, params.partnerId]
      : [params.ownerId];

  const theme: RoomThemeId = params.theme || "romantic_rose";

  const roomRef = await addDoc(collection(db, "chat_rooms"), {
    name: cleanName,
    description: params.description.trim() || "Private TwoFrames space",
    avatarUrl: params.avatarUrl || null,
    inviteCode,
    isPrivate: params.isPrivate ?? true,
    coupleId: params.coupleId || null,
    ownerId: params.ownerId,
    memberIds,
    theme,
    customBackground: "default" as RoomBackgroundId,
    customBackgroundUrl: null,
    pinnedMessageId: null,
    lastMessageText: "Private room created ✨",
    lastMessageSenderId: params.ownerId,
    lastMessageAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const roomId = roomRef.id;

  // Save invite lookup doc
  await setDoc(doc(db, "chat_room_invites", inviteCode), {
    code: inviteCode,
    roomId,
    roomName: cleanName,
    createdBy: params.ownerId,
    coupleId: params.coupleId || null,
    active: true,
    createdAt: serverTimestamp(),
  });

  // Owner membership record
  await setDoc(doc(db, "chat_room_members", `${roomId}_${params.ownerId}`), {
    id: `${roomId}_${params.ownerId}`,
    roomId,
    userId: params.ownerId,
    name: params.ownerName,
    avatarUrl: params.ownerAvatar || null,
    role: "owner" as RoomRole,
    joinedAt: serverTimestamp(),
    lastReadAt: serverTimestamp(),
    unreadCount: 0,
  });

  // Optional partner membership record + notification
  if (shouldIncludePartner && params.partnerId) {
    await setDoc(
      doc(db, "chat_room_members", `${roomId}_${params.partnerId}`),
      {
        id: `${roomId}_${params.partnerId}`,
        roomId,
        userId: params.partnerId,
        name: params.partnerName || "Partner",
        avatarUrl: null,
        role: "member" as RoomRole,
        joinedAt: serverTimestamp(),
        lastReadAt: null,
        unreadCount: 1,
      }
    );

    if (params.coupleId) {
      await createNotification({
        coupleId: params.coupleId,
        recipientId: params.partnerId,
        senderId: params.ownerId,
        type: "room_invite",
        title: `Invited to "${cleanName}" 💬`,
        body: `${params.ownerName} created a private chat room for you two.`,
        category: "partner_activity",
        deepLink: `/rooms?room=${roomId}`,
        roomId,
      }).catch(() => {});
    }
  }

  // Room settings + shared notes + initial activity entry
  await setDoc(doc(db, "chat_room_settings", roomId), {
    roomId,
    sharedNotes: "",
    theme,
    customBackground: "default",
    customBackgroundUrl: null,
    allowMemberEditDelete: true,
    activityLog: [
      makeActivityEntry(`Created private room "${cleanName}"`, params.ownerName),
    ],
    updatedAt: serverTimestamp(),
  });

  // Welcome system message
  await addDoc(collection(db, "chat_messages"), {
    roomId,
    senderId: params.ownerId,
    senderName: params.ownerName,
    senderAvatar: params.ownerAvatar || null,
    type: "system" as ChatMessageType,
    text: `${params.ownerName} opened "${cleanName}". Share invite code ${inviteCode} with your partner anytime.`,
    replyTo: null,
    attachmentUrl: null,
    attachmentId: null,
    audioDurationSec: null,
    gameInvite: null,
    gift: null,
    reactions: {},
    readBy: [params.ownerId],
    deleted: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return { roomId, inviteCode };
}

export async function joinRoomByInviteCode(params: {
  code: string;
  userId: string;
  userName: string;
  userAvatar?: string | null;
}): Promise<{ roomId: string; roomName: string }> {
  const db = getFirebaseDb();
  const normalized = normalizeInviteCode(params.code);
  if (normalized.length < 4) {
    throw new Error("Enter a valid room invite code.");
  }

  const inviteSnap = await getDoc(doc(db, "chat_room_invites", normalized));
  if (!inviteSnap.exists()) {
    throw new Error("Invite code not found. Double-check the code with your partner.");
  }

  const invite = inviteSnap.data() as {
    code: string;
    roomId: string;
    roomName: string;
    createdBy: string;
    coupleId?: string | null;
    active: boolean;
  };

  if (!invite.active) {
    throw new Error("This invite code is no longer active.");
  }

  const memberRef = doc(db, "chat_room_members", `${invite.roomId}_${params.userId}`);
  const existingMember = await getDoc(memberRef).catch(() => null);
  const alreadyMember = existingMember?.exists();

  if (!alreadyMember) {
    // Atomically write membership doc and append to chat_rooms.memberIds so
    // Firestore isRoomMember() never sees a half-joined user.
    const batch = writeBatch(db);
    batch.set(memberRef, {
      id: `${invite.roomId}_${params.userId}`,
      roomId: invite.roomId,
      userId: params.userId,
      name: params.userName,
      avatarUrl: params.userAvatar || null,
      role: "member" as RoomRole,
      joinCode: normalized,
      joinedAt: serverTimestamp(),
      lastReadAt: serverTimestamp(),
      unreadCount: 0,
    });
    batch.update(doc(db, "chat_rooms", invite.roomId), {
      memberIds: arrayUnion(params.userId),
      lastJoinCode: normalized,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    await addDoc(collection(db, "chat_messages"), {
      roomId: invite.roomId,
      senderId: params.userId,
      senderName: params.userName,
      senderAvatar: params.userAvatar || null,
      type: "system" as ChatMessageType,
      text: `${params.userName} joined the room ✨`,
      replyTo: null,
      attachmentUrl: null,
      attachmentId: null,
      audioDurationSec: null,
      gameInvite: null,
      gift: null,
      reactions: {},
      readBy: [params.userId],
      deleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await appendRoomActivity(
      invite.roomId,
      `${params.userName} joined via invite code`,
      params.userName
    );

    if (invite.coupleId && invite.createdBy !== params.userId) {
      await createNotification({
        coupleId: invite.coupleId,
        recipientId: invite.createdBy,
        senderId: params.userId,
        type: "room_joined",
        title: `${params.userName} joined "${invite.roomName}" 💕`,
        body: "Tap to jump into your private chat room.",
        category: "partner_activity",
        deepLink: `/rooms?room=${invite.roomId}`,
        roomId: invite.roomId,
      }).catch(() => {});
    }
  }

  return { roomId: invite.roomId, roomName: invite.roomName };
}

export async function leavePrivateRoom(params: {
  roomId: string;
  userId: string;
  userName: string;
}): Promise<void> {
  const db = getFirebaseDb();
  const roomRef = doc(db, "chat_rooms", params.roomId);
  const snap = await getDoc(roomRef);
  if (!snap.exists()) return;

  const room = snap.data() as ChatRoom;
  if (room.ownerId === params.userId && room.memberIds.length > 1) {
    throw new Error(
      "As the room owner, either delete the room or transfer ownership before leaving."
    );
  }

  await addDoc(collection(db, "chat_messages"), {
    roomId: params.roomId,
    senderId: params.userId,
    senderName: params.userName,
    senderAvatar: null,
    type: "system" as ChatMessageType,
    text: `${params.userName} left the room.`,
    replyTo: null,
    attachmentUrl: null,
    attachmentId: null,
    audioDurationSec: null,
    gameInvite: null,
    gift: null,
    reactions: {},
    readBy: [params.userId],
    deleted: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }).catch(() => {});

  await deleteDoc(
    doc(db, "chat_room_members", `${params.roomId}_${params.userId}`)
  ).catch(() => {});

  await updateDoc(roomRef, {
    memberIds: arrayRemove(params.userId),
    updatedAt: serverTimestamp(),
  });
}

export async function deletePrivateRoom(params: {
  roomId: string;
  inviteCode?: string;
  userId: string;
}): Promise<void> {
  const db = getFirebaseDb();
  if (params.inviteCode) {
    await deleteDoc(doc(db, "chat_room_invites", params.inviteCode)).catch(
      () => {}
    );
  }
  await deleteDoc(
    doc(db, "chat_room_members", `${params.roomId}_${params.userId}`)
  ).catch(() => {});
  await deleteDoc(doc(db, "chat_rooms", params.roomId));
}

export async function updateRoomMemberRole(params: {
  roomId: string;
  targetUserId: string;
  role: RoomRole;
}): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(
    doc(db, "chat_room_members", `${params.roomId}_${params.targetUserId}`),
    { role: params.role }
  );
}

// ── Realtime Subscriptions ──

export function subscribeToUserRooms(
  userId: string,
  callback: (rooms: ChatRoom[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(
    collection(db, "chat_rooms"),
    where("memberIds", "array-contains", userId),
    orderBy("updatedAt", "desc")
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map(
        (d) => ({ id: d.id, ...d.data() }) as ChatRoom
      );
      callback(list);
    },
    (err) => {
      console.warn("Rooms subscription error:", err);
      onError?.(err);
    }
  );
}

export function subscribeToRoomMembers(
  roomId: string,
  callback: (members: ChatRoomMember[]) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(
    collection(db, "chat_room_members"),
    where("roomId", "==", roomId)
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(
        snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ChatRoomMember)
      );
    },
    (err) => console.warn("Room members error:", err)
  );
}

export function subscribeToUserMemberships(
  userId: string,
  callback: (byRoomId: Record<string, ChatRoomMember>) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(
    collection(db, "chat_room_members"),
    where("userId", "==", userId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, ChatRoomMember> = {};
      snap.docs.forEach((d) => {
        const data = { id: d.id, ...d.data() } as ChatRoomMember;
        map[data.roomId] = data;
      });
      callback(map);
    },
    (err) => console.warn("User room memberships error:", err)
  );
}

export function subscribeToLatestMessages(
  roomId: string,
  pageSize: number,
  callback: (payload: {
    messages: ChatMessage[];
    oldestDoc: QueryDocumentSnapshot | null;
    hasMore: boolean;
  }) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  let activeFallbackUnsub: Unsubscribe | null = null;
  let cancelled = false;

  const primaryQ = query(
    collection(db, "chat_messages"),
    where("roomId", "==", roomId),
    orderBy("createdAt", "desc"),
    limit(pageSize)
  );

  const primaryUnsub = onSnapshot(
    primaryQ,
    (snap) => {
      const rawList = snap.docs.map(
        (d) => ({ id: d.id, ...d.data() }) as ChatMessage
      );
      const list = mergeAndSortMessages([], rawList);
      const oldestDoc =
        snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      callback({
        messages: list,
        oldestDoc,
        hasMore: snap.docs.length >= pageSize,
      });
    },
    (err) => {
      console.warn("Chat messages subscription error:", err.code);
      if (cancelled || activeFallbackUnsub) return;

      // Fallback when composite index is missing or pending timestamp ordering fails
      if (err.code === "failed-precondition") {
        const fallbackQ = query(
          collection(db, "chat_messages"),
          where("roomId", "==", roomId)
        );
        activeFallbackUnsub = onSnapshot(
          fallbackQ,
          (snap) => {
            const rawList = snap.docs.map(
              (d) => ({ id: d.id, ...d.data() }) as ChatMessage
            );
            const sorted = mergeAndSortMessages([], rawList);
            callback({
              messages: sorted.slice(-pageSize),
              oldestDoc: null,
              hasMore: false,
            });
          },
          (fallbackErr) => {
            console.warn("Chat messages fallback error:", fallbackErr.code);
            onError?.(fallbackErr);
          }
        );
        return;
      }

      onError?.(err);
    }
  );

  return () => {
    cancelled = true;
    primaryUnsub();
    if (activeFallbackUnsub) activeFallbackUnsub();
  };
}

export async function fetchOlderRoomMessages(params: {
  roomId: string;
  cursorDoc: QueryDocumentSnapshot;
  pageSize?: number;
}): Promise<{
  messages: ChatMessage[];
  oldestDoc: QueryDocumentSnapshot | null;
  hasMore: boolean;
}> {
  const db = getFirebaseDb();
  const size = params.pageSize ?? 25;
  const q = query(
    collection(db, "chat_messages"),
    where("roomId", "==", params.roomId),
    orderBy("createdAt", "desc"),
    startAfter(params.cursorDoc),
    limit(size)
  );
  const snap = await getDocs(q);
  const messages = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as ChatMessage)
    .reverse();
  const oldestDoc =
    snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
  return {
    messages,
    oldestDoc,
    hasMore: snap.docs.length >= size,
  };
}

export function subscribeToRoomSettings(
  roomId: string,
  callback: (settings: ChatRoomSettings | null) => void
): Unsubscribe {
  const db = getFirebaseDb();
  return onSnapshot(
    doc(db, "chat_room_settings", roomId),
    (snap) => {
      callback(snap.exists() ? (snap.data() as ChatRoomSettings) : null);
    },
    (err) => console.warn("Room settings error:", err)
  );
}

export function subscribeToRoomAttachments(
  roomId: string,
  callback: (items: ChatAttachment[]) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(
    collection(db, "chat_attachments"),
    where("roomId", "==", roomId),
    orderBy("createdAt", "desc"),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(
        snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ChatAttachment)
      );
    },
    (err) => console.warn("Room attachments error:", err)
  );
}

export function subscribeToRoomTyping(
  roomId: string,
  callback: (typingUsers: ChatTypingStatus[]) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(
    collection(db, "chat_typing_status"),
    where("roomId", "==", roomId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const active = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as ChatTypingStatus)
        .filter((t) => {
          if (!t.isTyping) return false;
          const ms =
            t.updatedAt && typeof t.updatedAt.toMillis === "function"
              ? t.updatedAt.toMillis()
              : now;
          return now - ms < 8000;
        });
      callback(active);
    },
    (err) => console.warn("Typing subscription error:", err)
  );
}

export function subscribeToUserPresence(
  userId: string,
  callback: (presence: ChatPresence | null) => void
): Unsubscribe {
  const db = getFirebaseDb();
  return onSnapshot(
    doc(db, "chat_presence", userId),
    (snap) => {
      callback(snap.exists() ? (snap.data() as ChatPresence) : null);
    },
    (err) => console.warn("Presence subscription error:", err)
  );
}

// ── Messaging Actions ──

export async function sendRoomMessage(params: {
  room: ChatRoom;
  senderId: string;
  senderName: string;
  senderAvatar?: string | null;
  type: ChatMessageType;
  text: string;
  replyTo?: ChatReplyRef | null;
  attachment?: {
    url: string;
    kind: "image" | "voice";
    mimeType: string;
    sizeBytes: number;
    durationSec?: number | null;
  };
  gameInvite?: ChatGameInviteRef | null;
  gift?: ChatVirtualGift | null;
}): Promise<string> {
  const db = getFirebaseDb();
  const cleanText = params.text.trim();
  if (
    params.type === "text" &&
    !cleanText &&
    !params.attachment &&
    !params.gameInvite &&
    !params.gift
  ) {
    throw new Error("Message cannot be empty.");
  }

  let attachmentId: string | null = null;
  if (params.attachment) {
    const attRef = await addDoc(collection(db, "chat_attachments"), {
      roomId: params.room.id,
      messageId: null,
      uploaderId: params.senderId,
      kind: params.attachment.kind,
      url: params.attachment.url,
      mimeType: params.attachment.mimeType,
      sizeBytes: params.attachment.sizeBytes,
      durationSec: params.attachment.durationSec ?? null,
      createdAt: serverTimestamp(),
    });
    attachmentId = attRef.id;
  }

  const msgRef = await addDoc(collection(db, "chat_messages"), {
    roomId: params.room.id,
    senderId: params.senderId,
    senderName: params.senderName,
    senderAvatar: params.senderAvatar || null,
    type: params.type,
    text: cleanText,
    replyTo: params.replyTo || null,
    attachmentUrl: params.attachment?.url || null,
    attachmentId,
    audioDurationSec: params.attachment?.durationSec ?? null,
    gameInvite: params.gameInvite || null,
    gift: params.gift || null,
    reactions: {},
    readBy: [params.senderId],
    editedAt: null,
    deleted: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (attachmentId) {
    await updateDoc(doc(db, "chat_attachments", attachmentId), {
      messageId: msgRef.id,
    }).catch(() => {});
  }

  const previewText =
    params.type === "image"
      ? "📷 Sent a photo"
      : params.type === "voice"
      ? "🎤 Sent a voice note"
      : params.type === "game_invite"
      ? `🎮 Invited to ${params.gameInvite?.gameName || "PlayZone"}`
      : params.type === "gift"
      ? `${params.gift?.emoji || "🎁"} Sent ${params.gift?.title || "a gift"}`
      : cleanText.slice(0, 90);

  await updateDoc(doc(db, "chat_rooms", params.room.id), {
    lastMessageText: previewText,
    lastMessageSenderId: params.senderId,
    lastMessageAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }).catch((err) => {
    console.warn("Room preview update warning:", err?.code || err);
  });

  // Increment unread counts for other members + deliver notification if not actively viewing this room
  const recipients = params.room.memberIds.filter(
    (uid) => uid !== params.senderId
  );

  for (const recipientId of recipients) {
    await updateDoc(
      doc(db, "chat_room_members", `${params.room.id}_${recipientId}`),
      {
        unreadCount: increment(1),
      }
    ).catch(() => {});

    const presenceSnap = await getDoc(
      doc(db, "chat_presence", recipientId)
    ).catch(() => null);
    const presence = presenceSnap?.exists()
      ? (presenceSnap.data() as ChatPresence)
      : null;

    const lastSent = lastPushSentByRoom.get(`${params.room.id}_${recipientId}`) || null;
    const allowNotify = shouldSendRoomPushNotification({
      recipientPresence: presence,
      roomId: params.room.id,
      lastPushSentMs: lastSent,
      cooldownMs: 12000,
    });

    if (allowNotify && params.room.coupleId) {
      lastPushSentByRoom.set(`${params.room.id}_${recipientId}`, Date.now());
      const notifType =
        params.type === "game_invite"
          ? "room_game_invite"
          : params.replyTo
          ? "message_reply"
          : "chat_message";

      await createNotification({
        coupleId: params.room.coupleId,
        recipientId,
        senderId: params.senderId,
        type: notifType,
        title:
          params.type === "game_invite"
            ? `${params.senderName} challenged you in "${params.room.name}" 🎮`
            : params.replyTo
            ? `${params.senderName} replied in "${params.room.name}"`
            : `New message in "${params.room.name}" 💬`,
        body: previewText,
        category: "partner_activity",
        deepLink: `/rooms?room=${params.room.id}`,
        roomId: params.room.id,
      }).catch(() => {});
    }
  }

  return msgRef.id;
}

export async function editRoomMessage(params: {
  messageId: string;
  newText: string;
}): Promise<void> {
  const db = getFirebaseDb();
  const clean = params.newText.trim();
  if (!clean) throw new Error("Message text cannot be empty.");
  await updateDoc(doc(db, "chat_messages", params.messageId), {
    text: clean,
    editedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteRoomMessage(params: {
  messageId: string;
  attachmentId?: string | null;
}): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, "chat_messages", params.messageId), {
    deleted: true,
    text: "Message deleted",
    attachmentUrl: null,
    updatedAt: serverTimestamp(),
  });

  if (params.attachmentId) {
    await deleteDoc(doc(db, "chat_attachments", params.attachmentId)).catch(
      () => {}
    );
  }
}

export async function toggleMessageReaction(params: {
  messageId: string;
  emoji: string;
  userId: string;
}): Promise<void> {
  const db = getFirebaseDb();
  const msgRef = doc(db, "chat_messages", params.messageId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(msgRef);
    if (!snap.exists()) return;
    const data = snap.data() as ChatMessage;
    const reactions = { ...(data.reactions || {}) };
    const existing = new Set(reactions[params.emoji] || []);
    if (existing.has(params.userId)) {
      existing.delete(params.userId);
    } else {
      existing.add(params.userId);
    }
    if (existing.size === 0) {
      delete reactions[params.emoji];
    } else {
      reactions[params.emoji] = Array.from(existing);
    }
    tx.update(msgRef, {
      reactions,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function markRoomMessagesRead(params: {
  roomId: string;
  userId: string;
  unreadMessageIds: string[];
}): Promise<void> {
  const db = getFirebaseDb();

  await updateDoc(
    doc(db, "chat_room_members", `${params.roomId}_${params.userId}`),
    {
      unreadCount: 0,
      lastReadAt: serverTimestamp(),
    }
  ).catch(() => {});

  const batchTargets = params.unreadMessageIds.slice(-15);
  await Promise.all(
    batchTargets.map((mid) =>
      updateDoc(doc(db, "chat_messages", mid), {
        readBy: arrayUnion(params.userId),
      }).catch(() => {})
    )
  );
}

export async function setRoomTypingStatus(params: {
  roomId: string;
  userId: string;
  userName: string;
  isTyping: boolean;
}): Promise<void> {
  const db = getFirebaseDb();
  await setDoc(
    doc(db, "chat_typing_status", `${params.roomId}_${params.userId}`),
    {
      id: `${params.roomId}_${params.userId}`,
      roomId: params.roomId,
      userId: params.userId,
      userName: params.userName,
      isTyping: params.isTyping,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  ).catch(() => {});
}

export async function updateUserPresence(params: {
  userId: string;
  online: boolean;
  activeRoomId: string | null;
}): Promise<void> {
  const db = getFirebaseDb();
  await setDoc(
    doc(db, "chat_presence", params.userId),
    {
      userId: params.userId,
      online: params.online,
      activeRoomId: params.activeRoomId,
      lastSeenAt: serverTimestamp(),
    },
    { merge: true }
  ).catch(() => {});
}

// ── Room Settings, Pins, Shared Notes, Themes & Activity Log ──

export async function appendRoomActivity(
  roomId: string,
  text: string,
  actorName: string
): Promise<void> {
  const db = getFirebaseDb();
  const settingsRef = doc(db, "chat_room_settings", roomId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(settingsRef);
    const prevLog = snap.exists()
      ? ((snap.data() as ChatRoomSettings).activityLog || [])
      : [];
    const nextLog = [makeActivityEntry(text, actorName), ...prevLog].slice(0, 25);
    tx.set(
      settingsRef,
      {
        roomId,
        activityLog: nextLog,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  }).catch(() => {});
}

export async function togglePinRoomMessage(params: {
  roomId: string;
  messageId: string | null;
  actorName: string;
}): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, "chat_rooms", params.roomId), {
    pinnedMessageId: params.messageId,
    updatedAt: serverTimestamp(),
  });
  await appendRoomActivity(
    params.roomId,
    params.messageId ? "Pinned a message in chat" : "Unpinned message",
    params.actorName
  );
}

export async function updateRoomSharedNotes(params: {
  roomId: string;
  sharedNotes: string;
  actorName: string;
}): Promise<void> {
  const db = getFirebaseDb();
  await setDoc(
    doc(db, "chat_room_settings", params.roomId),
    {
      roomId: params.roomId,
      sharedNotes: params.sharedNotes,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  await appendRoomActivity(params.roomId, "Updated shared room notes", params.actorName);
}

export async function updateRoomAppearance(params: {
  roomId: string;
  theme: RoomThemeId;
  customBackground: RoomBackgroundId;
  customBackgroundUrl?: string | null;
  actorName: string;
}): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, "chat_rooms", params.roomId), {
    theme: params.theme,
    customBackground: params.customBackground,
    customBackgroundUrl: params.customBackgroundUrl ?? null,
    updatedAt: serverTimestamp(),
  });
  await setDoc(
    doc(db, "chat_room_settings", params.roomId),
    {
      roomId: params.roomId,
      theme: params.theme,
      customBackground: params.customBackground,
      customBackgroundUrl: params.customBackgroundUrl ?? null,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  await appendRoomActivity(
    params.roomId,
    "Updated room theme & chat backdrop",
    params.actorName
  );
}

export async function updateRoomProfileDetails(params: {
  roomId: string;
  name: string;
  description: string;
  avatarUrl?: string | null;
  actorName: string;
}): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, "chat_rooms", params.roomId), {
    name: params.name.trim(),
    description: params.description.trim(),
    ...(params.avatarUrl !== undefined ? { avatarUrl: params.avatarUrl } : {}),
    updatedAt: serverTimestamp(),
  });
  await appendRoomActivity(
    params.roomId,
    `Updated room details ("${params.name.trim()}")`,
    params.actorName
  );
}
