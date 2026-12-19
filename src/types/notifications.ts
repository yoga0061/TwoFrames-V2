import type { Timestamp } from "firebase/firestore";

export type NotificationCategory =
  | "romantic"
  | "funny"
  | "engagement"
  | "gamification"
  | "partner_activity"
  | "anniversary";

export type NotificationPriority = "high" | "normal" | "low";

export type NotificationFrequency = "low" | "balanced" | "lively";

export type LoveReminderFrequency =
  | "off"
  | "every_1h"
  | "every_2h"
  | "every_4h"
  | "daily"
  | "custom";

export type EngagementTrigger =
  | "partner_memory_uploaded"
  | "partner_mood_updated"
  | "partner_future_message"
  | "game_invite"
  | "game_turn"
  | "game_result"
  | "mystery_drop_sent"
  | "reward_redeemed"
  | "level_up"
  | "no_memory_24h"
  | "couple_inactive_48h"
  | "daily_game_available"
  | "mystery_drop_available"
  | "close_to_achievement"
  | "upcoming_anniversary"
  | "unread_pending"
  | "hourly_love_reminder"
  | "partner_miss_you"
  | "partner_virtual_hug"
  | "partner_little_love";

export interface NotificationPreferences {
  userId: string;
  coupleId: string | null;
  pushEnabled: boolean;
  romanticReminders: boolean;
  memoryReminders: boolean;
  gameNotifications: boolean;
  mysteryDropNotifications: boolean;
  xpNotifications: boolean;
  partnerActivityNotifications: boolean;
  anniversaryReminders: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string; // "HH:mm" 24-hour local time
  quietHoursEnd: string; // "HH:mm" 24-hour local time
  frequency: NotificationFrequency;
  detailedLockScreen: boolean;
  timezone: string;
  // Optional Hourly Love Reminder controls (explicitly enabled per user)
  loveReminderEnabled?: boolean;
  loveReminderFrequency?: LoveReminderFrequency;
  customIntervalHours?: number;
  scheduleStartTime?: string; // "HH:mm" local time
  scheduleEndTime?: string; // "HH:mm" local time
  dailyLimit?: number;
  soundEnabled?: boolean;
  pausedUntil?: number | null; // epoch ms
  lastDeliveredAt?: number | null;
  dailyNotificationCount?: number;
  dailyCountResetDate?: string | null; // "YYYY-MM-DD" in user timezone
  updatedAt?: Timestamp | number | null;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: Omit<
  NotificationPreferences,
  "userId" | "coupleId"
> = {
  pushEnabled: false,
  romanticReminders: true,
  memoryReminders: true,
  gameNotifications: true,
  mysteryDropNotifications: true,
  xpNotifications: true,
  partnerActivityNotifications: true,
  anniversaryReminders: true,
  quietHoursEnabled: true,
  quietHoursStart: "22:00",
  quietHoursEnd: "09:00",
  frequency: "balanced",
  detailedLockScreen: false,
  timezone: "UTC",
  loveReminderEnabled: false,
  loveReminderFrequency: "off",
  customIntervalHours: 3,
  scheduleStartTime: "09:00",
  scheduleEndTime: "22:00",
  dailyLimit: 8,
  soundEnabled: true,
  pausedUntil: null,
  lastDeliveredAt: null,
  dailyNotificationCount: 0,
  dailyCountResetDate: null,
};

export interface UserFcmToken {
  id: string;
  userId: string;
  coupleId: string | null;
  token: string;
  platform: "web";
  userAgent: string;
  timezone: string;
  active: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface NotificationDeliveryLog {
  id: string;
  userId: string;
  coupleId: string;
  notificationId: string;
  templateId: string;
  category: NotificationCategory;
  triggerCondition: EngagementTrigger;
  priority: NotificationPriority;
  channel: "in_app" | "push" | "both";
  pushStatus:
    | "sent"
    | "skipped_quiet_hours"
    | "skipped_disabled"
    | "skipped_no_token"
    | "skipped_cooldown"
    | "failed";
  sentAt: Timestamp;
}

export interface EngagementEvent {
  id: string;
  userId: string;
  coupleId: string;
  eventType: string;
  metadata?: Record<string, string | number | boolean>;
  createdAt: Timestamp;
}

export interface NotificationTemplate {
  id: string;
  title: string;
  body: string;
  privateTitle: string;
  privateBody: string;
  category: NotificationCategory;
  triggerCondition: EngagementTrigger;
  deepLink: string;
  priority: NotificationPriority;
  icon: string;
}

export interface PersonalizationContext {
  userName?: string;
  partnerName?: string;
  xpRemaining?: number;
  streakDays?: number;
  daysUntilAnniversary?: number;
  memoriesCount?: number;
  gameTitle?: string;
  dropTitle?: string;
  rewardTitle?: string;
  moodLabel?: string;
  levelNumber?: number;
  levelTitle?: string;
}
