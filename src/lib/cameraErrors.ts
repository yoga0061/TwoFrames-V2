export interface FriendlyCameraError {
  code: string;
  message: string;
  hint?: string;
  canRetry: boolean;
}

export function getFriendlyCameraError(error: unknown): FriendlyCameraError {
  const name =
    typeof error === "object" && error !== null && "name" in error
      ? String((error as { name?: unknown }).name || "")
      : "";

  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return {
        code: "NotAllowedError",
        message:
          "Camera access is blocked. Please allow camera permission in your browser settings and try again.",
        hint: "In your browser address bar, click the site settings/lock icon, set Camera to Allow, then tap Try Again.",
        canRetry: true,
      };
    case "NotFoundError":
    case "DevicesNotFoundError":
      return {
        code: "NotFoundError",
        message:
          "No camera was detected on this device. You can upload a photo from your gallery instead.",
        canRetry: false,
      };
    case "NotReadableError":
    case "TrackStartError":
      return {
        code: "NotReadableError",
        message:
          "Your camera may already be in use by another application. Close other camera apps and try again.",
        canRetry: true,
      };
    case "OverconstrainedError":
    case "ConstraintNotSatisfiedError":
      return {
        code: "OverconstrainedError",
        message:
          "The requested camera settings are not supported on this device. Please try again or upload a photo.",
        canRetry: true,
      };
    case "SecurityError":
      return {
        code: "SecurityError",
        message:
          "Camera access requires a secure connection (HTTPS or localhost). You can upload a photo from your gallery instead.",
        canRetry: false,
      };
    case "AbortError":
      return {
        code: "AbortError",
        message: "The camera request was interrupted. Please try again.",
        canRetry: true,
      };
    default:
      return {
        code: name || "UnknownCameraError",
        message:
          "Camera access is unavailable right now. Please try again or upload a photo.",
        canRetry: true,
      };
  }
}

export function isCameraEnvironmentSupported(): {
  supported: boolean;
  reason?: FriendlyCameraError;
} {
  if (typeof window === "undefined") {
    return { supported: false };
  }
  if (!window.isSecureContext) {
    return {
      supported: false,
      reason: {
        code: "SecurityError",
        message:
          "Camera access requires a secure connection (HTTPS or localhost). You can upload a photo from your gallery instead.",
        canRetry: false,
      },
    };
  }
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    return {
      supported: false,
      reason: {
        code: "NotFoundError",
        message:
          "Your browser does not support live camera access. You can upload a photo from your gallery instead.",
        canRetry: false,
      },
    };
  }
  return { supported: true };
}

export function shouldRetryWithBasicConstraints(error: unknown): boolean {
  const name =
    typeof error === "object" && error !== null && "name" in error
      ? String((error as { name?: unknown }).name || "")
      : "";
  return name === "OverconstrainedError" || name === "ConstraintNotSatisfiedError";
}

export function validateGalleryImageSelection(
  file: File,
  maxBytes = 10 * 1024 * 1024
): { valid: true } | { valid: false; message: string } {
  if (!file.type || !file.type.startsWith("image/")) {
    return {
      valid: false,
      message: "Please select a valid image file (JPEG, PNG, or WebP).",
    };
  }
  if (file.size > maxBytes) {
    return {
      valid: false,
      message: "Image is too large. Please choose a photo under 10 MB.",
    };
  }
  return { valid: true };
}
