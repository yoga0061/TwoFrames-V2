import type { Timestamp } from "firebase/firestore";

export interface VoiceCategory {
  id: string;
  label: string;
  emoji: string;
}

export const VOICE_CATEGORIES: VoiceCategory[] = [
  { id: "good_morning", label: "Good Morning", emoji: "❤️" },
  { id: "good_night", label: "Good Night", emoji: "🌙" },
  { id: "miss_you", label: "I Miss You", emoji: "🥺" },
  { id: "love_messages", label: "Love Messages", emoji: "💕" },
  { id: "daily_stories", label: "Daily Stories", emoji: "🎙️" },
  { id: "funny_moments", label: "Funny Moments", emoji: "😂" },
  { id: "future_messages", label: "Future Messages", emoji: "💌" },
  { id: "special_occasions", label: "Special Occasions", emoji: "🎂" },
  { id: "random_thoughts", label: "Random Thoughts", emoji: "✨" },
];

export const VOICE_PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;

export interface VoiceRecording {
  id: string;
  coupleId: string;
  senderId: string;
  senderName: string;
  recipientIds: string[];
  title: string;
  description?: string;
  category: string;
  storageAssetId: string; // Cloudinary authenticated public_id or scoped path
  audioUrl: string; // Signed/authorized playback reference
  audioFormat: string;
  durationSec: number;
  fileSizeBytes: number;
  favouriteBy: string[];
  listenedBy: string[];
  albumIds: string[];
  scheduledAt?: Timestamp | null;
  status: "ready" | "scheduled" | "cancelled";
  accessPolicy: "couple_only";
  reactions: Record<string, string[]>;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface VoiceReply {
  id: string;
  recordingId: string;
  coupleId: string;
  senderId: string;
  senderName: string;
  kind: "text" | "audio";
  text?: string;
  audioUrl?: string | null;
  durationSec?: number | null;
  createdAt: Timestamp;
}

export interface VoiceAlbum {
  id: string;
  coupleId: string;
  name: string;
  emoji: string;
  createdBy: string;
  recordingIds: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
