import { NextRequest, NextResponse } from "next/server";
import { getAdminAuth, getAdminDb, isFirebaseAdminConfigured } from "@/lib/server/firebaseAdmin";
import { dispatchServerNotification } from "@/lib/server/notificationDispatcher";
import {
  checkDistributedRateLimit,
  getClientIpKey,
} from "@/lib/server/security";

export async function POST(req: NextRequest) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Firebase Admin SDK is not configured. Add FIREBASE_SERVICE_ACCOUNT_KEY to .env.local to send server FCM pushes.",
      },
      { status: 503 }
    );
  }

  const authHeader = req.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token) {
    return NextResponse.json({ ok: false, error: "Missing Authorization token." }, { status: 401 });
  }

  let uid: string;
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid Firebase ID token." }, { status: 401 });
  }

  const ipKey = getClientIpKey(req.headers);
  const rl = await checkDistributedRateLimit({
    key: `test-push:${uid}:${ipKey}`,
    limit: 5,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many test notifications. Wait a minute." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const userSnap = await getAdminDb().collection("users").doc(uid).get();
  const coupleId = (userSnap.data() as { coupleId?: string | null })?.coupleId;
  if (!coupleId) {
    return NextResponse.json(
      { ok: false, error: "Connect with your partner first to test notifications." },
      { status: 400 }
    );
  }

  const result = await dispatchServerNotification({
    coupleId,
    recipientId: uid,
    senderId: "system",
    triggerCondition: "daily_game_available",
    customTitle: "TwoFrames Push Test ✨",
    customBody: "Smart Engagement & FCM Push notifications are active and connected!",
    deepLink: "/playzone?tab=notifications",
    linkTab: "notifications",
    bypassCooldown: true,
  });

  return NextResponse.json({
    ok: result.delivered,
    ...result,
  });
}
