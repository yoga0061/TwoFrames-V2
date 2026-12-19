import type { Timestamp } from "firebase/firestore";

export type LiveSpaceVisibility = "private" | "friends" | "public";
export type LiveSpaceStatus = "scheduled" | "live" | "ended" | "cancelled";
export type LiveSpaceRole = "host" | "co_host" | "speaker" | "listener";

export interface CoHostPermissions {
  canManageRequests: boolean;
  canPromoteToSpeaker: boolean;
  canRemoveParticipants: boolean;
  canInviteParticipants: boolean;
  canLockRoom: boolean;
}

export const DEFAULT_CO_HOST_PERMISSIONS: CoHostPermissions = {
  canManageRequests: true,
  canPromoteToSpeaker: true,
  canRemoveParticipants: false,
  canInviteParticipants: true,
  canLockRoom: false,
};

export interface LiveSpaceCategory {
  id: string;
  label: string;
  emoji: string;
}

export interface LiveSpaceTemplate {
  id: string;
  label: string;
  emoji: string;
  category: string;
  defaultTitle: string;
  defaultDescription: string;
  suggestedVisibility: LiveSpaceVisibility;
}

export const LIVE_SPACE_TEMPLATES: LiveSpaceTemplate[] = [
  {
    id: "couple_hangout",
    label: "Couple Hangout",
    emoji: "❤️",
    category: "couple_hangout",
    defaultTitle: "Our Cozy Hangout",
    defaultDescription: "Just us two catching up and sharing our day.",
    suggestedVisibility: "private",
  },
  {
    id: "late_night",
    label: "Late Night Talks",
    emoji: "🌙",
    category: "late_night",
    defaultTitle: "Late Night Talks",
    defaultDescription: "Soft voices, deep thoughts, and midnight stories.",
    suggestedVisibility: "private",
  },
  {
    id: "friends_adda",
    label: "Friends Adda",
    emoji: "🎉",
    category: "friends_adda",
    defaultTitle: "Friends Adda",
    defaultDescription: "Bring the crew in for laughs and live stories.",
    suggestedVisibility: "friends",
  },
  {
    id: "double_date",
    label: "Double Date Conversations",
    emoji: "💕",
    category: "relationship",
    defaultTitle: "Double Date Hangout",
    defaultDescription: "Stories, games, and good vibes with another couple.",
    suggestedVisibility: "friends",
  },
  {
    id: "long_distance",
    label: "Long Distance Hangout",
    emoji: "🫶",
    category: "couple_hangout",
    defaultTitle: "Miles Apart, Close at Heart",
    defaultDescription: "Audio room for staying close across distances.",
    suggestedVisibility: "private",
  },
  {
    id: "relationship_talks",
    label: "Relationship Discussions",
    emoji: "❤️",
    category: "relationship",
    defaultTitle: "Relationship Talks",
    defaultDescription: "Honest, supportive conversations about love.",
    suggestedVisibility: "public",
  },
  {
    id: "wedding_planning",
    label: "Wedding Planning",
    emoji: "👰",
    category: "friends_adda",
    defaultTitle: "Wedding Planning Room",
    defaultDescription: "Coordinate ideas, music, and timelines together.",
    suggestedVisibility: "friends",
  },
  {
    id: "birthday_surprise",
    label: "Birthday Surprise Planning",
    emoji: "🎂",
    category: "friends_adda",
    defaultTitle: "Birthday Surprise Prep",
    defaultDescription: "Secret live planning room for the big surprise.",
    suggestedVisibility: "private",
  },
  {
    id: "music_chill",
    label: "Music & Chill",
    emoji: "🎵",
    category: "music_chill",
    defaultTitle: "Music & Chill",
    defaultDescription: "Relaxed hangouts, playlists, and mellow conversations.",
    suggestedVisibility: "public",
  },
  {
    id: "study_together",
    label: "Study Together",
    emoji: "📚",
    category: "study",
    defaultTitle: "Study Together",
    defaultDescription: "Quiet focus room with short break check-ins.",
    suggestedVisibility: "public",
  },
];

export const LIVE_SPACE_CATEGORIES: LiveSpaceCategory[] = [
  { id: "couple_hangout", label: "Couple Hangout", emoji: "❤️" },
  { id: "friends_adda", label: "Friends Adda", emoji: "🎉" },
  { id: "late_night", label: "Late Night Talks", emoji: "🌙" },
  { id: "music_chill", label: "Music & Chill", emoji: "🎵" },
  { id: "deep_talks", label: "Deep Conversations", emoji: "🫶" },
  { id: "gaming", label: "Gaming & Fun", emoji: "🎮" },
  { id: "study", label: "Study Together", emoji: "📚" },
  { id: "random", label: "Random Conversations", emoji: "😂" },
  { id: "relationship", label: "Relationship Talks", emoji: "💕" },
];

export const LIVE_SPACE_REACTIONS = ["❤️", "🔥", "😂", "👏", "🎉", "🫶"] as const;

export interface LiveSpace {
  id: string;
  title: string;
  description: string;
  emoji: string;
  coverUrl?: string | null;
  category: string;
  visibility: LiveSpaceVisibility;
  status: LiveSpaceStatus;
  hostId: string;
  hostName: string;
  hostAvatar?: string | null;
  coupleId?: string | null;
  inviteCode?: string | null;
  invitedUserIds: string[];
  bannedUserIds: string[];
  maxParticipants: number;
  maxCoHosts?: number;
  coHostIds?: string[];
  coHostPermissions?: Record<string, CoHostPermissions>;
  allowAudienceParticipation: boolean;
  allowSpeakerRequests: boolean;
  allowHandRaise?: boolean;
  locked: boolean;
  participantCount: number;
  speakerCount: number;
  scheduledAt?: Timestamp | null;
  startedAt?: Timestamp | null;
  endedAt?: Timestamp | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface LiveSpaceParticipant {
  userId: string;
  spaceId: string;
  name: string;
  avatarUrl?: string | null;
  role: LiveSpaceRole;
  coHostPermissions?: CoHostPermissions | null;
  pendingInviteRole?: "co_host" | "speaker" | null;
  pendingInviteBy?: string | null;
  connectionStatus?: "connected" | "reconnecting" | "offline";
  microphoneState?: "on" | "muted" | "disabled";
  isMuted: boolean;
  handRaised: boolean;
  isSpeaking?: boolean;
  joinedAt: Timestamp;
  lastSeenAt: Timestamp;
}

export interface SpeakerRequest {
  id: string;
  spaceId: string;
  userId: string;
  userName: string;
  status: "pending" | "approved" | "rejected";
  createdAt: Timestamp;
}

export interface SpaceReaction {
  id: string;
  spaceId: string;
  userId: string;
  userName: string;
  emoji: string;
  createdAt: Timestamp;
}

export interface SpaceReport {
  id?: string;
  spaceId: string;
  reporterId: string;
  targetUserId?: string | null;
  reason: string;
  details?: string;
  createdAt?: Timestamp;
}
