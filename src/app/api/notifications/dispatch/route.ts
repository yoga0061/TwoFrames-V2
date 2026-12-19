import { NextRequest, NextResponse } from "next/server";
import { getAdminAuth, getAdminDb, isFirebaseAdminConfigured } from "@/lib/server/firebaseAdmin";
import { dispatchServerNotification } from "@/lib/server/notificationDispatcher";
import {
  checkDistributedRateLimit,
  getClientIpKey,
  sanitizeInternalPath,
  sanitizeTextInput,
} from "@/lib/server/security";
import type { EngagementTrigger, PersonalizationContext } from "@/types/notifications";

const ALLOWED_TRIGGERS = new Set<EngagementTrigger>([
  "partner_memory_uploaded",
  "partner_mood_updated",
  "partner_future_message",
  "game_invite",
  "game_turn",
  "game_result",
  "mystery_drop_sent",
  "reward_redeemed",
  "level_up",
]);

const ALLOWED_TABS = new Set(["games", "drops", "rewards", "notifications"]);

interface DispatchBody {
  coupleId?: string;
  recipientId?: string;
  triggerCondition?: EngagementTrigger;
  deepLink?: string;
  linkTab?: "games" | "drops" | "rewards" | "notifications";
  gameType?: string | null;
  gameId?: string | null;
  customTitle?: string;
  customBody?: string;
  context?: PersonalizationContext;
}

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

  let body: DispatchBody;
  try {
    body = (await req.json()) as DispatchBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { coupleId, recipientId, triggerCondition } = body;
  if (
    typeof coupleId !== "string" ||
    !coupleId.trim() ||
    typeof recipientId !== "string" ||
    !recipientId.trim() ||
    !triggerCondition ||
    !ALLOWED_TRIGGERS.has(triggerCondition)
  ) {
    return NextResponse.json(
      { error: "Valid coupleId, recipientId, and triggerCondition are required." },
      { status: 400 }
    );
  }

  const ipKey = getClientIpKey(req.headers);
  const rl = await checkDistributedRateLimit({
    key: `dispatch:${uid}:${ipKey}`,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many notification requests. Please slow down." },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSec) },
      }
    );
  }

  // Prevent clients from awarding notifications to themselves
  if (recipientId === uid) {
    return NextResponse.json(
      { error: "Clients cannot dispatch notifications to themselves." },
      { status: 403 }
    );
  }

  const coupleSnap = await getAdminDb().collection("couples").doc(coupleId).get();
  if (!coupleSnap.exists) {
    return NextResponse.json({ error: "Couple not found." }, { status: 404 });
  }
  const memberIds = (coupleSnap.data() as { memberIds?: string[] })?.memberIds || [];
  if (!memberIds.includes(uid) || !memberIds.includes(recipientId)) {
    return NextResponse.json(
      { error: "Unauthorized couple target." },
      { status: 403 }
    );
  }

  const safeLinkTab =
    body.linkTab && ALLOWED_TABS.has(body.linkTab) ? body.linkTab : undefined;

  const result = await dispatchServerNotification({
    coupleId: coupleId.trim(),
    recipientId: recipientId.trim(),
    senderId: uid,
    triggerCondition,
    deepLink: body.deepLink
      ? sanitizeInternalPath(body.deepLink, "/playzone?tab=notifications")
      : undefined,
    linkTab: safeLinkTab,
    gameType: sanitizeTextInput(body.gameType, 48) ?? null,
    gameId: sanitizeTextInput(body.gameId, 128) ?? null,
    customTitle: sanitizeTextInput(body.customTitle, 120),
    customBody: sanitizeTextInput(body.customBody, 300),
    context: body.context,
  });

  return NextResponse.json(result);
}
