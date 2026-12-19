import { NextRequest, NextResponse } from "next/server";
import {
  getAdminAuth,
  getAdminDb,
  isFirebaseAdminConfigured,
} from "@/lib/server/firebaseAdmin";
import { getLiveKitConfig, mintLiveKitToken } from "@/lib/server/livekit";
import {
  checkDistributedRateLimit,
  getClientIpKey,
} from "@/lib/server/security";
import type { LiveSpace, LiveSpaceRole } from "@/types/liveSpaces";

interface TokenRequestBody {
  spaceId?: string;
  inviteCode?: string;
}

export async function POST(req: NextRequest) {
  const livekitConfig = getLiveKitConfig();
  if (!livekitConfig) {
    return NextResponse.json(
      {
        error:
          "LiveKit SFU is not configured on the server. Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET.",
      },
      { status: 503 }
    );
  }

  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Firebase Admin SDK is not configured on the server." },
      { status: 503 }
    );
  }

  const authHeader = req.headers.get("authorization");
  const idToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!idToken) {
    return NextResponse.json({ error: "Missing Authorization token." }, { status: 401 });
  }

  let uid: string;
  let displayName = "TwoFrames User";
  try {
    const decoded = await getAdminAuth().verifyIdToken(idToken);
    uid = decoded.uid;
    displayName = decoded.name || decoded.email?.split("@")[0] || displayName;
  } catch {
    return NextResponse.json({ error: "Invalid Firebase ID token." }, { status: 401 });
  }

  const ipKey = getClientIpKey(req.headers);
  const rl = await checkDistributedRateLimit({
    key: `live-token:${uid}:${ipKey}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many token requests. Please wait." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  let body: TokenRequestBody;
  try {
    body = (await req.json()) as TokenRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const spaceId = body.spaceId?.trim();
  if (!spaceId || !/^[a-zA-Z0-9_-]{3,128}$/.test(spaceId)) {
    return NextResponse.json({ error: "Valid spaceId is required." }, { status: 400 });
  }

  const db = getAdminDb();
  const spaceRef = db.collection("live_spaces").doc(spaceId);
  const spaceSnap = await spaceRef.get();
  if (!spaceSnap.exists) {
    return NextResponse.json({ error: "Live Space not found." }, { status: 404 });
  }

  const space = spaceSnap.data() as LiveSpace;
  if (space.status === "ended" || space.status === "cancelled") {
    return NextResponse.json({ error: "This Live Space has ended." }, { status: 410 });
  }
  if ((space.bannedUserIds || []).includes(uid)) {
    return NextResponse.json({ error: "You are banned from this Live Space." }, { status: 403 });
  }

  const isHost = space.hostId === uid;
  const isInvited = (space.invitedUserIds || []).includes(uid);
  const validCode =
    Boolean(space.inviteCode) &&
    typeof body.inviteCode === "string" &&
    body.inviteCode.trim().toUpperCase() === space.inviteCode?.toUpperCase();

  let isCoupleMember = false;
  if (space.coupleId) {
    const coupleSnap = await db.collection("couples").doc(space.coupleId).get();
    const members = (coupleSnap.data() as { memberIds?: string[] } | undefined)?.memberIds || [];
    isCoupleMember = members.includes(uid);
  }

  if (space.locked && !isHost && !isInvited) {
    return NextResponse.json({ error: "This room is locked by the host." }, { status: 403 });
  }

  if (space.visibility === "private" && !isHost && !isCoupleMember && !isInvited && !validCode) {
    return NextResponse.json({ error: "Invite required for this private space." }, { status: 403 });
  }
  if (space.visibility === "friends" && !isHost && !isCoupleMember && !isInvited && !validCode) {
    return NextResponse.json({ error: "Friends-only space: invite required." }, { status: 403 });
  }

  // Authoritatively derive role from Firestore (never trust client-supplied role)
  let role: LiveSpaceRole = "listener";
  if (isHost) {
    role = "host";
  } else {
    const partSnap = await spaceRef.collection("participants").doc(uid).get();
    if (partSnap.exists) {
      const storedRole = partSnap.data()?.role as LiveSpaceRole | undefined;
      if (storedRole === "co_host" || storedRole === "speaker" || storedRole === "listener") {
        role = storedRole;
      }
    } else if ((space.participantCount || 0) >= (space.maxParticipants || 50)) {
      return NextResponse.json({ error: "This Live Space is full." }, { status: 403 });
    }
  }

  const minted = mintLiveKitToken({
    config: livekitConfig,
    roomName: `tf_space_${spaceId}`,
    identity: uid,
    displayName,
    role,
    ttlSeconds: 3600,
  });

  return NextResponse.json({
    ok: true,
    spaceId,
    role,
    url: livekitConfig.url,
    ...minted,
  });
}
