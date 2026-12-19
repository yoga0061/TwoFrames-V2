import type {
  CoHostPermissions,
  LiveSpaceRole,
} from "@/types/liveSpaces";

export const ROLE_RANK: Record<LiveSpaceRole, number> = {
  host: 4,
  co_host: 3,
  speaker: 2,
  listener: 1,
};

export function canPublishAudio(role: LiveSpaceRole): boolean {
  return role === "host" || role === "co_host" || role === "speaker";
}

export function canManageSpeakerRequests(
  actorRole: LiveSpaceRole,
  actorPermissions?: CoHostPermissions | null
): boolean {
  if (actorRole === "host") return true;
  if (actorRole === "co_host") return Boolean(actorPermissions?.canManageRequests);
  return false;
}

export function canPromoteToSpeaker(
  actorRole: LiveSpaceRole,
  actorPermissions?: CoHostPermissions | null
): boolean {
  if (actorRole === "host") return true;
  if (actorRole === "co_host") return Boolean(actorPermissions?.canPromoteToSpeaker);
  return false;
}

export function canDemoteToListener(
  actorRole: LiveSpaceRole,
  targetRole: LiveSpaceRole,
  actorPermissions?: CoHostPermissions | null
): boolean {
  if (targetRole === "host" || targetRole === "listener") return false;
  if (actorRole === "host") return true;
  if (actorRole === "co_host" && targetRole === "speaker") {
    return Boolean(actorPermissions?.canPromoteToSpeaker);
  }
  return false;
}

export function canAppointCoHost(actorRole: LiveSpaceRole): boolean {
  return actorRole === "host";
}

export function canRevokeCoHost(
  actorRole: LiveSpaceRole,
  targetRole: LiveSpaceRole
): boolean {
  return actorRole === "host" && targetRole === "co_host";
}

export function canRemoveParticipant(
  actorRole: LiveSpaceRole,
  targetRole: LiveSpaceRole,
  actorPermissions?: CoHostPermissions | null
): boolean {
  if (targetRole === "host") return false;
  if (actorRole === "host") return true;
  if (
    actorRole === "co_host" &&
    Boolean(actorPermissions?.canRemoveParticipants) &&
    ROLE_RANK[targetRole] < ROLE_RANK.co_host
  ) {
    return true;
  }
  return false;
}

export function canLockSpace(
  actorRole: LiveSpaceRole,
  actorPermissions?: CoHostPermissions | null
): boolean {
  if (actorRole === "host") return true;
  if (actorRole === "co_host") return Boolean(actorPermissions?.canLockRoom);
  return false;
}

export function canEndSpace(actorRole: LiveSpaceRole): boolean {
  return actorRole === "host";
}

export function canTransferHost(
  actorRole: LiveSpaceRole,
  actorUid: string,
  targetUid: string
): boolean {
  return actorRole === "host" && Boolean(targetUid) && actorUid !== targetUid;
}

export function getRoleBadgeMeta(role: LiveSpaceRole): {
  label: string;
  className: string;
} {
  switch (role) {
    case "host":
      return {
        label: "HOST",
        className:
          "bg-amber-500/20 text-amber-200 border border-amber-400/30",
      };
    case "co_host":
      return {
        label: "CO-HOST",
        className:
          "bg-rose-500/20 text-rose-200 border border-rose-400/30",
      };
    case "speaker":
      return {
        label: "SPEAKER",
        className:
          "bg-sky-500/20 text-sky-200 border border-sky-400/30",
      };
    default:
      return {
        label: "LISTENER",
        className: "bg-white/10 text-white/60 border border-white/10",
      };
  }
}
