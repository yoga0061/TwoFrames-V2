import { NextRequest, NextResponse } from "next/server";
import {
  getAdminAuth,
  getAdminDb,
  isFirebaseAdminConfigured,
} from "@/lib/server/firebaseAdmin";
import {
  createExpiringSignedDeliveryUrl,
  getCloudinarySigningConfig,
} from "@/lib/server/cloudinaryAdmin";
import { checkDistributedRateLimit } from "@/lib/server/security";

interface SignUrlBody {
  publicId?: string;
  resourceType?: "image" | "video";
  format?: string;
  expiresInSec?: number;
}

export async function POST(req: NextRequest) {
  const signingConfig = getCloudinarySigningConfig();
  if (!signingConfig) {
    return NextResponse.json(
      { error: "Cloudinary signing is not configured on the server." },
      { status: 503 }
    );
  }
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

  const rl = await checkDistributedRateLimit({
    key: `media-url:${uid}`,
    limit: 60,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many media URL requests." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  let body: SignUrlBody;
  try {
    body = (await req.json()) as SignUrlBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const publicId = body.publicId?.trim();
  const resourceType = body.resourceType === "video" ? "video" : "image";
  if (!publicId || publicId.includes("..")) {
    return NextResponse.json({ error: "Valid publicId is required." }, { status: 400 });
  }

  // Enforce strict namespace ownership: twoframes/couples/<id>/... or twoframes/rooms/<id>/...
  const match = publicId.match(/^twoframes\/(couples|rooms)\/([a-zA-Z0-9_-]+)\//);
  if (!match) {
    return NextResponse.json({ error: "Unauthorized media namespace." }, { status: 403 });
  }

  const [, namespace, scopeId] = match;
  const db = getAdminDb();
  const docSnap = await db.collection(namespace === "couples" ? "couples" : "chat_rooms").doc(scopeId).get();
  if (!docSnap.exists) {
    return NextResponse.json({ error: "Media space not found." }, { status: 404 });
  }
  const memberIds = (docSnap.data() as { memberIds?: string[] })?.memberIds || [];
  if (!memberIds.includes(uid)) {
    return NextResponse.json({ error: "Access denied to private media." }, { status: 403 });
  }

  const signed = createExpiringSignedDeliveryUrl({
    config: signingConfig,
    publicId,
    resourceType,
    format: body.format,
    expiresInSec: body.expiresInSec,
  });

  return NextResponse.json(signed);
}
