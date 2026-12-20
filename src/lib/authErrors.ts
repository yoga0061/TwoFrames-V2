export const AUTH_REDIRECT_PATH_KEY = "twoframes_auth_redirect_path";
export const AUTH_REDIRECT_PENDING_KEY = "twoframes_auth_redirect_pending";

const FRIENDLY_AUTH_MESSAGES: Record<string, string> = {
  "auth/popup-blocked":
    "Your browser blocked the sign-in window. Redirecting you to secure sign-in...",
  "auth/popup-closed-by-user": "Sign-in was cancelled. You can try again.",
  "auth/cancelled-popup-request":
    "Another sign-in window was opened. Please try again.",
  "auth/unauthorized-domain":
    "This website domain is not authorized for Firebase sign-in. Please check the authentication configuration.",
  "auth/operation-not-allowed":
    "This sign-in method is not enabled yet. Please contact support or enable it in Firebase Console.",
  "auth/account-exists-with-different-credential":
    "An account already exists with this email using a different sign-in method.",
  "auth/network-request-failed":
    "Connection problem. Please check your internet and try again.",
  "auth/invalid-credential":
    "Invalid email or password. Please check your details and try again.",
  "auth/wrong-password":
    "Invalid email or password. Please check your details and try again.",
  "auth/user-not-found":
    "Invalid email or password. Please check your details and try again.",
  "auth/too-many-requests":
    "Too many attempts. Please wait a moment and try again.",
};

export function getFirebaseAuthErrorCode(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

export function getFriendlyAuthErrorMessage(
  error: unknown,
  fallback = "Unable to sign in right now. Please try again."
): string {
  const code = getFirebaseAuthErrorCode(error);
  if (code && code in FRIENDLY_AUTH_MESSAGES) {
    return FRIENDLY_AUTH_MESSAGES[code];
  }
  return fallback;
}

export function shouldFallbackToRedirect(error: unknown): boolean {
  return getFirebaseAuthErrorCode(error) === "auth/popup-blocked";
}

export function isLikelyMobileBrowser(
  userAgent?: string,
  options?: { platform?: string; maxTouchPoints?: number }
): boolean {
  const ua =
    userAgent ?? (typeof navigator !== "undefined" ? navigator.userAgent : "");
  const platform =
    options?.platform ??
    (typeof navigator !== "undefined" ? navigator.platform : "");
  const maxTouchPoints =
    options?.maxTouchPoints ??
    (typeof navigator !== "undefined" ? navigator.maxTouchPoints : 0);

  if (platform === "MacIntel" && maxTouchPoints > 1) {
    // iPadOS 13+ reports a desktop Macintosh userAgent string.
    return true;
  }
  if (!ua) return false;
  return /Android|iPhone|iPad|iPod|IEMobile|Opera Mini|Tablet|Silk|PlayBook|Kindle/i.test(
    ua
  );
}

export function sanitizePostLoginPath(rawPath: string | null | undefined): string {
  if (!rawPath || typeof rawPath !== "string") return "/dashboard";
  if (!rawPath.startsWith("/") || rawPath.startsWith("//")) return "/dashboard";
  if (rawPath === "/login" || rawPath === "/signup") return "/dashboard";
  return rawPath;
}

/**
 * Determines the safe destination after authentication completes:
 * - New user (no Firestore profile yet) -> /complete-profile (onboarding)
 * - Existing user without coupleId -> /connect
 * - Existing connected user -> sanitized intended path (or /dashboard)
 */
export function resolvePostAuthDestination(params: {
  hasProfile: boolean;
  hasCoupleId: boolean;
  storedPath?: string | null;
}): string {
  if (!params.hasProfile) return "/complete-profile";
  if (!params.hasCoupleId) return "/connect";
  return sanitizePostLoginPath(params.storedPath);
}
