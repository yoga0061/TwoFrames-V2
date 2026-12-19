import { NextRequest, NextResponse } from "next/server";
import { getAdminAuth, getAdminDb, isFirebaseAdminConfigured } from "@/lib/server/firebaseAdmin";
import { evaluateAndDispatchEngagement } from "@/lib/server/notificationDispatcher";
import {
  checkDistributedRateLimit,
  getClientIpKey,
} from "@/lib/server/security";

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
    key: `evaluate:${uid}:${ipKey}`,
    limit: 10,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many evaluation requests. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const userSnap = await getAdminDb().collection("users").doc(uid).get();
  if (!userSnap.exists) {
    return NextResponse.json({ error: "User profile not found." }, { status: 404 });
  }

  const coupleId = (userSnap.data() as { coupleId?: string | null })?.coupleId;
  if (!coupleId) {
    return NextResponse.json({ delivered: false, reason: "no_couple" });
  }

  const result = await evaluateAndDispatchEngagement(uid, coupleId);
  return NextResponse.json(result);
}
