export const CANONICAL_COUPLE_CODE_LENGTH = 8;
export const LEGACY_COUPLE_CODE_LENGTH = 6;
export const COUPLE_INVITATION_TYPE = "couple_connection";

export const COUPLE_CONNECT_ERRORS = {
  UNAUTHENTICATED: "Please sign in again to connect with your partner.",
  INCOMPLETE_CODE: "Your code is incomplete. Enter all 8 characters.",
  INVALID_CODE:
    "We couldn't find this invitation code. Check the code and try again.",
  INVITATION_NOT_FOUND:
    "We couldn't find this invitation code. Check the code and try again.",
  INVITATION_EXPIRED:
    "This invitation has expired. Ask your partner to generate a new code.",
  EXPIRED_CODE:
    "This invitation has expired. Ask your partner to generate a new code.",
  INVITATION_ALREADY_USED: "This invitation has already been used.",
  USED_CODE: "This invitation has already been used.",
  WRONG_INVITATION_TYPE:
    "This code is not a couple connection code. Ask your partner for their couple code.",
  OWNER_NOT_FOUND:
    "We couldn't verify your partner's account for this code.",
  USER_NOT_FOUND:
    "Your profile isn't ready yet. Please refresh and try again.",
  SELF_CONNECTION: "You cannot use your own invitation code.",
  CURRENT_USER_ALREADY_CONNECTED:
    "You are already connected to a partner.",
  ALREADY_CONNECTED: "One of these accounts is already connected to a partner.",
  PARTNER_ALREADY_CONNECTED:
    "This person is already connected to another account.",
  COUPLE_CREATION_FAILED:
    "We couldn't create the couple connection. Please try again.",
  PROFILE_UPDATE_FAILED:
    "We couldn't update your connection profiles. Please try again.",
  TRANSACTION_CONFLICT:
    "Another connection attempt is in progress. Please try again in a moment.",
  RATE_LIMITED:
    "Too many connection attempts. Please wait a few minutes and try again.",
  NETWORK_ERROR:
    "Connection failed. Check your internet connection and try again.",
  PERMISSION_ERROR: "We couldn't complete the connection. Please try again.",
  INTERNAL_SERVER_ERROR:
    "We couldn't complete the connection. Please try again.",
} as const;

export type CoupleConnectErrorCode = keyof typeof COUPLE_CONNECT_ERRORS;

export type CoupleCodeValidationResult =
  | { valid: true; code: string; isLegacy: boolean }
  | {
      valid: false;
      code: string;
      reason: "empty" | "incomplete" | "invalid_length" | "invalid_chars";
      message: string;
    };

/**
 * Single shared normalization function for all couple invitation codes.
 * Trims whitespace, uppercases, removes a leading "TF-" prefix, and strips
 * formatting hyphens/spaces without ever truncating valid characters.
 */
export function normalizeCoupleCode(raw: string): string {
  if (typeof raw !== "string") return "";
  let code = raw.trim().toUpperCase();
  if (code.startsWith("TF-")) {
    code = code.slice(3);
  } else if (code.startsWith("TF ")) {
    code = code.slice(3);
  }
  return code.replace(/[\s-]+/g, "");
}

/**
 * Formats an 8-character canonical code (e.g. "SDNFA8EI") as "TF-SDNF-A8EI".
 * Also handles legacy 6-character codes gracefully (e.g. "3MC98R" -> "TF-3MC-98R").
 */
export function formatCoupleCodeDisplay(raw: string): string {
  const clean = normalizeCoupleCode(raw);
  if (!clean) return "";
  const midpoint = Math.floor(clean.length / 2);
  return `TF-${clean.slice(0, midpoint)}-${clean.slice(midpoint)}`;
}

export function isValidCanonicalCoupleCode(normalizedCode: string): boolean {
  return /^[A-Z0-9]{8}$/.test(normalizedCode);
}

export function isValidLegacyCoupleCode(normalizedCode: string): boolean {
  return /^[A-Z0-9]{6}$/.test(normalizedCode);
}

/**
 * Validates user-supplied couple invitation code input using the shared normalization rule.
 * By default requires the canonical 8-character format and rejects incomplete 6/7-character inputs.
 * Set `{ allowLegacy: true }` only for the explicit legacy 6-character redemption path.
 */
export function validateCoupleCodeInput(
  raw: string,
  options?: { allowLegacy?: boolean }
): CoupleCodeValidationResult {
  const code = normalizeCoupleCode(raw);
  if (!code) {
    return {
      valid: false,
      code,
      reason: "empty",
      message: COUPLE_CONNECT_ERRORS.INCOMPLETE_CODE,
    };
  }
  if (!/^[A-Z0-9]+$/.test(code)) {
    return {
      valid: false,
      code,
      reason: "invalid_chars",
      message: COUPLE_CONNECT_ERRORS.INVALID_CODE,
    };
  }
  if (code.length === CANONICAL_COUPLE_CODE_LENGTH) {
    return { valid: true, code, isLegacy: false };
  }
  if (options?.allowLegacy && code.length === LEGACY_COUPLE_CODE_LENGTH) {
    return { valid: true, code, isLegacy: true };
  }
  if (code.length < CANONICAL_COUPLE_CODE_LENGTH) {
    return {
      valid: false,
      code,
      reason: "incomplete",
      message: COUPLE_CONNECT_ERRORS.INCOMPLETE_CODE,
    };
  }
  return {
    valid: false,
    code,
    reason: "invalid_length",
    message: COUPLE_CONNECT_ERRORS.INVALID_CODE,
  };
}

export function isValidCoupleCodeFormat(normalizedCode: string): boolean {
  return (
    isValidCanonicalCoupleCode(normalizedCode) ||
    isValidLegacyCoupleCode(normalizedCode)
  );
}

/**
 * Reads owner UID from supported invitation schema field names.
 */
export function getInvitationOwnerUid(data: {
  uid?: unknown;
  userId?: unknown;
  ownerId?: unknown;
}): string {
  for (const candidate of [data.uid, data.userId, data.ownerId]) {
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  return "";
}

/**
 * Ensures a Firestore invitation document belongs to couple connection (not room invites).
 * Legacy documents without `invitationType` or `type` remain compatible.
 */
export function isCoupleConnectionInvitationDoc(data: {
  invitationType?: unknown;
  type?: unknown;
}): boolean {
  const raw = data.invitationType ?? data.type;
  if (raw === undefined || raw === null || raw === "") {
    return true;
  }
  return raw === COUPLE_INVITATION_TYPE || raw === "couple";
}

export function isCodeUsed(data: {
  used?: unknown;
  isUsed?: unknown;
  status?: unknown;
}): boolean {
  return data.used === true || data.isUsed === true || data.status === "used";
}

export function isCodeInactiveOrUsed(data: {
  used?: unknown;
  isUsed?: unknown;
  status?: unknown;
  active?: unknown;
}): boolean {
  if (isCodeUsed(data)) return true;
  if (data.active === false) return true;
  if (
    typeof data.status === "string" &&
    (data.status === "revoked" || data.status === "inactive")
  ) {
    return true;
  }
  return false;
}

export function isCodeExpired(
  expiresAt: unknown,
  nowMs = Date.now()
): boolean {
  if (!expiresAt) return false;
  if (typeof expiresAt === "number") {
    return expiresAt <= nowMs;
  }
  if (expiresAt instanceof Date) {
    return expiresAt.getTime() <= nowMs;
  }
  if (typeof expiresAt === "object" && expiresAt !== null) {
    if (
      "toMillis" in expiresAt &&
      typeof (expiresAt as { toMillis: () => number }).toMillis === "function"
    ) {
      return (expiresAt as { toMillis: () => number }).toMillis() <= nowMs;
    }
    if (
      "seconds" in expiresAt &&
      typeof (expiresAt as { seconds: number }).seconds === "number"
    ) {
      return (expiresAt as { seconds: number }).seconds * 1000 <= nowMs;
    }
  }
  return false;
}

export function getFriendlyCoupleConnectError(error: unknown): string {
  const rawCode =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code || "")
      : "";
  const rawMsg =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";

  if (rawMsg in COUPLE_CONNECT_ERRORS) {
    return COUPLE_CONNECT_ERRORS[rawMsg as CoupleConnectErrorCode];
  }
  if (rawCode in COUPLE_CONNECT_ERRORS) {
    return COUPLE_CONNECT_ERRORS[rawCode as CoupleConnectErrorCode];
  }

  const lower = `${rawCode} ${rawMsg}`.toLowerCase();
  if (lower.includes("aborted") || lower.includes("transaction_conflict")) {
    return COUPLE_CONNECT_ERRORS.TRANSACTION_CONFLICT;
  }
  if (
    lower.includes("permission-denied") ||
    lower.includes("missing or insufficient permissions")
  ) {
    return COUPLE_CONNECT_ERRORS.PERMISSION_ERROR;
  }
  if (
    lower.includes("unavailable") ||
    lower.includes("network") ||
    lower.includes("failed to fetch")
  ) {
    return COUPLE_CONNECT_ERRORS.NETWORK_ERROR;
  }
  if (lower.includes("incomplete")) {
    return COUPLE_CONNECT_ERRORS.INCOMPLETE_CODE;
  }
  if (lower.includes("already been used") || lower.includes("used_code")) {
    return COUPLE_CONNECT_ERRORS.INVITATION_ALREADY_USED;
  }
  if (lower.includes("wrong_invitation_type") || lower.includes("not a couple connection")) {
    return COUPLE_CONNECT_ERRORS.WRONG_INVITATION_TYPE;
  }
  if (lower.includes("this person is already connected")) {
    return COUPLE_CONNECT_ERRORS.PARTNER_ALREADY_CONNECTED;
  }
  if (lower.includes("you are already connected")) {
    return COUPLE_CONNECT_ERRORS.CURRENT_USER_ALREADY_CONNECTED;
  }
  if (lower.includes("already connected")) {
    return COUPLE_CONNECT_ERRORS.ALREADY_CONNECTED;
  }
  if (lower.includes("own invitation") || lower.includes("own room")) {
    return COUPLE_CONNECT_ERRORS.SELF_CONNECTION;
  }
  if (lower.includes("expired")) {
    return COUPLE_CONNECT_ERRORS.INVITATION_EXPIRED;
  }
  if (
    lower.includes("invalid") ||
    lower.includes("not found") ||
    lower.includes("couldn't find")
  ) {
    return COUPLE_CONNECT_ERRORS.INVITATION_NOT_FOUND;
  }
  if (
    Object.values(COUPLE_CONNECT_ERRORS).includes(
      rawMsg as (typeof COUPLE_CONNECT_ERRORS)[CoupleConnectErrorCode]
    )
  ) {
    return rawMsg;
  }

  return COUPLE_CONNECT_ERRORS.INTERNAL_SERVER_ERROR;
}
