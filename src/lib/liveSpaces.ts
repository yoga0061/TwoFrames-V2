import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { getFirebaseAuth, getFirebaseDb } from "./firebase";
import { createNotification } from "./playzone";
import { generateRoomInviteCode, normalizeInviteCode } from "./roomsPure";
import type {
  LiveSpace,
  LiveSpaceParticipant,
  LiveSpaceRole,
  LiveSpaceVisibility,
  SpaceReaction,
  SpeakerRequest,
} from "@/types/liveSpaces";

export async function createLiveSpace(params: {
  hostId: string;
  hostName: string;
  hostAvatar?: string | null;
  coupleId?: string | null;
  partnerId?: string;
  title: string;
  description: string;
  emoji: string;
  category: string;
  visibility: LiveSpaceVisibility;
  maxParticipants: number;
  allowAudienceParticipation: boolean;
  allowSpeakerRequests: boolean;
  scheduledAt?: Date | null;
}): Promise<{ spaceId: string; inviteCode: string | null }> {
  const db = getFirebaseDb();
  const isScheduled = Boolean(params.scheduledAt && params.scheduledAt.getTime() > Date.now() + 60_000);
  const inviteCode =
    params.visibility === "private" || params.visibility === "friends"
      ? generateRoomInviteCode(8)
      : null;

  const invitedUserIds = [params.hostId];
  if (params.partnerId && params.partnerId !== params.hostId) {
    invitedUserIds.push(params.partnerId);
  }

  const ref = await addDoc(collection(db, "live_spaces"), {
    title: params.title.trim(),
    description: params.description.trim() || "Live audio hangout on TwoFrames",
    emoji: params.emoji || "🎙️",
    coverUrl: null,
    category: params.category,
    visibility: params.visibility,
    status: isScheduled ? "scheduled" : "live",
    hostId: params.hostId,
    hostName: params.hostName,
    hostAvatar: params.hostAvatar || null,
    coupleId: params.coupleId || null,
    inviteCode,
    invitedUserIds,
    bannedUserIds: [],
    maxParticipants: Math.min(Math.max(params.maxParticipants || 25, 2), 100),
    allowAudienceParticipation: params.allowAudienceParticipation,
    allowSpeakerRequests: params.allowSpeakerRequests,
    locked: false,
    participantCount: isScheduled ? 0 : 1,
    speakerCount: isScheduled ? 0 : 1,
    scheduledAt: isScheduled && params.scheduledAt ? Timestamp.fromDate(params.scheduledAt) : null,
    startedAt: isScheduled ? null : serverTimestamp(),
    endedAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (!isScheduled) {
    await setDoc(doc(db, "live_spaces", ref.id, "participants", params.hostId), {
      userId: params.hostId,
      spaceId: ref.id,
      name: params.hostName,
      avatarUrl: params.hostAvatar || null,
      role: "host" as LiveSpaceRole,
      isMuted: false,
      handRaised: false,
      isSpeaking: false,
      joinedAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
    });
  }

  if (params.coupleId && params.partnerId) {
    await createNotification({
      coupleId: params.coupleId,
      recipientId: params.partnerId,
      senderId: params.hostId,
      type: "room_invite",
      title: isScheduled
        ? `Scheduled Live Space: ${params.title.trim()} 🎙️`
        : `${params.hostName} started a Live Space! 🎙️`,
      body: isScheduled
        ? "You're invited! Tap to view the countdown."
        : "Jump in and talk live right now.",
      category: "partner_activity",
      deepLink: `/live?space=${ref.id}`,
    }).catch(() => {});
  }

  return { spaceId: ref.id, inviteCode };
}

export function subscribeToDiscoverableSpaces(
  currentUid: string,
  callback: (spaces: LiveSpace[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const publicMap = new Map<string, LiveSpace>();
  const invitedMap = new Map<string, LiveSpace>();
  let publicLoaded = false;
  let invitedLoaded = false;
  let publicError: Error | null = null;
  let invitedError: Error | null = null;

  const getUpdatedMs = (space: LiveSpace): number => {
    const raw = space.updatedAt as unknown;
    if (raw && typeof raw === "object" && "toMillis" in raw && typeof (raw as { toMillis: () => number }).toMillis === "function") {
      return (raw as { toMillis: () => number }).toMillis();
    }
    return 0;
  };

  const emitMerged = () => {
    if (!publicLoaded && !invitedLoaded) return;
    if (publicError && invitedError) {
      onError?.(publicError);
      return;
    }
    const merged = new Map<string, LiveSpace>();
    for (const [id, space] of publicMap) merged.set(id, space);
    for (const [id, space] of invitedMap) merged.set(id, space);
    const list = Array.from(merged.values())
      .filter((s) => s.status === "live" || s.status === "scheduled")
      .sort((a, b) => getUpdatedMs(b) - getUpdatedMs(a))
      .slice(0, 40);
    callback(list);
  };

  // Query 1: Explicitly public discoverable spaces (matches Firestore rule filter)
  const publicQ = query(
    collection(db, "live_spaces"),
    where("visibility", "==", "public"),
    where("status", "in", ["live", "scheduled"]),
    limit(40)
  );

  // Query 2: Spaces hosted by or explicitly shared with the current user
  const invitedQ = query(
    collection(db, "live_spaces"),
    where("invitedUserIds", "array-contains", currentUid),
    limit(40)
  );

  const unsubPublic = onSnapshot(
    publicQ,
    (snap) => {
      publicMap.clear();
      for (const d of snap.docs) {
        publicMap.set(d.id, { id: d.id, ...d.data() } as LiveSpace);
      }
      publicLoaded = true;
      publicError = null;
      emitMerged();
    },
    (err) => {
      console.warn("Live spaces (public) subscription warning:", err.code);
      publicLoaded = true;
      publicError = err;
      emitMerged();
    }
  );

  const unsubInvited = onSnapshot(
    invitedQ,
    (snap) => {
      invitedMap.clear();
      for (const d of snap.docs) {
        invitedMap.set(d.id, { id: d.id, ...d.data() } as LiveSpace);
      }
      invitedLoaded = true;
      invitedError = null;
      emitMerged();
    },
    (err) => {
      console.warn("Live spaces (invited) subscription warning:", err.code);
      invitedLoaded = true;
      invitedError = err;
      emitMerged();
    }
  );

  return () => {
    unsubPublic();
    unsubInvited();
  };
}

export function subscribeToSpaceParticipants(
  spaceId: string,
  callback: (participants: LiveSpaceParticipant[]) => void
): Unsubscribe {
  const db = getFirebaseDb();
  return onSnapshot(
    collection(db, "live_spaces", spaceId, "participants"),
    (snap) => {
      callback(snap.docs.map((d) => d.data() as LiveSpaceParticipant));
    },
    (err) => console.warn("Participants warning:", err)
  );
}

export function subscribeToSpeakerRequests(
  spaceId: string,
  callback: (reqs: SpeakerRequest[]) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(
    collection(db, "live_spaces", spaceId, "speaker_requests"),
    where("status", "==", "pending")
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SpeakerRequest));
    },
    (err) => console.warn("Speaker requests warning:", err)
  );
}

export function subscribeToSpaceReactions(
  spaceId: string,
  callback: (reactions: SpaceReaction[]) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(
    collection(db, "live_spaces", spaceId, "reactions"),
    orderBy("createdAt", "desc"),
    limit(15)
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SpaceReaction));
    },
    (err) => console.warn("Space reactions warning:", err)
  );
}

export async function joinLiveSpaceRecord(params: {
  space: LiveSpace;
  userId: string;
  userName: string;
  userAvatar?: string | null;
}): Promise<void> {
  const db = getFirebaseDb();
  const isHost = params.space.hostId === params.userId;
  const partRef = doc(db, "live_spaces", params.space.id, "participants", params.userId);
  const existing = await getDoc(partRef).catch(() => null);

  await setDoc(
    partRef,
    {
      userId: params.userId,
      spaceId: params.space.id,
      name: params.userName,
      avatarUrl: params.userAvatar || null,
      role: isHost ? "host" : existing?.exists() ? existing.data().role : "listener",
      isMuted: isHost ? false : true,
      handRaised: false,
      isSpeaking: false,
      joinedAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
    },
    { merge: true }
  );

  await updateDoc(doc(db, "live_spaces", params.space.id), {
    status: params.space.status === "scheduled" && isHost ? "live" : params.space.status,
    startedAt:
      params.space.status === "scheduled" && isHost
        ? serverTimestamp()
        : params.space.startedAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  }).catch(() => {});
}

export async function leaveLiveSpaceRecord(
  spaceId: string,
  userId: string
): Promise<void> {
  const db = getFirebaseDb();
  await deleteDoc(doc(db, "live_spaces", spaceId, "participants", userId)).catch(
    () => {}
  );
}

export async function toggleParticipantMute(
  spaceId: string,
  userId: string,
  isMuted: boolean
): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, "live_spaces", spaceId, "participants", userId), {
    isMuted,
    lastSeenAt: serverTimestamp(),
  });
}

export async function requestToSpeak(params: {
  spaceId: string;
  userId: string;
  userName: string;
}): Promise<void> {
  const db = getFirebaseDb();
  await setDoc(
    doc(db, "live_spaces", params.spaceId, "participants", params.userId),
    { handRaised: true, lastSeenAt: serverTimestamp() },
    { merge: true }
  );
  await setDoc(
    doc(db, "live_spaces", params.spaceId, "speaker_requests", params.userId),
    {
      spaceId: params.spaceId,
      userId: params.userId,
      userName: params.userName,
      status: "pending",
      createdAt: serverTimestamp(),
    }
  );
}

export async function resolveSpeakerRequest(params: {
  spaceId: string;
  targetUserId: string;
  approve: boolean;
  coupleId?: string | null;
  hostId: string;
}): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(
    doc(db, "live_spaces", params.spaceId, "speaker_requests", params.targetUserId),
    { status: params.approve ? "approved" : "rejected" }
  );
  await updateDoc(
    doc(db, "live_spaces", params.spaceId, "participants", params.targetUserId),
    {
      role: params.approve ? "speaker" : "listener",
      handRaised: false,
      isMuted: true,
      lastSeenAt: serverTimestamp(),
    }
  );
  if (params.approve && params.coupleId) {
    await createNotification({
      coupleId: params.coupleId,
      recipientId: params.targetUserId,
      senderId: params.hostId,
      type: "room_joined",
      title: "You're on stage! 🎙️",
      body: "The host approved your request to speak in Live Spaces.",
      category: "partner_activity",
      deepLink: `/live?space=${params.spaceId}`,
    }).catch(() => {});
  }
}

export async function setParticipantRole(
  spaceId: string,
  targetUserId: string,
  role: LiveSpaceRole
): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(
    doc(db, "live_spaces", spaceId, "participants", targetUserId),
    { role, handRaised: false, isMuted: role === "listener" }
  );
}

export async function kickAndBanParticipant(
  spaceId: string,
  targetUserId: string
): Promise<void> {
  const db = getFirebaseDb();
  await deleteDoc(doc(db, "live_spaces", spaceId, "participants", targetUserId));
  await updateDoc(doc(db, "live_spaces", spaceId), {
    bannedUserIds: arrayUnion(targetUserId),
    updatedAt: serverTimestamp(),
  });
}

export async function toggleSpaceLock(
  spaceId: string,
  locked: boolean
): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, "live_spaces", spaceId), {
    locked,
    updatedAt: serverTimestamp(),
  });
}

export async function endLiveSpace(spaceId: string): Promise<void> {
  const db = getFirebaseDb();
  await updateDoc(doc(db, "live_spaces", spaceId), {
    status: "ended",
    endedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function sendSpaceReaction(params: {
  spaceId: string;
  userId: string;
  userName: string;
  emoji: string;
}): Promise<void> {
  const db = getFirebaseDb();
  await addDoc(collection(db, "live_spaces", params.spaceId, "reactions"), {
    spaceId: params.spaceId,
    userId: params.userId,
    userName: params.userName,
    emoji: params.emoji,
    createdAt: serverTimestamp(),
  });
}

export async function reportLiveSpace(params: {
  spaceId: string;
  reporterId: string;
  targetUserId?: string | null;
  reason: string;
  details?: string;
}): Promise<void> {
  const db = getFirebaseDb();
  await addDoc(collection(db, "live_space_reports"), {
    spaceId: params.spaceId,
    reporterId: params.reporterId,
    targetUserId: params.targetUserId || null,
    reason: params.reason,
    details: params.details?.trim() || "",
    createdAt: serverTimestamp(),
  });
}

export async function requestLiveKitAccessToken(params: {
  spaceId: string;
  inviteCode?: string;
}): Promise<{
  ok: boolean;
  token?: string;
  url?: string;
  role?: LiveSpaceRole;
  error?: string;
  status?: number;
}> {
  const auth = getFirebaseAuth();
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) return { ok: false, error: "Not authenticated." };

  const res = await fetch("/api/live-spaces/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      spaceId: params.spaceId,
      inviteCode: params.inviteCode
        ? normalizeInviteCode(params.inviteCode)
        : undefined,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    token?: string;
    url?: string;
    role?: LiveSpaceRole;
    error?: string;
  };
  if (!res.ok) {
    return { ok: false, error: data.error || "Could not obtain SFU token.", status: res.status };
  }
  return { ok: true, token: data.token, url: data.url, role: data.role };
}

export async function manageSpaceRoleViaApi(params: {
  spaceId: string;
  targetUserId?: string;
  action:
    | "invite_co_host"
    | "accept_co_host"
    | "decline_co_host"
    | "revoke_co_host"
    | "update_co_host_permissions"
    | "promote_to_speaker"
    | "demote_to_listener"
    | "remove_participant"
    | "transfer_host";
  demoteTo?: "speaker" | "listener";
  permissions?: {
    canManageRequests?: boolean;
    canPromoteToSpeaker?: boolean;
    canRemoveParticipants?: boolean;
    canInviteParticipants?: boolean;
    canLockRoom?: boolean;
  };
}): Promise<{
  ok: boolean;
  role?: LiveSpaceRole;
  error?: string;
  status?: number;
}> {
  const auth = getFirebaseAuth();
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) return { ok: false, error: "Not authenticated." };

  const res = await fetch("/api/live-spaces/roles", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    role?: LiveSpaceRole;
    error?: string;
  };
  if (!res.ok) {
    return {
      ok: false,
      error: data.error || "Could not update role.",
      status: res.status,
    };
  }
  return { ok: true, role: data.role };
}
