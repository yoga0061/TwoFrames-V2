import { NextRequest, NextResponse } from "next/server";
import {
  getAdminAuth,
  getAdminDb,
  isFirebaseAdminConfigured,
} from "@/lib/server/firebaseAdmin";
import { dispatchServerNotification } from "@/lib/server/notificationDispatcher";
import {
  checkDistributedRateLimit,
  getClientIpKey,
} from "@/lib/server/security";

type LoveAction = "miss_you" | "virtual_hug" | "little_love";

const ACTION_TO_TRIGGER = {
  miss_you: "partner_miss_you",
  virtual_hug: "partner_virtual_hug",
  little_love: "partner_little_love",
} as const;

export async function POST(req: NextRequest) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Firebase Admin SDK is not configured on the server." },
      { status: 503 }
    );
  }

  const authHeader = req.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token) {
    return NextResponse.json({ error: "Missing Authorization token." }, { status: 401 });
  }

  let uid: string;
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ error: "Invalid Firebase ID token." }, { status: 401 });
  }

  const ipKey = getClientIpKey(req.headers);
  const rl = await checkDistributedRateLimit({
    key: `send-love:${uid}:${ipKey}`,
    limit: 6,
    windowMs: 10 * 60 * 1000, // max 6 explicit love nudges per 10 min
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "You just sent love recently — wait a little before sending again!" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  let body: { action?: LoveAction };
  try {
    body = (await req.json()) as { action?: LoveAction };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const action = body.action;
  if (!action || !(action in ACTION_TO_TRIGGER)) {
    return NextResponse.json(
      { error: "action must be 'miss_you', 'virtual_hug', or 'little_love'." },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  const userSnap = await db.collection("users").doc(uid).get();
  if (!userSnap.exists) {
    return NextResponse.json({ error: "User profile not found." }, { status: 404 });
  }
  const userData = userSnap.data() as { name?: string; coupleId?: string | null };
  const coupleId = userData.coupleId;
  if (!coupleId) {
    return NextResponse.json(
      { error: "Connect with your partner first to send love notifications." },
      { status: 400 }
    );
  }

  const coupleSnap = await db.collection("couples").doc(coupleId).get();
  if (!coupleSnap.exists) {
    return NextResponse.json({ error: "Couple not found." }, { status: 404 });
  }
  const memberIds = (coupleSnap.data() as { memberIds?: string[] })?.memberIds || [];
  const recipientId = memberIds.find((id) => id !== uid);
  if (!recipientId) {
    return NextResponse.json({ error: "Partner not connected yet." }, { status: 400 });
  }

  // Per-couple per-action cooldown (5 min) to prevent spamming partner
  const actionRl = await checkDistributedRateLimit({
    key: `love-action:${coupleId}:${uid}:${action}`,
    limit: 1,
    windowMs: 5 * 60 * 1000,
  });
  if (!actionRl.allowed) {
    return NextResponse.json(
      { error: "Already sent this love note moments ago! Try again soon." },
      { status: 429, headers: { "Retry-After": String(actionRl.retryAfterSec) } }
    );
  }

  const result = await dispatchServerNotification({
    coupleId,
    recipientId,
    senderId: uid,
    triggerCondition: ACTION_TO_TRIGGER[action],
    category: "partner_activity",
    priority: "high",
    deepLink: "/rooms",
    context: {
      partnerName: userData.name || "Your partner",
    },
    bypassCooldown: true,
  });

  return NextResponse.json({ ok: result.delivered, ...result });
}
