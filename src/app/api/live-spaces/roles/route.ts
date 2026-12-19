import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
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
import {
  canAppointCoHost,
  canDemoteToListener,
  canPromoteToSpeaker,
  canRemoveParticipant,
  canRevokeCoHost,
  canTransferHost,
} from "@/lib/liveSpacesPermissions";
import type {
  CoHostPermissions,
  LiveSpace,
  LiveSpaceParticipant,
  LiveSpaceRole,
} from "@/types/liveSpaces";

type RoleAction =
  | "invite_co_host"
  | "accept_co_host"
  | "decline_co_host"
  | "revoke_co_host"
  | "update_co_host_permissions"
  | "promote_to_speaker"
  | "demote_to_listener"
  | "remove_participant"
  | "transfer_host";

interface RoleRequestBody {
  spaceId?: string;
  targetUserId?: string;
  action?: RoleAction;
  demoteTo?: "speaker" | "listener";
  permissions?: Partial<CoHostPermissions>;
}

const VALID_ACTIONS = new Set<RoleAction>([
  "invite_co_host",
  "accept_co_host",
  "decline_co_host",
  "revoke_co_host",
  "update_co_host_permissions",
  "promote_to_speaker",
  "demote_to_listener",
  "remove_participant",
  "transfer_host",
]);

function sanitizePermissions(
  raw?: Partial<CoHostPermissions>
): CoHostPermissions {
  return {
    canManageRequests: raw?.canManageRequests !== false,
    canPromoteToSpeaker: raw?.canPromoteToSpeaker !== false,
    canRemoveParticipants: Boolean(raw?.canRemoveParticipants),
    canInviteParticipants: raw?.canInviteParticipants !== false,
    canLockRoom: Boolean(raw?.canLockRoom),
  };
}

export async function POST(req: NextRequest) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json(
      {
        code: "ADMIN_NOT_CONFIGURED",
        error: "Firebase Admin SDK is not configured on the server.",
      },
      { status: 503 }
    );
  }

  const authHeader = req.headers.get("authorization");
  const idToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
  if (!idToken) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let actorUid: string;
  let actorName = "TwoFrames User";
  try {
    const decoded = await getAdminAuth().verifyIdToken(idToken);
    actorUid = decoded.uid;
    actorName = decoded.name || decoded.email?.split("@")[0] || actorName;
  } catch {
    return NextResponse.json({ error: "Invalid Firebase ID token." }, { status: 401 });
  }

  const ipKey = getClientIpKey(req.headers);
  const rl = await checkDistributedRateLimit({
    key: `live-role:${actorUid}:${ipKey}`,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many role actions. Please slow down." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  let body: RoleRequestBody;
  try {
    body = (await req.json()) as RoleRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const spaceId = body.spaceId?.trim() || "";
  const action = body.action;
  const targetUserId = body.targetUserId?.trim() || actorUid;

  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(spaceId) || !action || !VALID_ACTIONS.has(action)) {
    return NextResponse.json({ error: "Valid spaceId and action are required." }, { status: 400 });
  }

  const db = getAdminDb();
  const spaceRef = db.collection("live_spaces").doc(spaceId);
  const actorPartRef = spaceRef.collection("participants").doc(actorUid);
  const targetPartRef = spaceRef.collection("participants").doc(targetUserId);

  try {
    const result = await db.runTransaction(async (tx) => {
      const [spaceSnap, actorPartSnap, targetPartSnap] = await Promise.all([
        tx.get(spaceRef),
        tx.get(actorPartRef),
        tx.get(targetPartRef),
      ]);

      if (!spaceSnap.exists) throw new Error("NOT_FOUND: Live Space not found.");
      const space = spaceSnap.data() as LiveSpace;
      if (space.status === "ended" || space.status === "cancelled") {
        throw new Error("GONE: This Live Space has ended.");
      }

      const actorRole: LiveSpaceRole =
        space.hostId === actorUid
          ? "host"
          : ((actorPartSnap.data() as LiveSpaceParticipant | undefined)?.role || "listener");
      const actorPerms =
        (space.coHostPermissions || {})[actorUid] ||
        (actorPartSnap.data() as LiveSpaceParticipant | undefined)?.coHostPermissions ||
        null;

      if (!targetPartSnap.exists && action !== "accept_co_host" && action !== "decline_co_host") {
        throw new Error("NOT_FOUND: Participant is not in this Live Space.");
      }
      const targetPart = targetPartSnap.data() as LiveSpaceParticipant | undefined;
      const targetRole: LiveSpaceRole =
        space.hostId === targetUserId ? "host" : targetPart?.role || "listener";

      const coHostIds = new Set<string>(space.coHostIds || []);
      const maxCoHosts = Math.min(Math.max(space.maxCoHosts || 4, 1), 10);
      const permsMap: Record<string, CoHostPermissions> = {
        ...(space.coHostPermissions || {}),
      };

      switch (action) {
        case "invite_co_host": {
          if (!canAppointCoHost(actorRole)) {
            throw new Error("FORBIDDEN: Only the host can appoint co-hosts.");
          }
          if (targetRole === "host") {
            throw new Error("BAD_REQUEST: Host already has full control.");
          }
          if (coHostIds.size >= maxCoHosts && !coHostIds.has(targetUserId)) {
            throw new Error("BAD_REQUEST: Maximum number of co-hosts reached.");
          }
          const perms = sanitizePermissions(body.permissions);
          permsMap[targetUserId] = perms;
          tx.update(spaceRef, {
            coHostPermissions: permsMap,
            updatedAt: FieldValue.serverTimestamp(),
          });
          tx.update(targetPartRef, {
            pendingInviteRole: "co_host",
            pendingInviteBy: actorUid,
            coHostPermissions: perms,
          });
          return { targetRole, refreshedSelfToken: false };
        }
        case "accept_co_host": {
          if (actorUid !== targetUserId) {
            throw new Error("FORBIDDEN: Only the invited user can accept.");
          }
          if (targetPart?.pendingInviteRole !== "co_host") {
            throw new Error("BAD_REQUEST: No pending co-host invitation found.");
          }
          coHostIds.add(actorUid);
          tx.update(spaceRef, {
            coHostIds: Array.from(coHostIds),
            updatedAt: FieldValue.serverTimestamp(),
          });
          tx.update(targetPartRef, {
            role: "co_host",
            pendingInviteRole: null,
            pendingInviteBy: null,
            // Never auto-enable microphone on role acceptance
            isMuted: true,
            microphoneState: "muted",
            handRaised: false,
          });
          return { targetRole: "co_host" as LiveSpaceRole, refreshedSelfToken: true };
        }
        case "decline_co_host": {
          if (actorUid !== targetUserId) {
            throw new Error("FORBIDDEN: Only the invited user can decline.");
          }
          delete permsMap[actorUid];
          tx.update(spaceRef, {
            coHostPermissions: permsMap,
            updatedAt: FieldValue.serverTimestamp(),
          });
          tx.update(targetPartRef, {
            pendingInviteRole: null,
            pendingInviteBy: null,
            coHostPermissions: null,
          });
          return { targetRole, refreshedSelfToken: false };
        }
        case "revoke_co_host": {
          if (!canRevokeCoHost(actorRole, targetRole)) {
            throw new Error("FORBIDDEN: Only the host can revoke co-host privileges.");
          }
          coHostIds.delete(targetUserId);
          delete permsMap[targetUserId];
          const nextRole: LiveSpaceRole =
            body.demoteTo === "listener" ? "listener" : "speaker";
          tx.update(spaceRef, {
            coHostIds: Array.from(coHostIds),
            coHostPermissions: permsMap,
            updatedAt: FieldValue.serverTimestamp(),
          });
          tx.update(targetPartRef, {
            role: nextRole,
            coHostPermissions: null,
            ...(nextRole === "listener"
              ? { isMuted: true, microphoneState: "disabled", isSpeaking: false }
              : {}),
          });
          return { targetRole: nextRole, refreshedSelfToken: false };
        }
        case "update_co_host_permissions": {
          if (!canAppointCoHost(actorRole) || targetRole !== "co_host") {
            throw new Error("FORBIDDEN: Only the host can update co-host permissions.");
          }
          const perms = sanitizePermissions(body.permissions);
          permsMap[targetUserId] = perms;
          tx.update(spaceRef, {
            coHostPermissions: permsMap,
            updatedAt: FieldValue.serverTimestamp(),
          });
          tx.update(targetPartRef, { coHostPermissions: perms });
          return { targetRole: "co_host" as LiveSpaceRole, refreshedSelfToken: false };
        }
        case "promote_to_speaker": {
          if (!canPromoteToSpeaker(actorRole, actorPerms)) {
            throw new Error("FORBIDDEN: You do not have permission to promote speakers.");
          }
          if (targetRole === "host" || targetRole === "co_host") {
            return { targetRole, refreshedSelfToken: false };
          }
          tx.update(targetPartRef, {
            role: "speaker",
            handRaised: false,
            isMuted: true,
            microphoneState: "muted",
            pendingInviteRole: null,
          });
          tx.update(spaceRef, { updatedAt: FieldValue.serverTimestamp() });
          return { targetRole: "speaker" as LiveSpaceRole, refreshedSelfToken: false };
        }
        case "demote_to_listener": {
          if (!canDemoteToListener(actorRole, targetRole, actorPerms)) {
            throw new Error("FORBIDDEN: You cannot demote this participant.");
          }
          coHostIds.delete(targetUserId);
          delete permsMap[targetUserId];
          tx.update(spaceRef, {
            coHostIds: Array.from(coHostIds),
            coHostPermissions: permsMap,
            updatedAt: FieldValue.serverTimestamp(),
          });
          tx.update(targetPartRef, {
            role: "listener",
            coHostPermissions: null,
            isMuted: true,
            microphoneState: "disabled",
            isSpeaking: false,
            handRaised: false,
          });
          return { targetRole: "listener" as LiveSpaceRole, refreshedSelfToken: false };
        }
        case "remove_participant": {
          if (!canRemoveParticipant(actorRole, targetRole, actorPerms)) {
            throw new Error("FORBIDDEN: You cannot remove this participant.");
          }
          coHostIds.delete(targetUserId);
          delete permsMap[targetUserId];
          tx.delete(targetPartRef);
          tx.update(spaceRef, {
            bannedUserIds: FieldValue.arrayUnion(targetUserId),
            coHostIds: Array.from(coHostIds),
            coHostPermissions: permsMap,
            updatedAt: FieldValue.serverTimestamp(),
          });
          return { targetRole, refreshedSelfToken: false };
        }
        case "transfer_host": {
          if (!canTransferHost(actorRole, actorUid, targetUserId)) {
            throw new Error("FORBIDDEN: Only the host can transfer ownership.");
          }
          coHostIds.delete(targetUserId);
          coHostIds.add(actorUid);
          delete permsMap[targetUserId];
          tx.update(spaceRef, {
            hostId: targetUserId,
            hostName: targetPart?.name || "New Host",
            coHostIds: Array.from(coHostIds),
            coHostPermissions: permsMap,
            updatedAt: FieldValue.serverTimestamp(),
          });
          tx.update(actorPartRef, { role: "co_host" });
          tx.update(targetPartRef, {
            role: "host",
            pendingInviteRole: null,
            coHostPermissions: null,
          });
          return { targetRole: "host" as LiveSpaceRole, refreshedSelfToken: true };
        }
      }
    });

    let livekit: { url: string; token: string; expiresAt: number; canPublish: boolean } | null = null;
    if (result.refreshedSelfToken) {
      const cfg = getLiveKitConfig();
      if (cfg) {
        const minted = mintLiveKitToken({
          config: cfg,
          roomName: `tf_space_${spaceId}`,
          identity: actorUid,
          displayName: actorName,
          role: result.targetRole,
          ttlSeconds: 3600,
        });
        livekit = { url: cfg.url, ...minted };
      }
    }

    return NextResponse.json({
      ok: true,
      action,
      role: result.targetRole,
      ...(livekit ? { livekit } : {}),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.startsWith("FORBIDDEN:")) {
      return NextResponse.json({ error: msg.slice(10).trim() }, { status: 403 });
    }
    if (msg.startsWith("NOT_FOUND:")) {
      return NextResponse.json({ error: msg.slice(10).trim() }, { status: 404 });
    }
    if (msg.startsWith("BAD_REQUEST:")) {
      return NextResponse.json({ error: msg.slice(12).trim() }, { status: 400 });
    }
    if (msg.startsWith("GONE:")) {
      return NextResponse.json({ error: msg.slice(5).trim() }, { status: 410 });
    }
    return NextResponse.json({ error: "Failed to update room role." }, { status: 500 });
  }
}
