import { onSchedule } from "firebase-functions/v2/scheduler";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";

initializeApp();
const db = getFirestore();
const messaging = getMessaging();

function isWithinQuietHours(prefs, now = new Date()) {
  if (!prefs.quietHoursEnabled) return false;
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: prefs.timezone || "UTC",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    const current = (h % 24) * 60 + m;

    const [sh, sm] = (prefs.quietHoursStart || "22:00").split(":").map(Number);
    const [eh, em] = (prefs.quietHoursEnd || "08:00").split(":").map(Number);
    const start = sh * 60 + sm;
    const end = eh * 60 + em;

    if (start === end) return false;
    if (start > end) return current >= start || current < end;
    return current >= start && current < end;
  } catch {
    return false;
  }
}

/**
 * Hourly scheduled engagement check (Firebase Cloud Functions v2).
 * Evaluates couple activity and dispatches personalized FCM push + in-app nudges
 * while enforcing quiet hours, cooldowns, preferences, and lock-screen privacy.
 */
export const runSmartEngagementScheduler = onSchedule(
  { schedule: "every 60 minutes", timeZone: "UTC" },
  async () => {
    const now = new Date();
    const nowMs = now.getTime();
    const couplesSnap = await db.collection("couples").get();

    for (const coupleDoc of couplesSnap.docs) {
      const couple = coupleDoc.data();
      const memberIds = couple.memberIds || [];

      for (const userId of memberIds) {
        const prefSnap = await db
          .collection("notification_preferences")
          .doc(userId)
          .get();
        const prefs = {
          pushEnabled: false,
          memoryReminders: true,
          gameNotifications: true,
          quietHoursEnabled: true,
          quietHoursStart: "22:00",
          quietHoursEnd: "08:00",
          detailedLockScreen: false,
          timezone: "UTC",
          ...(prefSnap.exists ? prefSnap.data() : {}),
        };

        if (isWithinQuietHours(prefs, now)) continue;

        const logsSnap = await db
          .collection("notification_delivery_logs")
          .where("userId", "==", userId)
          .get();

        const lastPromoMs = logsSnap.docs.reduce((max, d) => {
          const ts = d.data().sentAt;
          const ms = ts && typeof ts.toMillis === "function" ? ts.toMillis() : 0;
          return Math.max(max, ms);
        }, 0);

        if (lastPromoMs > 0 && nowMs - lastPromoMs < 24 * 60 * 60 * 1000) {
          continue;
        }

        const memSnap = await db
          .collection("dailyMemories")
          .where("coupleId", "==", coupleDoc.id)
          .get();

        const myMems = memSnap.docs
          .map((d) => d.data())
          .filter((m) => m.userId === userId);
        const latestMemMs = Math.max(
          0,
          ...myMems.map((m) =>
            m.createdAt && typeof m.createdAt.toMillis === "function"
              ? m.createdAt.toMillis()
              : 0
          )
        );

        if (latestMemMs > 0 && nowMs - latestMemMs < 24 * 60 * 60 * 1000) {
          continue;
        }

        if (!prefs.memoryReminders) continue;

        const partnerId = memberIds.find((id) => id !== userId);
        let partnerName = "your partner";
        if (partnerId) {
          const pSnap = await db.collection("users").doc(partnerId).get();
          if (pSnap.exists && pSnap.data().name) partnerName = pSnap.data().name;
        }

        const title = "Missing your favourite person? ❤️";
        const body = `Capture a quick moment for ${partnerName} — upload today's photo in TwoFrames!`;

        const notifRef = db.collection("notifications").doc();
        await notifRef.set({
          coupleId: coupleDoc.id,
          recipientId: userId,
          senderId: "system",
          type: "game_invite",
          title,
          body,
          category: "romantic",
          triggerCondition: "no_memory_24h",
          deepLink: "/dashboard",
          priority: "normal",
          linkTab: "notifications",
          read: false,
          createdAt: FieldValue.serverTimestamp(),
        });

        let pushStatus = "skipped_disabled";
        if (prefs.pushEnabled) {
          const tokensSnap = await db
            .collection("user_fcm_tokens")
            .where("userId", "==", userId)
            .where("active", "==", true)
            .get();
          const tokens = tokensSnap.docs
            .map((d) => d.data().token)
            .filter(Boolean);

          if (tokens.length > 0) {
            const pushTitle = prefs.detailedLockScreen ? title : "TwoFrames";
            const pushBody = prefs.detailedLockScreen
              ? body
              : "You have a quiet moment waiting in your private space 💕";

            const res = await messaging.sendEachForMulticast({
              tokens,
              data: {
                notificationId: notifRef.id,
                title: pushTitle,
                body: pushBody,
                deepLink: "/dashboard",
              },
              webpush: { fcmOptions: { link: "/dashboard" } },
            });
            pushStatus = res.successCount > 0 ? "sent" : "failed";
          } else {
            pushStatus = "skipped_no_token";
          }
        }

        await db.collection("notification_delivery_logs").add({
          userId,
          coupleId: coupleDoc.id,
          notificationId: notifRef.id,
          templateId: "no_memory_24h_romantic_1",
          category: "romantic",
          triggerCondition: "no_memory_24h",
          priority: "normal",
          channel: pushStatus === "sent" ? "both" : "in_app",
          pushStatus,
          sentAt: FieldValue.serverTimestamp(),
        });
      }
    }
  }
);
