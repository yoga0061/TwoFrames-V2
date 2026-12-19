import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { getAdminDb, getAdminMessaging } from "./firebaseAdmin";
import { selectNotificationTemplate } from "@/lib/notifications/messageLibrary";
import {
  getEffectivePushContent,
  getLocalDateStringInTimezone,
  isCategoryEnabled,
  isDuplicateTrigger,
  isPromotionalTrigger,
  isWithinQuietHours,
  mergeWithDefaultPreferences,
  shouldSkipPromotionalByFrequency,
} from "@/lib/notifications/schedulerRules";
import {
  getLevelInfo,
  type EngagementTrigger,
  type NotificationCategory,
  type NotificationDeliveryLog,
  type NotificationPreferences,
  type NotificationPriority,
  type PersonalizationContext,
} from "@/types";

export interface DispatchNotificationInput {
  coupleId: string;
  recipientId: string;
  senderId: string;
  triggerCondition: EngagementTrigger;
  category?: NotificationCategory;
  priority?: NotificationPriority;
  deepLink?: string;
  linkTab?: "games" | "drops" | "rewards" | "notifications";
  gameType?: string | null;
  gameId?: string | null;
  customTitle?: string;
  customBody?: string;
  context?: PersonalizationContext;
  bypassCooldown?: boolean;
}

export interface DispatchNotificationResult {
  delivered: boolean;
  reason?: string;
  notificationId?: string;
  pushStatus: NotificationDeliveryLog["pushStatus"];
  tokensTargeted: number;
  tokensSent: number;
}

export async function dispatchServerNotification(
  input: DispatchNotificationInput
): Promise<DispatchNotificationResult> {
  const db = getAdminDb();
  const now = new Date();
  const nowMs = now.getTime();

  // 1. Validate recipient & couple membership
  const coupleSnap = await db.collection("couples").doc(input.coupleId).get();
  if (!coupleSnap.exists) {
    return {
      delivered: false,
      reason: "couple_not_found",
      pushStatus: "skipped_disabled",
      tokensTargeted: 0,
      tokensSent: 0,
    };
  }
  const coupleData = coupleSnap.data() as {
    memberIds?: string[];
    relationshipStartDate?: Timestamp;
  };
  const memberIds = coupleData.memberIds || [];
  if (!memberIds.includes(input.recipientId)) {
    return {
      delivered: false,
      reason: "invalid_recipient",
      pushStatus: "skipped_disabled",
      tokensTargeted: 0,
      tokensSent: 0,
    };
  }

  // 2. Load recipient preferences & recent delivery logs
  const [prefSnap, logsSnap, partnerSnap, recipientSnap] = await Promise.all([
    db.collection("notification_preferences").doc(input.recipientId).get(),
    db
      .collection("notification_delivery_logs")
      .where("userId", "==", input.recipientId)
      .get(),
    input.senderId !== "system" && input.senderId !== input.recipientId
      ? db.collection("users").doc(input.senderId).get()
      : Promise.resolve(null),
    db.collection("users").doc(input.recipientId).get(),
  ]);

  const prefs = mergeWithDefaultPreferences(
    input.recipientId,
    input.coupleId,
    prefSnap.exists ? (prefSnap.data() as Partial<NotificationPreferences>) : null
  );

  const recentLogs = logsSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }) as NotificationDeliveryLog)
    .sort((a, b) => {
      const aMs = typeof a.sentAt?.toMillis === "function" ? a.sentAt.toMillis() : 0;
      const bMs = typeof b.sentAt?.toMillis === "function" ? b.sentAt.toMillis() : 0;
      return bMs - aMs;
    })
    .slice(0, 40);

  const recentTemplateIds = recentLogs.slice(0, 8).map((l) => l.templateId);

  const partnerId = memberIds.find((id) => id !== input.recipientId);
  let resolvedPartnerName = input.context?.partnerName;
  if (!resolvedPartnerName && partnerSnap?.exists) {
    resolvedPartnerName = (partnerSnap.data() as { name?: string })?.name;
  }
  if (!resolvedPartnerName && partnerId) {
    const pSnap = await db.collection("users").doc(partnerId).get();
    resolvedPartnerName = (pSnap.data() as { name?: string })?.name;
  }

  const userName = recipientSnap.exists
    ? (recipientSnap.data() as { name?: string })?.name
    : undefined;

  const selected = selectNotificationTemplate(
    input.triggerCondition,
    recentTemplateIds,
    {
      ...input.context,
      userName: input.context?.userName || userName,
      partnerName: resolvedPartnerName || "your partner",
    }
  );

  const category = input.category || selected.template.category;
  const priority = input.priority || selected.template.priority;
  const deepLink = input.deepLink || selected.template.deepLink;
  const title = input.customTitle || selected.title;
  const body = input.customBody || selected.body;

  // 3. Respect category preference
  if (!isCategoryEnabled(prefs, category, input.triggerCondition)) {
    return {
      delivered: false,
      reason: "category_disabled",
      pushStatus: "skipped_disabled",
      tokensTargeted: 0,
      tokensSent: 0,
    };
  }

  // 4. Duplicate & cooldown enforcement
  const isPromo = isPromotionalTrigger(input.triggerCondition);
  if (!input.bypassCooldown && isPromo) {
    if (isDuplicateTrigger(input.triggerCondition, recentLogs, nowMs, 20)) {
      return {
        delivered: false,
        reason: "duplicate_cooldown",
        pushStatus: "skipped_cooldown",
        tokensTargeted: 0,
        tokensSent: 0,
      };
    }

    const promoTimestamps = recentLogs
      .filter((l) => isPromotionalTrigger(l.triggerCondition))
      .map((l) => (typeof l.sentAt?.toMillis === "function" ? l.sentAt.toMillis() : 0))
      .filter((ms) => ms > 0);

    if (shouldSkipPromotionalByFrequency(prefs, promoTimestamps, nowMs)) {
      return {
        delivered: false,
        reason: "frequency_cap",
        pushStatus: "skipped_cooldown",
        tokensTargeted: 0,
        tokensSent: 0,
      };
    }
  }

  // 5. Quiet hours check (promotional reminders are skipped completely during quiet hours;
  //    high-priority real-time notifications are still saved in-app, with push suppressed)
  const inQuietHours = isWithinQuietHours(prefs, now);
  if (inQuietHours && isPromo) {
    return {
      delivered: false,
      reason: "quiet_hours",
      pushStatus: "skipped_quiet_hours",
      tokensTargeted: 0,
      tokensSent: 0,
    };
  }

  // 6. Write notification to Firestore `notifications` collection
  const notifRef = db.collection("notifications").doc();
  const notifType =
    input.triggerCondition === "game_invite" ||
    input.triggerCondition === "game_turn" ||
    input.triggerCondition === "game_result" ||
    input.triggerCondition === "reward_redeemed" ||
    input.triggerCondition === "level_up"
      ? input.triggerCondition
      : input.triggerCondition === "mystery_drop_sent" ||
        input.triggerCondition === "mystery_drop_available"
      ? "mystery_drop"
      : "game_invite";

  await notifRef.set({
    coupleId: input.coupleId,
    recipientId: input.recipientId,
    senderId: input.senderId,
    type: notifType,
    title,
    body,
    category,
    triggerCondition: input.triggerCondition,
    deepLink,
    priority,
    templateId: selected.template.id,
    icon: selected.template.icon,
    privateTitle: selected.privateTitle,
    privateBody: selected.privateBody,
    linkTab: input.linkTab ?? (deepLink.includes("drops") ? "drops" : deepLink.includes("rewards") ? "rewards" : "notifications"),
    gameType: input.gameType ?? null,
    gameId: input.gameId ?? null,
    read: false,
    createdAt: FieldValue.serverTimestamp(),
  });

  // 7. Determine Push delivery via FCM
  let pushStatus: NotificationDeliveryLog["pushStatus"] = "skipped_disabled";
  let tokensTargeted = 0;
  let tokensSent = 0;

  if (!prefs.pushEnabled) {
    pushStatus = "skipped_disabled";
  } else if (inQuietHours) {
    pushStatus = "skipped_quiet_hours";
  } else {
    const tokensSnap = await db
      .collection("user_fcm_tokens")
      .where("userId", "==", input.recipientId)
      .where("active", "==", true)
      .get();

    const tokenDocs = tokensSnap.docs;
    const tokens = tokenDocs
      .map((d) => (d.data() as { token?: string }).token)
      .filter((t): t is string => Boolean(t));

    tokensTargeted = tokens.length;

    if (tokens.length === 0) {
      pushStatus = "skipped_no_token";
    } else {
      const lockContent = getEffectivePushContent({
        title,
        body,
        privateTitle: selected.privateTitle,
        privateBody: selected.privateBody,
        detailedLockScreen: prefs.detailedLockScreen,
        priority,
      });

      try {
        const messaging = getAdminMessaging();
        const response = await messaging.sendEachForMulticast({
          tokens,
          data: {
            notificationId: notifRef.id,
            title: lockContent.title,
            body: lockContent.body,
            deepLink,
            category,
            triggerCondition: input.triggerCondition,
            tag: `${input.triggerCondition}_${notifRef.id}`,
          },
          webpush: {
            headers: {
              Urgency: priority === "high" ? "high" : "normal",
            },
            fcmOptions: {
              link: deepLink,
            },
          },
        });

        tokensSent = response.successCount;
        pushStatus = response.successCount > 0 ? "sent" : "failed";

        // Cleanup stale/invalid tokens automatically
        const cleanupWrites: Promise<unknown>[] = [];
        response.responses.forEach((resp, idx) => {
          if (!resp.success) {
            const code = resp.error?.code;
            if (
              code === "messaging/registration-token-not-registered" ||
              code === "messaging/invalid-registration-token" ||
              code === "messaging/invalid-argument"
            ) {
              cleanupWrites.push(
                tokenDocs[idx].ref.update({
                  active: false,
                  updatedAt: FieldValue.serverTimestamp(),
                })
              );
            }
          }
        });
        if (cleanupWrites.length > 0) {
          await Promise.all(cleanupWrites);
        }
      } catch (err) {
        console.error("[notificationDispatcher] FCM send error:", err);
        pushStatus = "failed";
      }
    }
  }

  // 8. Write immutable server-side audit logs
  await Promise.all([
    db.collection("notification_delivery_logs").add({
      userId: input.recipientId,
      coupleId: input.coupleId,
      notificationId: notifRef.id,
      templateId: selected.template.id,
      category,
      triggerCondition: input.triggerCondition,
      priority,
      channel: pushStatus === "sent" ? "both" : "in_app",
      pushStatus,
      sentAt: FieldValue.serverTimestamp(),
    }),
    db.collection("engagement_events").add({
      userId: input.recipientId,
      coupleId: input.coupleId,
      eventType: `notification_${input.triggerCondition}`,
      metadata: {
        notificationId: notifRef.id,
        pushStatus,
        category,
      },
      createdAt: FieldValue.serverTimestamp(),
    }),
  ]);

  return {
    delivered: true,
    notificationId: notifRef.id,
    pushStatus,
    tokensTargeted,
    tokensSent,
  };
}

/**
 * Evaluates real Firestore activity for a user & couple and triggers at most one
 * prioritized smart engagement notification if an eligible condition is met.
 */
export async function evaluateAndDispatchEngagement(
  userId: string,
  coupleId: string
): Promise<DispatchNotificationResult> {
  const db = getAdminDb();
  const now = new Date();
  const nowMs = now.getTime();

  const [coupleSnap, prefSnap, memoriesSnap, moodsSnap, gamesSnap, dropsSnap, statsSnap, notifsSnap] =
    await Promise.all([
      db.collection("couples").doc(coupleId).get(),
      db.collection("notification_preferences").doc(userId).get(),
      db.collection("dailyMemories").where("coupleId", "==", coupleId).get(),
      db.collection("moods").where("coupleId", "==", coupleId).get(),
      db.collection("playzoneGames").where("coupleId", "==", coupleId).get(),
      db.collection("playzoneDrops").where("coupleId", "==", coupleId).get(),
      db.collection("playzoneStats").doc(coupleId).get(),
      db.collection("notifications").where("coupleId", "==", coupleId).get(),
    ]);

  if (!coupleSnap.exists) {
    return {
      delivered: false,
      reason: "couple_not_found",
      pushStatus: "skipped_disabled",
      tokensTargeted: 0,
      tokensSent: 0,
    };
  }

  const coupleData = coupleSnap.data() as {
    memberIds?: string[];
    relationshipStartDate?: Timestamp;
  };
  const partnerId = (coupleData.memberIds || []).find((id) => id !== userId);
  let partnerName = "your partner";
  if (partnerId) {
    const pSnap = await db.collection("users").doc(partnerId).get();
    partnerName = (pSnap.data() as { name?: string })?.name || "your partner";
  }

  const prefs = mergeWithDefaultPreferences(
    userId,
    coupleId,
    prefSnap.exists ? (prefSnap.data() as Partial<NotificationPreferences>) : null
  );
  const localToday = getLocalDateStringInTimezone(prefs.timezone, now);

  // Extract real timestamps
  const memories = memoriesSnap.docs.map((d) => d.data() as { userId: string; uploadDate?: string; createdAt?: Timestamp });
  const myMemories = memories.filter((m) => m.userId === userId);
  const latestMyMemoryMs = Math.max(
    0,
    ...myMemories.map((m) => (typeof m.createdAt?.toMillis === "function" ? m.createdAt.toMillis() : 0))
  );
  const uploadedToday = myMemories.some((m) => m.uploadDate === localToday);

  const allActivityMs = [
    ...memories.map((m) => (typeof m.createdAt?.toMillis === "function" ? m.createdAt.toMillis() : 0)),
    ...moodsSnap.docs.map((d) => {
      const ts = (d.data() as { createdAt?: Timestamp }).createdAt;
      return typeof ts?.toMillis === "function" ? ts.toMillis() : 0;
    }),
    ...gamesSnap.docs.map((d) => {
      const ts = (d.data() as { updatedAt?: Timestamp }).updatedAt;
      return typeof ts?.toMillis === "function" ? ts.toMillis() : 0;
    }),
  ];
  const latestCoupleActivityMs = Math.max(0, ...allActivityMs);

  const statsData = statsSnap.exists
    ? (statsSnap.data() as {
        totalXp?: number;
        gamesPlayed?: number;
        dropsOpened?: number;
        dailyCheckInDate?: Record<string, string>;
        dailyDropClaimedDate?: Record<string, string>;
      })
    : {};

  const games = gamesSnap.docs.map((d) => d.data() as { createdAt?: Timestamp; updatedAt?: Timestamp; status?: string });
  const playedGameToday = games.some((g) => {
    const ms = typeof g.updatedAt?.toMillis === "function" ? g.updatedAt.toMillis() : 0;
    return ms > 0 && nowMs - ms < 20 * 60 * 60 * 1000;
  });

  const drops = dropsSnap.docs.map((d) => d.data() as { opened?: boolean; recipientId?: string });
  const hasUnopenedDrop = drops.some(
    (d) => !d.opened && (d.recipientId === "both" || d.recipientId === userId)
  );
  const claimedDailyDropToday = statsData.dailyDropClaimedDate?.[userId] === localToday;

  const unreadOldNotifs = notifsSnap.docs.filter((d) => {
    const data = d.data() as { recipientId?: string; read?: boolean; createdAt?: Timestamp };
    if (data.read) return false;
    if (data.recipientId !== userId && data.recipientId !== "all") return false;
    const ms = typeof data.createdAt?.toMillis === "function" ? data.createdAt.toMillis() : 0;
    return ms > 0 && nowMs - ms >= 3 * 60 * 60 * 1000;
  });

  // Check anniversary within 7 days
  let daysUntilAnniversary: number | null = null;
  if (coupleData.relationshipStartDate) {
    const start = coupleData.relationshipStartDate.toDate();
    const currentYearAnniv = new Date(
      now.getFullYear(),
      start.getMonth(),
      start.getDate()
    );
    if (currentYearAnniv.getTime() + 24 * 60 * 60 * 1000 < nowMs) {
      currentYearAnniv.setFullYear(now.getFullYear() + 1);
    }
    const diffDays = Math.ceil(
      (currentYearAnniv.getTime() - nowMs) / (24 * 60 * 60 * 1000)
    );
    if (diffDays >= 0 && diffDays <= 7) {
      daysUntilAnniversary = diffDays;
    }
  }

  const levelInfo = getLevelInfo(statsData.totalXp || 0);
  const closeToLevel = levelInfo.next !== null && levelInfo.xpNeededForNext <= 60;
  const closeToBadge =
    (statsData.gamesPlayed || 0) === 4 || (statsData.dropsOpened || 0) === 2;

  // Priority-ordered trigger selection (only on genuine activity state)
  let selectedTrigger: EngagementTrigger | null = null;
  const ctx: PersonalizationContext = {
    partnerName,
    memoriesCount: memories.length,
    xpRemaining: levelInfo.xpNeededForNext,
  };

  if (daysUntilAnniversary !== null) {
    selectedTrigger = "upcoming_anniversary";
    ctx.daysUntilAnniversary = daysUntilAnniversary;
  } else if (unreadOldNotifs.length > 0) {
    selectedTrigger = "unread_pending";
  } else if (
    latestCoupleActivityMs > 0 &&
    nowMs - latestCoupleActivityMs >= 48 * 60 * 60 * 1000
  ) {
    selectedTrigger = "couple_inactive_48h";
  } else if (
    !uploadedToday &&
    (latestMyMemoryMs === 0 || nowMs - latestMyMemoryMs >= 24 * 60 * 60 * 1000)
  ) {
    selectedTrigger = "no_memory_24h";
  } else if (hasUnopenedDrop || !claimedDailyDropToday) {
    selectedTrigger = "mystery_drop_available";
  } else if (closeToLevel || closeToBadge) {
    selectedTrigger = "close_to_achievement";
  } else if (!playedGameToday) {
    selectedTrigger = "daily_game_available";
  }

  if (!selectedTrigger) {
    return {
      delivered: false,
      reason: "no_eligible_trigger",
      pushStatus: "skipped_cooldown",
      tokensTargeted: 0,
      tokensSent: 0,
    };
  }

  return dispatchServerNotification({
    coupleId,
    recipientId: userId,
    senderId: "system",
    triggerCondition: selectedTrigger,
    context: ctx,
  });
}
