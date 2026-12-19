import type { Timestamp } from "firebase/firestore";
import type { GameType } from "./playzone";

export type RoomRole = "owner" | "admin" | "member";

export type RoomThemeId =
  | "romantic_rose"
  | "midnight_velvet"
  | "starlight_blue"
  | "warm_amber";

export type RoomBackgroundId =
  | "default"
  | "aurora_glow"
  | "rose_dusk"
  | "starfield"
  | "candlelight";

export interface ChatRoom {
  id: string;
  name: string;
  description: string;
  avatarUrl?: string | null;
  inviteCode: string;
  isPrivate: boolean;
  coupleId?: string | null;
  ownerId: string;
  memberIds: string[];
  theme: RoomThemeId;
  customBackground?: RoomBackgroundId;
  customBackgroundUrl?: string | null;
  pinnedMessageId?: string | null;
  lastMessageText?: string | null;
  lastMessageSenderId?: string | null;
  lastMessageAt?: Timestamp | null;
  lastJoinCode?: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ChatRoomMember {
  id: string; // `${roomId}_${userId}`
  roomId: string;
  userId: string;
  name: string;
  avatarUrl?: string | null;
  role: RoomRole;
  joinCode?: string;
  joinedAt: Timestamp;
  lastReadAt?: Timestamp | null;
  unreadCount: number;
}

export interface ChatRoomInvite {
  code: string;
  roomId: string;
  roomName: string;
  createdBy: string;
  coupleId?: string | null;
  active: boolean;
  createdAt: Timestamp;
}

export type ChatMessageType =
  | "text"
  | "image"
  | "voice"
  | "game_invite"
  | "gift"
  | "system";

export interface ChatReplyRef {
  messageId: string;
  senderName: string;
  preview: string;
  type: ChatMessageType;
}

export interface ChatGameInviteRef {
  gameId: string;
  gameType: GameType;
  gameName: string;
}

export interface ChatVirtualGift {
  giftId: string;
  emoji: string;
  title: string;
  note?: string;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string | null;
  type: ChatMessageType;
  text: string;
  replyTo?: ChatReplyRef | null;
  attachmentUrl?: string | null;
  attachmentId?: string | null;
  audioDurationSec?: number | null;
  gameInvite?: ChatGameInviteRef | null;
  gift?: ChatVirtualGift | null;
  reactions: Record<string, string[]>; // emoji -> array of uids
  readBy: string[];
  editedAt?: Timestamp | null;
  deleted?: boolean;
  createdAt: Timestamp;
  updatedAt?: Timestamp | null;
}

export interface ChatTypingStatus {
  id: string; // `${roomId}_${userId}`
  roomId: string;
  userId: string;
  userName: string;
  isTyping: boolean;
  updatedAt: Timestamp;
}

export interface ChatPresence {
  userId: string;
  online: boolean;
  activeRoomId?: string | null;
  lastSeenAt: Timestamp;
}

export interface RoomActivityEntry {
  id: string;
  text: string;
  actorName: string;
  createdAtMs: number;
}

export interface ChatRoomSettings {
  roomId: string;
  sharedNotes: string;
  theme: RoomThemeId;
  customBackground: RoomBackgroundId;
  customBackgroundUrl?: string | null;
  allowMemberEditDelete: boolean;
  activityLog: RoomActivityEntry[];
  updatedAt: Timestamp;
}

export interface ChatAttachment {
  id: string;
  roomId: string;
  messageId?: string | null;
  uploaderId: string;
  kind: "image" | "voice";
  url: string;
  mimeType: string;
  sizeBytes: number;
  durationSec?: number | null;
  createdAt: Timestamp;
}

export const ROOM_THEMES: {
  id: RoomThemeId;
  label: string;
  accentClass: string;
  bubbleSelfClass: string;
  ringClass: string;
}[] = [
  {
    id: "romantic_rose",
    label: "Romantic Rose",
    accentClass: "from-rose-500 to-pink-600",
    bubbleSelfClass: "from-rose-500/85 to-pink-600/85 border-rose-300/35",
    ringClass: "border-rose-400/35",
  },
  {
    id: "midnight_velvet",
    label: "Midnight Velvet",
    accentClass: "from-purple-500 to-indigo-600",
    bubbleSelfClass: "from-purple-500/85 to-indigo-600/85 border-purple-300/35",
    ringClass: "border-purple-400/35",
  },
  {
    id: "starlight_blue",
    label: "Starlight Blue",
    accentClass: "from-cyan-500 to-blue-600",
    bubbleSelfClass: "from-cyan-500/85 to-blue-600/85 border-cyan-300/35",
    ringClass: "border-cyan-400/35",
  },
  {
    id: "warm_amber",
    label: "Warm Candle",
    accentClass: "from-amber-500 to-rose-500",
    bubbleSelfClass: "from-amber-500/85 to-rose-500/85 border-amber-300/35",
    ringClass: "border-amber-400/35",
  },
];

export const ROOM_BACKGROUNDS: {
  id: RoomBackgroundId;
  label: string;
  bgStyle: string;
}[] = [
  {
    id: "default",
    label: "TwoFrames Dark",
    bgStyle: "bg-[#0d0718]/90",
  },
  {
    id: "aurora_glow",
    label: "Velvet Aurora",
    bgStyle: "bg-[radial-gradient(ellipse_at_top_right,_rgba(168,85,247,0.22),_rgba(13,7,24,0.96)_60%)]",
  },
  {
    id: "rose_dusk",
    label: "Rose Dusk",
    bgStyle: "bg-[radial-gradient(ellipse_at_bottom_left,_rgba(244,63,94,0.22),_rgba(15,8,26,0.96)_62%)]",
  },
  {
    id: "starfield",
    label: "Starry Night",
    bgStyle: "bg-[radial-gradient(circle_at_top_left,_rgba(56,189,248,0.18),_rgba(9,10,24,0.97)_62%)]",
  },
  {
    id: "candlelight",
    label: "Candlelight",
    bgStyle: "bg-[radial-gradient(ellipse_at_center,_rgba(251,191,36,0.14),_rgba(16,9,20,0.97)_68%)]",
  },
];

export const VIRTUAL_GIFTS: {
  id: string;
  emoji: string;
  title: string;
  defaultNote: string;
}[] = [
  {
    id: "rose_bouquet",
    emoji: "🌹",
    title: "Rose Bouquet",
    defaultNote: "Thinking of you right now!",
  },
  {
    id: "warm_coffee",
    emoji: "☕",
    title: "Warm Coffee",
    defaultNote: "Sending you cozy morning energy.",
  },
  {
    id: "love_letter",
    emoji: "💌",
    title: "Love Note",
    defaultNote: "You mean the world to me.",
  },
  {
    id: "cozy_hug",
    emoji: "🧸",
    title: "Tight Hug",
    defaultNote: "Wish I could hug you this second!",
  },
  {
    id: "starlight_wish",
    emoji: "✨",
    title: "Starlight Wish",
    defaultNote: "Here is to our next adventure together.",
  },
  {
    id: "sweet_treat",
    emoji: "🍫",
    title: "Sweet Treat",
    defaultNote: "You deserve something sweet today!",
  },
];

export const CONVERSATION_STARTERS: string[] = [
  "What was your favorite tiny moment of our week?",
  "If we teleported anywhere for dinner tonight, where are we going?",
  "What song reminds you most of us lately?",
  "Rate your mood from 1 to 10 right now and tell me why!",
  "Pick one memory from our Gallery you want to recreate soon!",
  "What is one thing I can do to make your tomorrow easier?",
];

export const QUICK_EMOJIS = [
  "❤️",
  "😂",
  "🥺",
  "🥰",
  "🔥",
  "✨",
  "😘",
  "🫶",
  "🎉",
  "👏",
  "🌹",
  "☕",
];
