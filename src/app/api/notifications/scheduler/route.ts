import { NextRequest, NextResponse } from "next/server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/server/firebaseAdmin";
import {
  dispatchServerNotification,
  evaluateAndDispatchEngagement,
} from "@/lib/server/notificationDispatcher";
import {
  getLocalDateStringInTimezone,
  mergeWithDefaultPreferences,
  shouldSendHourlyLoveReminder,
} from "@/lib/notifications/schedulerRules";
import { safeSecretCompare } from "@/lib/server/security";
import type { NotificationPreferences } from "@/types/notifications";

async function runScheduler(req: NextRequest) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Firebase Admin SDK is not configured on the server." },
      { status: 503 }
    );
  }

  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = req.headers.get("authorization");
  const provided = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;

  if (cronSecret) {
    if (!provided || !safeSecretCompare(provided, cronSecret)) {
      return NextResponse.json({ error: "Unauthorized scheduler call." }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "CRON_SECRET must be set in production." },
      { status: 500 }
    );
  }

  const db = getAdminDb();
  const now = new Date();
  const nowMs = now.getTime();
  const couplesSnap = await db.collection("couples").get();

  const summary = {
    couplesScanned: couplesSnap.size,
    usersEvaluated: 0,
    engagementDelivered: 0,
    hourlyLoveDelivered: 0,
    skipped: 0,
  };

  for (const docSnap of couplesSnap.docs) {
    const coupleId = docSnap.id;
    const couple = docSnap.data() as { memberIds?: string[] };

    for (const uid of couple.memberIds || []) {
      summary.usersEvaluated++;

      // 1. Existing smart engagement evaluation
      const engRes = await evaluateAndDispatchEngagement(uid, coupleId).catch(
        () => ({ delivered: false })
      );
      if (engRes.delivered) {
        summary.engagementDelivered++;
      }

      // 2. Optional Hourly Love Reminder (strictly opt-in, idempotent per hour slot)
      const prefSnap = await db.collection("notification_preferences").doc(uid).get();
      const prefs = mergeWithDefaultPreferences(
        uid,
        coupleId,
        prefSnap.exists ? (prefSnap.data() as Partial<NotificationPreferences>) : null
      );

      const presenceSnap = await db.collection("chat_presence").doc(uid).get().catch(() => null);
      const seenTs = presenceSnap?.data()?.lastSeenAt as { toMillis?: () => number } | undefined;
      const lastActiveMs =
        seenTs && typeof seenTs.toMillis === "function" ? seenTs.toMillis() : null;

      const check = shouldSendHourlyLoveReminder({
        prefs,
        now,
        lastActiveMs,
      });

      if (!check.allowed) {
        summary.skipped++;
        continue;
      }

      // Idempotency lock prevents duplicate sends across overlapping cron instances
      const localDate = getLocalDateStringInTimezone(prefs.timezone, now);
      const hourSlot = new Intl.DateTimeFormat("en-GB", {
        timeZone: prefs.timezone || "UTC",
        hour: "2-digit",
        hour12: false,
      }).format(now);
      const idemId = `love_rem_${uid}_${localDate}_${hourSlot}`;
      const idemRef = db.collection("playzone_idempotency").doc(idemId);

      const claimed = await db
        .runTransaction(async (tx) => {
          const existing = await tx.get(idemRef);
          if (existing.exists) return false;
          tx.create(idemRef, {
            id: idemId,
            userId: uid,
            coupleId,
            kind: "hourly_love_reminder",
            createdAtMs: nowMs,
          });
          return true;
        })
        .catch(() => false);

      if (!claimed) {
        summary.skipped++;
        continue;
      }

      const sendRes = await dispatchServerNotification({
        coupleId,
        recipientId: uid,
        senderId: "system",
        triggerCondition: "hourly_love_reminder",
        category: "romantic",
        priority: "low",
        bypassCooldown: true,
      }).catch(() => ({ delivered: false }));

      if (sendRes.delivered) {
        summary.hourlyLoveDelivered++;
        const nextCount =
          prefs.dailyCountResetDate === localDate
            ? Number(prefs.dailyNotificationCount || 0) + 1
            : 1;
        await db.collection("notification_preferences").doc(uid).set(
          {
            lastDeliveredAt: nowMs,
            dailyNotificationCount: nextCount,
            dailyCountResetDate: localDate,
          },
          { merge: true }
        );
      } else {
        summary.skipped++;
      }
    }
  }

  return NextResponse.json({ ok: true, ...summary });
}

export async function POST(req: NextRequest) {
  return runScheduler(req);
}

export async function GET(req: NextRequest) {
  return runScheduler(req);
}
