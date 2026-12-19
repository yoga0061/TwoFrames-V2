import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import {
  getAdminAuth,
  getAdminDb,
  isFirebaseAdminConfigured,
} from "@/lib/server/firebaseAdmin";
import {
  checkDistributedRateLimit,
  getClientIpKey,
} from "@/lib/server/security";
import {
  COUPLE_CONNECT_ERRORS,
  COUPLE_INVITATION_TYPE,
  getInvitationOwnerUid,
  isCodeExpired,
  isCodeInactiveOrUsed,
  isCodeUsed,
  isCoupleConnectionInvitationDoc,
  isValidCoupleCodeFormat,
  normalizeCoupleCode,
  type CoupleConnectErrorCode,
} from "@/lib/coupleCode";

interface ConnectBody {
  code?: unknown;
}

interface DiagnosticContext {
  requestId: string;
  step: string;
  httpStatus: number;
  codeLength?: number;
  invitationFound?: boolean;
  currentUserFound?: boolean;
  partnerFound?: boolean;
  errorCode: string;
  firebaseErrorCode?: string;
}

function logDiagnostic(ctx: DiagnosticContext) {
  if (process.env.NODE_ENV === "test") return;
  console.info("[api/couples/connect]", {
    requestId: ctx.requestId,
    invitationType: COUPLE_INVITATION_TYPE,
    step: ctx.step,
    httpStatus: ctx.httpStatus,
    errorCode: ctx.errorCode,
    ...(ctx.codeLength !== undefined ? { codeLength: ctx.codeLength } : {}),
    ...(ctx.invitationFound !== undefined
      ? { invitationFound: ctx.invitationFound }
      : {}),
    ...(ctx.currentUserFound !== undefined
      ? { currentUserFound: ctx.currentUserFound }
      : {}),
    ...(ctx.partnerFound !== undefined ? { partnerFound: ctx.partnerFound } : {}),
    ...(ctx.firebaseErrorCode ? { firebaseErrorCode: ctx.firebaseErrorCode } : {}),
  });
}

function errorResponse(params: {
  requestId: string;
  code: CoupleConnectErrorCode | "ADMIN_NOT_CONFIGURED";
  message: string;
  status: number;
  step: string;
  codeLength?: number;
  invitationFound?: boolean;
  currentUserFound?: boolean;
  partnerFound?: boolean;
  firebaseErrorCode?: string;
  extraHeaders?: Record<string, string>;
}) {
  logDiagnostic({
    requestId: params.requestId,
    step: params.step,
    httpStatus: params.status,
    codeLength: params.codeLength,
    invitationFound: params.invitationFound,
    currentUserFound: params.currentUserFound,
    partnerFound: params.partnerFound,
    errorCode: params.code,
    firebaseErrorCode: params.firebaseErrorCode,
  });

  return NextResponse.json(
    {
      success: false,
      code: params.code,
      message: params.message,
      requestId: params.requestId,
      ...(process.env.NODE_ENV !== "production" && params.firebaseErrorCode
        ? { diagnostic: { step: params.step, firebaseCode: params.firebaseErrorCode } }
        : {}),
    },
    {
      status: params.status,
      headers: params.extraHeaders,
    }
  );
}

function getSafeMillis(value: unknown): number {
  if (!value) return Number.MAX_SAFE_INTEGER;
  if (typeof value === "object" && value !== null) {
    if (
      "toMillis" in value &&
      typeof (value as { toMillis: () => number }).toMillis === "function"
    ) {
      return (value as { toMillis: () => number }).toMillis();
    }
    if (
      "seconds" in value &&
      typeof (value as { seconds: number }).seconds === "number"
    ) {
      return (value as { seconds: number }).seconds * 1000;
    }
  }
  if (value instanceof Date) return value.getTime();
  return Number.MAX_SAFE_INTEGER;
}

function extractFirebaseCode(err: unknown): string | undefined {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === "string" || typeof code === "number") {
      return String(code);
    }
  }
  return undefined;
}

export async function POST(req: NextRequest) {
  const requestId = randomUUID();

  if (!isFirebaseAdminConfigured()) {
    return errorResponse({
      requestId,
      code: "ADMIN_NOT_CONFIGURED",
      message: "Server-side couple connection is not configured yet.",
      status: 503,
      step: "admin_config_check",
    });
  }

  const authHeader = req.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : null;
  if (!token) {
    return errorResponse({
      requestId,
      code: "UNAUTHENTICATED",
      message: COUPLE_CONNECT_ERRORS.UNAUTHENTICATED,
      status: 401,
      step: "auth_header_check",
    });
  }

  let uid: string;
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    uid = decoded.uid;
  } catch (err) {
    return errorResponse({
      requestId,
      code: "UNAUTHENTICATED",
      message: COUPLE_CONNECT_ERRORS.UNAUTHENTICATED,
      status: 401,
      step: "verify_id_token",
      firebaseErrorCode: extractFirebaseCode(err),
    });
  }

  const ipKey = getClientIpKey(req.headers);
  const rl = await checkDistributedRateLimit({
    key: `couple-connect:${uid}:${ipKey}`,
    limit: 10,
    windowMs: 5 * 60_000,
  });
  if (!rl.allowed) {
    return errorResponse({
      requestId,
      code: "RATE_LIMITED",
      message: COUPLE_CONNECT_ERRORS.RATE_LIMITED,
      status: 429,
      step: "rate_limit",
      extraHeaders: { "Retry-After": String(rl.retryAfterSec) },
    });
  }

  let body: ConnectBody;
  try {
    body = (await req.json()) as ConnectBody;
  } catch {
    return errorResponse({
      requestId,
      code: "INVALID_CODE",
      message: COUPLE_CONNECT_ERRORS.INVALID_CODE,
      status: 400,
      step: "parse_body",
    });
  }

  const normalizedCode = normalizeCoupleCode(
    typeof body.code === "string" ? body.code : ""
  );
  if (!isValidCoupleCodeFormat(normalizedCode)) {
    const isIncomplete = normalizedCode.length > 0 && normalizedCode.length < 8;
    return errorResponse({
      requestId,
      code: isIncomplete ? "INCOMPLETE_CODE" : "INVALID_CODE",
      message: isIncomplete
        ? COUPLE_CONNECT_ERRORS.INCOMPLETE_CODE
        : COUPLE_CONNECT_ERRORS.INVALID_CODE,
      status: 400,
      step: "validate_code_format",
      codeLength: normalizedCode.length,
    });
  }

  const db = getAdminDb();
  const codeRef = db.collection("coupleCodes").doc(normalizedCode);
  const userRef = db.collection("users").doc(uid);

  let step = "tx_begin";
  let invitationFound = false;
  let currentUserFound = false;
  let partnerFound = false;

  try {
    const result = await db.runTransaction(async (tx) => {
      // ALL READS FIRST (Firestore transaction requirement)
      step = "tx_read_invitation_and_user";
      const [codeSnap, userSnap] = await Promise.all([
        tx.get(codeRef),
        tx.get(userRef),
      ]);

      currentUserFound = userSnap.exists;
      invitationFound = codeSnap.exists;

      if (!userSnap.exists) {
        throw new Error("USER_NOT_FOUND");
      }
      const userData = userSnap.data() as Record<string, unknown>;
      if (typeof userData.coupleId === "string" && userData.coupleId.length > 0) {
        throw new Error("CURRENT_USER_ALREADY_CONNECTED");
      }

      if (!codeSnap.exists) {
        throw new Error("INVITATION_NOT_FOUND");
      }
      const codeData = codeSnap.data() as Record<string, unknown>;
      if (!isCoupleConnectionInvitationDoc(codeData)) {
        throw new Error("WRONG_INVITATION_TYPE");
      }
      if (isCodeUsed(codeData)) {
        throw new Error("INVITATION_ALREADY_USED");
      }
      if (isCodeInactiveOrUsed(codeData)) {
        throw new Error("INVALID_CODE");
      }
      if (isCodeExpired(codeData.expiresAt)) {
        throw new Error("INVITATION_EXPIRED");
      }

      const partnerUid = getInvitationOwnerUid(codeData);
      if (!partnerUid) {
        throw new Error("OWNER_NOT_FOUND");
      }
      if (partnerUid === uid) {
        throw new Error("SELF_CONNECTION");
      }

      step = "tx_read_partner";
      const partnerRef = db.collection("users").doc(partnerUid);
      const partnerSnap = await tx.get(partnerRef);
      partnerFound = partnerSnap.exists;
      if (!partnerSnap.exists) {
        throw new Error("OWNER_NOT_FOUND");
      }
      const partnerData = partnerSnap.data() as Record<string, unknown>;
      if (
        typeof partnerData.coupleId === "string" &&
        partnerData.coupleId.length > 0
      ) {
        throw new Error("PARTNER_ALREADY_CONNECTED");
      }

      const userStart = userData.relationshipStartDate;
      const partnerStart = partnerData.relationshipStartDate;
      const relationshipStartDate =
        getSafeMillis(userStart) <= getSafeMillis(partnerStart)
          ? userStart || Timestamp.now()
          : partnerStart || Timestamp.now();

      // ALL WRITES AFTER ALL READS
      step = "tx_write_couple_and_profiles";
      const coupleRef = db.collection("couples").doc();
      const coupleId = coupleRef.id;

      tx.create(coupleRef, {
        id: coupleId,
        memberIds: [uid, partnerUid],
        createdBy: uid,
        status: "active",
        relationshipStartDate,
        createdAt: FieldValue.serverTimestamp(),
      });

      tx.update(userRef, { coupleId });
      tx.update(partnerRef, { coupleId });
      tx.update(codeRef, {
        invitationType: COUPLE_INVITATION_TYPE,
        used: true,
        active: false,
        status: "used",
        usedBy: uid,
        usedAt: FieldValue.serverTimestamp(),
        coupleId,
      });

      return { coupleId };
    });

    logDiagnostic({
      requestId,
      step: "tx_committed",
      httpStatus: 200,
      codeLength: normalizedCode.length,
      invitationFound: true,
      currentUserFound: true,
      partnerFound: true,
      errorCode: "OK",
    });

    return NextResponse.json({
      success: true,
      ok: true,
      coupleId: result.coupleId,
      requestId,
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : "";
    const firebaseCode = extractFirebaseCode(err);

    const statusByCode: Partial<Record<CoupleConnectErrorCode, number>> = {
      INVITATION_NOT_FOUND: 404,
      INVALID_CODE: 400,
      WRONG_INVITATION_TYPE: 400,
      INVITATION_ALREADY_USED: 409,
      INVITATION_EXPIRED: 410,
      OWNER_NOT_FOUND: 404,
      USER_NOT_FOUND: 400,
      SELF_CONNECTION: 400,
      CURRENT_USER_ALREADY_CONNECTED: 409,
      PARTNER_ALREADY_CONNECTED: 409,
    };

    if (rawMsg in statusByCode) {
      const code = rawMsg as CoupleConnectErrorCode;
      return errorResponse({
        requestId,
        code,
        message: COUPLE_CONNECT_ERRORS[code],
        status: statusByCode[code] ?? 400,
        step,
        codeLength: normalizedCode.length,
        invitationFound,
        currentUserFound,
        partnerFound,
      });
    }

    if (firebaseCode === "10" || firebaseCode?.toUpperCase() === "ABORTED") {
      return errorResponse({
        requestId,
        code: "TRANSACTION_CONFLICT",
        message: COUPLE_CONNECT_ERRORS.TRANSACTION_CONFLICT,
        status: 409,
        step,
        codeLength: normalizedCode.length,
        invitationFound,
        currentUserFound,
        partnerFound,
        firebaseErrorCode: firebaseCode,
      });
    }

    return errorResponse({
      requestId,
      code: "INTERNAL_SERVER_ERROR",
      message: COUPLE_CONNECT_ERRORS.INTERNAL_SERVER_ERROR,
      status: 500,
      step,
      codeLength: normalizedCode.length,
      invitationFound,
      currentUserFound,
      partnerFound,
      firebaseErrorCode: firebaseCode,
    });
  }
}
