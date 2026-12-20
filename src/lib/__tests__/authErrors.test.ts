import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  getFirebaseAuthErrorCode,
  getFriendlyAuthErrorMessage,
  isLikelyMobileBrowser,
  resolvePostAuthDestination,
  sanitizePostLoginPath,
  shouldFallbackToRedirect,
} from "../authErrors.ts";

describe("authErrors helper", () => {
  it("extracts Firebase error codes safely", () => {
    assert.equal(getFirebaseAuthErrorCode({ code: "auth/popup-blocked" }), "auth/popup-blocked");
    assert.equal(getFirebaseAuthErrorCode(new Error("raw error")), undefined);
    assert.equal(getFirebaseAuthErrorCode(null), undefined);
  });

  it("maps required Firebase Auth error codes to friendly messages", () => {
    const cases: Array<[string, RegExp]> = [
      ["auth/popup-blocked", /blocked.*redirecting/i],
      ["auth/popup-closed-by-user", /cancelled/i],
      ["auth/cancelled-popup-request", /another sign-in window/i],
      ["auth/unauthorized-domain", /not authorized/i],
      ["auth/operation-not-allowed", /not enabled/i],
      ["auth/account-exists-with-different-credential", /different sign-in method/i],
      ["auth/network-request-failed", /connection problem/i],
      ["auth/invalid-credential", /invalid email or password/i],
      ["auth/too-many-requests", /too many attempts/i],
    ];

    for (const [code, pattern] of cases) {
      const msg = getFriendlyAuthErrorMessage({ code });
      assert.match(msg, pattern, `Expected friendly message for ${code}`);
      assert.doesNotMatch(msg, /Firebase:|auth\//i, `Should not leak raw code for ${code}`);
    }
  });

  it("never exposes raw unknown Firebase error messages", () => {
    const msg = getFriendlyAuthErrorMessage(
      new Error("Firebase: Error (auth/internal-error).")
    );
    assert.equal(msg, "Unable to sign in right now. Please try again.");
  });

  it("flags only auth/popup-blocked for redirect fallback", () => {
    assert.equal(shouldFallbackToRedirect({ code: "auth/popup-blocked" }), true);
    assert.equal(shouldFallbackToRedirect({ code: "auth/popup-closed-by-user" }), false);
    assert.equal(shouldFallbackToRedirect(new Error("oops")), false);
  });

  it("detects mobile and tablet browsers including iPadOS 13+", () => {
    assert.equal(
      isLikelyMobileBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)"),
      true
    );
    assert.equal(
      isLikelyMobileBrowser("Mozilla/5.0 (Linux; Android 14; Pixel 8)"),
      true
    );
    assert.equal(
      isLikelyMobileBrowser(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15",
        { platform: "MacIntel", maxTouchPoints: 5 }
      ),
      true
    );
    assert.equal(
      isLikelyMobileBrowser("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0"),
      false
    );
  });

  it("routes new users to onboarding, unconnected users to connect, and connected users to destination", () => {
    assert.equal(
      resolvePostAuthDestination({ hasProfile: false, hasCoupleId: false, storedPath: "/dashboard" }),
      "/complete-profile"
    );
    assert.equal(
      resolvePostAuthDestination({ hasProfile: true, hasCoupleId: false, storedPath: "/dashboard" }),
      "/connect"
    );
    assert.equal(
      resolvePostAuthDestination({ hasProfile: true, hasCoupleId: true, storedPath: "/rooms" }),
      "/rooms"
    );
    assert.equal(
      resolvePostAuthDestination({ hasProfile: true, hasCoupleId: true, storedPath: "/login" }),
      "/dashboard"
    );
  });

  it("sanitizes post-login redirect paths to prevent open redirects and loops", () => {
    assert.equal(sanitizePostLoginPath("/rooms/abc"), "/rooms/abc");
    assert.equal(sanitizePostLoginPath("/login"), "/dashboard");
    assert.equal(sanitizePostLoginPath("/signup"), "/dashboard");
    assert.equal(sanitizePostLoginPath("https://evil.example"), "/dashboard");
    assert.equal(sanitizePostLoginPath("//evil.example"), "/dashboard");
    assert.equal(sanitizePostLoginPath(null), "/dashboard");
  });
});
