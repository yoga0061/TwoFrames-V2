import type {
  EngagementTrigger,
  NotificationCategory,
  NotificationDeliveryLog,
  NotificationPreferences,
  NotificationPriority,
} from "@/types/notifications";

const BASE_DEFAULT_PREFERENCES: Omit<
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

export function mergeWithDefaultPreferences(
  userId: string,
  coupleId: string | null,
  raw?: Partial<NotificationPreferences> | null
): NotificationPreferences {
  return {
    ...BASE_DEFAULT_PREFERENCES,
    ...(raw || {}),
    userId,
    coupleId: raw?.coupleId ?? coupleId,
  };
}

function parseHmToMinutes(hm: string, fallbackMinutes: number): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hm || "").trim());
  if (!match) return fallbackMinutes;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return fallbackMinutes;
  return h * 60 + m;
}

export function getLocalMinutesInTimezone(
  timezone: string,
  now: Date = new Date()
): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone || "UTC",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);

    const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
    return (hour % 24) * 60 + minute;
  } catch {
    return now.getUTCHours() * 60 + now.getUTCMinutes();
  }
}

export function getLocalDateStringInTimezone(
  timezone: string,
  now: Date = new Date()
): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const y = parts.find((p) => p.type === "year")?.value ?? "1970";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/**
 * Checks whether `now` falls within the user's configured quiet hours in their local timezone.
 * Also protects against nighttime promotional pings (22:00 - 08:00) if quietHoursStart/End is invalid.
 */
export function isWithinQuietHours(
  prefs: Pick<
    NotificationPreferences,
    "quietHoursEnabled" | "quietHoursStart" | "quietHoursEnd" | "timezone"
  >,
  now: Date = new Date()
): boolean {
  if (!prefs.quietHoursEnabled) return false;

  const currentMins = getLocalMinutesInTimezone(prefs.timezone, now);
  const startMins = parseHmToMinutes(prefs.quietHoursStart, 22 * 60);
  const endMins = parseHmToMinutes(prefs.quietHoursEnd, 8 * 60);

  if (startMins === endMins) return false;

  // Overnight wrap-around (e.g. 22:00 -> 08:00)
  if (startMins > endMins) {
    return currentMins >= startMins || currentMins < endMins;
  }

  // Same-day window (e.g. 13:00 -> 15:00)
  return currentMins >= startMins && currentMins < endMins;
}

export function isCategoryEnabled(
  prefs: NotificationPreferences,
  category: NotificationCategory,
  trigger: EngagementTrigger
): boolean {
  switch (category) {
    case "romantic":
      return prefs.romanticReminders;
    case "funny":
      return prefs.romanticReminders || prefs.memoryReminders;
    case "engagement":
      if (trigger === "no_memory_24h" || trigger === "couple_inactive_48h") {
        return prefs.memoryReminders;
      }
      return prefs.gameNotifications;
    case "gamification":
      if (trigger === "mystery_drop_available" || trigger === "mystery_drop_sent") {
        return prefs.mysteryDropNotifications;
      }
      return prefs.xpNotifications;
    case "partner_activity":
      if (
        trigger === "game_invite" ||
        trigger === "game_turn" ||
        trigger === "game_result"
      ) {
        return prefs.gameNotifications;
      }
      if (trigger === "mystery_drop_sent") {
        return prefs.mysteryDropNotifications;
      }
      if (trigger === "reward_redeemed") {
        return prefs.xpNotifications;
      }
      return prefs.partnerActivityNotifications;
    case "anniversary":
      return prefs.anniversaryReminders;
    default:
      return true;
  }
}

export function isPromotionalTrigger(trigger: EngagementTrigger): boolean {
  return (
    trigger === "no_memory_24h" ||
    trigger === "couple_inactive_48h" ||
    trigger === "daily_game_available" ||
    trigger === "mystery_drop_available" ||
    trigger === "close_to_achievement" ||
    trigger === "unread_pending"
  );
}

export function shouldSkipPromotionalByFrequency(
  prefs: Pick<NotificationPreferences, "frequency">,
  recentPromoTimestampsMs: number[],
  nowMs: number = Date.now()
): boolean {
  const sorted = [...recentPromoTimestampsMs].sort((a, b) => b - a);
  const latest = sorted[0];

  if (prefs.frequency === "low") {
    const hours48 = 48 * 60 * 60 * 1000;
    return Boolean(latest && nowMs - latest < hours48);
  }

  if (prefs.frequency === "lively") {
    const hours24 = 24 * 60 * 60 * 1000;
    const hours6 = 6 * 60 * 60 * 1000;
    const countLast24h = sorted.filter((t) => nowMs - t < hours24).length;
    if (countLast24h >= 2) return true;
    return Boolean(latest && nowMs - latest < hours6);
  }

  // Default "balanced": max 1 engagement reminder per 24 hours
  const hours24 = 24 * 60 * 60 * 1000;
  return Boolean(latest && nowMs - latest < hours24);
}

export function isDuplicateTrigger(
  trigger: EngagementTrigger,
  recentLogs: Pick<NotificationDeliveryLog, "triggerCondition" | "sentAt">[],
  nowMs: number = Date.now(),
  cooldownHours = 20
): boolean {
  const cooldownMs = cooldownHours * 60 * 60 * 1000;
  return recentLogs.some((log) => {
    if (log.triggerCondition !== trigger) return false;
    const sentMs =
      typeof (log.sentAt as { toMillis?: () => number })?.toMillis === "function"
        ? (log.sentAt as { toMillis: () => number }).toMillis()
        : 0;
    return sentMs > 0 && nowMs - sentMs < cooldownMs;
  });
}

export function isNotificationPaused(
  prefs: Pick<NotificationPreferences, "pausedUntil">,
  nowMs: number = Date.now()
): boolean {
  return Boolean(prefs.pausedUntil && prefs.pausedUntil > nowMs);
}

export function isWithinScheduleWindow(
  prefs: Pick<
    NotificationPreferences,
    "scheduleStartTime" | "scheduleEndTime" | "timezone"
  >,
  now: Date = new Date()
): boolean {
  const currentMins = getLocalMinutesInTimezone(prefs.timezone, now);
  const startMins = parseHmToMinutes(prefs.scheduleStartTime || "09:00", 9 * 60);
  const endMins = parseHmToMinutes(prefs.scheduleEndTime || "22:00", 22 * 60);
  if (startMins === endMins) return true;
  if (startMins < endMins) {
    return currentMins >= startMins && currentMins < endMins;
  }
  return currentMins >= startMins || currentMins < endMins;
}

export function getLoveReminderIntervalMs(
  prefs: Pick<
    NotificationPreferences,
    "loveReminderFrequency" | "customIntervalHours"
  >
): number | null {
  switch (prefs.loveReminderFrequency) {
    case "every_1h":
      return 60 * 60 * 1000;
    case "every_2h":
      return 2 * 60 * 60 * 1000;
    case "every_4h":
      return 4 * 60 * 60 * 1000;
    case "daily":
      return 24 * 60 * 60 * 1000;
    case "custom": {
      const hours = Math.min(Math.max(Number(prefs.customIntervalHours || 3), 1), 24);
      return hours * 60 * 60 * 1000;
    }
    case "off":
    default:
      return null;
  }
}

export function shouldSendHourlyLoveReminder(params: {
  prefs: NotificationPreferences;
  now?: Date;
  lastActiveMs?: number | null;
  recentActivityCooldownMs?: number;
}): { allowed: boolean; reason: string } {
  const now = params.now ?? new Date();
  const nowMs = now.getTime();
  const prefs = params.prefs;

  if (!prefs.loveReminderEnabled || prefs.loveReminderFrequency === "off") {
    return { allowed: false, reason: "reminders_disabled" };
  }
  if (!prefs.pushEnabled) {
    return { allowed: false, reason: "push_disabled" };
  }
  if (isNotificationPaused(prefs, nowMs)) {
    return { allowed: false, reason: "paused" };
  }
  if (isWithinQuietHours(prefs, now)) {
    return { allowed: false, reason: "quiet_hours" };
  }
  if (!isWithinScheduleWindow(prefs, now)) {
    return { allowed: false, reason: "outside_schedule" };
  }

  const intervalMs = getLoveReminderIntervalMs(prefs);
  if (!intervalMs) {
    return { allowed: false, reason: "frequency_off" };
  }

  // Skip when user was recently active in TwoFrames (default 30 min)
  const activeCooldownMs = params.recentActivityCooldownMs ?? 30 * 60 * 1000;
  if (params.lastActiveMs && nowMs - params.lastActiveMs < activeCooldownMs) {
    return { allowed: false, reason: "recently_active" };
  }

  // Respect minimum interval since last delivered love reminder (allow 2 min cron drift)
  const minSpacingMs = Math.max(intervalMs - 2 * 60 * 1000, 15 * 60 * 1000);
  if (prefs.lastDeliveredAt && nowMs - prefs.lastDeliveredAt < minSpacingMs) {
    return { allowed: false, reason: "interval_cooldown" };
  }

  // Enforce per-day delivery cap in user's local timezone
  const todayLocal = getLocalDateStringInTimezone(prefs.timezone, now);
  const countToday =
    prefs.dailyCountResetDate === todayLocal
      ? Number(prefs.dailyNotificationCount || 0)
      : 0;
  const maxDaily = Math.min(Math.max(Number(prefs.dailyLimit ?? 8), 1), 24);
  if (countToday >= maxDaily) {
    return { allowed: false, reason: "daily_limit_reached" };
  }

  return { allowed: true, reason: "eligible" };
}

export function getEffectivePushContent(params: {
  title: string;
  body: string;
  privateTitle?: string;
  privateBody?: string;
  detailedLockScreen: boolean;
  priority: NotificationPriority;
}): { title: string; body: string } {
  if (params.detailedLockScreen) {
    return { title: params.title, body: params.body };
  }
  return {
    title: params.privateTitle || "TwoFrames",
    body:
      params.privateBody ||
      (params.priority === "high"
        ? "You have a new update from your partner 💕"
        : "Something sweet is waiting in TwoFrames ✨"),
  };
}
