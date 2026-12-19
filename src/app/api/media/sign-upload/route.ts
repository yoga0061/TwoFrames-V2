import { NextRequest, NextResponse } from "next/server";
import {
  getAdminAuth,
  getAdminDb,
  isFirebaseAdminConfigured,
} from "@/lib/server/firebaseAdmin";
import {
  createSignedAuthenticatedUploadParams,
  getCloudinarySigningConfig,
} from "@/lib/server/cloudinaryAdmin";
import {
  checkDistributedRateLimit,
  getClientIpKey,
} from "@/lib/server/security";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VOICE_BYTES = 8 * 1024 * 1024;
const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

interface SignUploadBody {
  scopeType?: "couple" | "room";
  scopeId?: string;
  kind?: "image" | "voice";
  mimeType?: string;
  sizeBytes?: number;
}

export async function POST(req: NextRequest) {
  const signingConfig = getCloudinarySigningConfig();
  if (!signingConfig) {
    return NextResponse.json(
      { error: "Cloudinary signed uploads are not configured on the server." },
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

  const ipKey = getClientIpKey(req.headers);
  const rl = await checkDistributedRateLimit({
    key: `media-upload:${uid}:${ipKey}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Upload rate limit exceeded. Please wait before uploading again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  let body: SignUploadBody;
  try {
    body = (await req.json()) as SignUploadBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { scopeType, scopeId, kind, mimeType, sizeBytes } = body;
  if (
    (scopeType !== "couple" && scopeType !== "room") ||
    typeof scopeId !== "string" ||
    !/^[a-zA-Z0-9_-]{3,128}$/.test(scopeId) ||
    (kind !== "image" && kind !== "voice") ||
    typeof mimeType !== "string" ||
    typeof sizeBytes !== "number"
  ) {
    return NextResponse.json({ error: "Invalid upload request parameters." }, { status: 400 });
  }

  const baseMime = mimeType.split(";")[0].trim().toLowerCase();
  if (kind === "image") {
    if (!ALLOWED_IMAGE_MIMES.has(baseMime) || sizeBytes <= 0 || sizeBytes > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: "Invalid image type or size (max 10 MB)." }, { status: 400 });
    }
  } else {
    if (!baseMime.startsWith("audio/") || sizeBytes <= 0 || sizeBytes > MAX_VOICE_BYTES) {
      return NextResponse.json({ error: "Invalid audio type or size (max 8 MB)." }, { status: 400 });
    }
  }

  // Verify couple or room membership server-side
  const db = getAdminDb();
  const collectionName = scopeType === "couple" ? "couples" : "chat_rooms";
  const scopeSnap = await db.collection(collectionName).doc(scopeId).get();
  if (!scopeSnap.exists) {
    return NextResponse.json({ error: "Target space not found." }, { status: 404 });
  }
  const memberIds = (scopeSnap.data() as { memberIds?: string[] })?.memberIds || [];
  if (!memberIds.includes(uid)) {
    return NextResponse.json({ error: "Unauthorized upload target." }, { status: 403 });
  }

  const signed = createSignedAuthenticatedUploadParams({
    config: signingConfig,
    scopeType,
    scopeId,
    kind,
  });

  return NextResponse.json(signed);
}
