export type AuthLifecycleStatus =
  | "INITIALIZING"
  | "SIGNED_OUT"
  | "AUTHENTICATING"
  | "AUTHENTICATED"
  | "LOADING_PROFILE"
  | "PROFILE_READY"
  | "PROFILE_ERROR";

export type AuthGuardKind =
  | "protected"
  | "guest"
  | "connect"
  | "complete_profile";

export type GuardDecision =
  | { action: "wait" }
  | { action: "allow" }
  | { action: "redirect"; target: string }
  | { action: "error" };

export function isAuthPending(status: AuthLifecycleStatus): boolean {
  return (
    status === "INITIALIZING" ||
    status === "AUTHENTICATING" ||
    status === "AUTHENTICATED" ||
    status === "LOADING_PROFILE"
  );
}

export function getAuthLoadingMessage(status: AuthLifecycleStatus): string {
  switch (status) {
    case "AUTHENTICATING":
      return "Signing you in...";
    case "AUTHENTICATED":
    case "LOADING_PROFILE":
      return "Loading your profile...";
    case "INITIALIZING":
    default:
      return "Checking session...";
  }
}

/**
 * Prevents concurrent getRedirectResult resolution from regressing an already
 * running LOADING_PROFILE state back to AUTHENTICATED for the same UID.
 */
export function getStatusAfterRedirectUser(params: {
  currentStatus: AuthLifecycleStatus;
  inFlightProfileUid: string | null;
  redirectUid: string;
}): AuthLifecycleStatus {
  if (
    params.currentStatus === "LOADING_PROFILE" &&
    params.inFlightProfileUid === params.redirectUid
  ) {
    return "LOADING_PROFILE";
  }
  return "AUTHENTICATED";
}

/**
 * Pure, deterministic guard decision engine implementing the exact navigation rules:
 * - Unresolved/pending auth states -> "wait" (or "error" if initialization timed out
 *   while still INITIALIZING/AUTHENTICATING — never treated as SIGNED_OUT)
 * - PROFILE_ERROR -> ALWAYS "error" (never redirect an authenticated user to /login or /complete-profile)
 * - SIGNED_OUT -> protected/connect/complete_profile redirect to /login; guest allows
 * - PROFILE_READY:
 *     !hasProfile -> /complete-profile
 *     hasProfile && !hasCoupleId -> /connect
 *     hasProfile && hasCoupleId -> /dashboard (or allowed protected route)
 */
export function resolveGuardAction(params: {
  guard: AuthGuardKind;
  status: AuthLifecycleStatus;
  hasProfile: boolean;
  hasCoupleId: boolean;
  initTimedOut?: boolean;
}): GuardDecision {
  const { guard, status, hasProfile, hasCoupleId, initTimedOut = false } = params;

  if (isAuthPending(status)) {
    if (
      initTimedOut &&
      (status === "INITIALIZING" || status === "AUTHENTICATING")
    ) {
      return { action: "error" };
    }
    return { action: "wait" };
  }

  if (status === "PROFILE_ERROR") {
    return { action: "error" };
  }

  if (status === "SIGNED_OUT") {
    return guard === "guest"
      ? { action: "allow" }
      : { action: "redirect", target: "/login" };
  }

  // status === "PROFILE_READY"
  const canonicalTarget = !hasProfile
    ? "/complete-profile"
    : !hasCoupleId
      ? "/connect"
      : "/dashboard";

  switch (guard) {
    case "guest":
      return { action: "redirect", target: canonicalTarget };
    case "complete_profile":
      return !hasProfile
        ? { action: "allow" }
        : { action: "redirect", target: canonicalTarget };
    case "connect":
      return hasProfile && !hasCoupleId
        ? { action: "allow" }
        : { action: "redirect", target: canonicalTarget };
    case "protected":
      return hasProfile && hasCoupleId
        ? { action: "allow" }
        : { action: "redirect", target: canonicalTarget };
  }
}

/**
 * Helper verifying whether a sequence-guarded async profile response is still current.
 */
export function isProfileResponseCurrent(params: {
  activeUid: string | null;
  responseUid: string;
  currentSeq: number;
  responseSeq: number;
}): boolean {
  return (
    params.activeUid !== null &&
    params.activeUid === params.responseUid &&
    params.currentSeq === params.responseSeq
  );
}
