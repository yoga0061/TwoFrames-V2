import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  getAuthLoadingMessage,
  getStatusAfterRedirectUser,
  isAuthPending,
  isProfileResponseCurrent,
  resolveGuardAction,
  type AuthLifecycleStatus,
} from "../authStateMachine.ts";

describe("authStateMachine", () => {
  it("keeps all pending/unresolved states waiting and NEVER treats them as signed out", () => {
    const pending: AuthLifecycleStatus[] = [
      "INITIALIZING",
      "AUTHENTICATING",
      "AUTHENTICATED",
      "LOADING_PROFILE",
    ];
    for (const status of pending) {
      assert.equal(isAuthPending(status), true);
      assert.deepEqual(
        resolveGuardAction({ guard: "protected", status, hasProfile: false, hasCoupleId: false }),
        { action: "wait" }
      );
      assert.deepEqual(
        resolveGuardAction({ guard: "guest", status, hasProfile: false, hasCoupleId: false }),
        { action: "wait" }
      );
      assert.deepEqual(
        resolveGuardAction({ guard: "connect", status, hasProfile: false, hasCoupleId: false }),
        { action: "wait" }
      );
      assert.deepEqual(
        resolveGuardAction({ guard: "complete_profile", status, hasProfile: false, hasCoupleId: false }),
        { action: "wait" }
      );
    }
  });

  it("never redirects authenticated users to /login or /complete-profile on PROFILE_ERROR", () => {
    for (const guard of ["protected", "guest", "connect", "complete_profile"] as const) {
      assert.deepEqual(
        resolveGuardAction({ guard, status: "PROFILE_ERROR", hasProfile: false, hasCoupleId: false }),
        { action: "error" }
      );
    }
  });

  it("routes SIGNED_OUT users cleanly without loops", () => {
    assert.deepEqual(
      resolveGuardAction({ guard: "guest", status: "SIGNED_OUT", hasProfile: false, hasCoupleId: false }),
      { action: "allow" }
    );
    for (const guard of ["protected", "connect", "complete_profile"] as const) {
      assert.deepEqual(
        resolveGuardAction({ guard, status: "SIGNED_OUT", hasProfile: false, hasCoupleId: false }),
        { action: "redirect", target: "/login" }
      );
    }
  });

  it("routes new users without profile to /complete-profile", () => {
    assert.deepEqual(
      resolveGuardAction({ guard: "guest", status: "PROFILE_READY", hasProfile: false, hasCoupleId: false }),
      { action: "redirect", target: "/complete-profile" }
    );
    assert.deepEqual(
      resolveGuardAction({ guard: "protected", status: "PROFILE_READY", hasProfile: false, hasCoupleId: false }),
      { action: "redirect", target: "/complete-profile" }
    );
    assert.deepEqual(
      resolveGuardAction({ guard: "complete_profile", status: "PROFILE_READY", hasProfile: false, hasCoupleId: false }),
      { action: "allow" }
    );
  });

  it("routes existing unconnected users to /connect", () => {
    assert.deepEqual(
      resolveGuardAction({ guard: "guest", status: "PROFILE_READY", hasProfile: true, hasCoupleId: false }),
      { action: "redirect", target: "/connect" }
    );
    assert.deepEqual(
      resolveGuardAction({ guard: "complete_profile", status: "PROFILE_READY", hasProfile: true, hasCoupleId: false }),
      { action: "redirect", target: "/connect" }
    );
    assert.deepEqual(
      resolveGuardAction({ guard: "connect", status: "PROFILE_READY", hasProfile: true, hasCoupleId: false }),
      { action: "allow" }
    );
  });

  it("routes existing connected users to /dashboard and allows protected routes", () => {
    assert.deepEqual(
      resolveGuardAction({ guard: "guest", status: "PROFILE_READY", hasProfile: true, hasCoupleId: true }),
      { action: "redirect", target: "/dashboard" }
    );
    assert.deepEqual(
      resolveGuardAction({ guard: "connect", status: "PROFILE_READY", hasProfile: true, hasCoupleId: true }),
      { action: "redirect", target: "/dashboard" }
    );
    assert.deepEqual(
      resolveGuardAction({ guard: "complete_profile", status: "PROFILE_READY", hasProfile: true, hasCoupleId: true }),
      { action: "redirect", target: "/dashboard" }
    );
    assert.deepEqual(
      resolveGuardAction({ guard: "protected", status: "PROFILE_READY", hasProfile: true, hasCoupleId: true }),
      { action: "allow" }
    );
  });

  it("rejects stale profile responses from previous users, sign-outs, or older requests", () => {
    assert.equal(
      isProfileResponseCurrent({ activeUid: "u1", responseUid: "u1", currentSeq: 3, responseSeq: 3 }),
      true
    );
    assert.equal(
      isProfileResponseCurrent({ activeUid: "u2", responseUid: "u1", currentSeq: 3, responseSeq: 3 }),
      false
    );
    assert.equal(
      isProfileResponseCurrent({ activeUid: null, responseUid: "u1", currentSeq: 3, responseSeq: 3 }),
      false
    );
    assert.equal(
      isProfileResponseCurrent({ activeUid: "u1", responseUid: "u1", currentSeq: 4, responseSeq: 3 }),
      false
    );
  });

  it("turns timed-out INITIALIZING or AUTHENTICATING into a recoverable error (never infinite loader or SIGNED_OUT)", () => {
    for (const status of ["INITIALIZING", "AUTHENTICATING"] as const) {
      for (const guard of ["protected", "guest", "connect", "complete_profile"] as const) {
        assert.deepEqual(
          resolveGuardAction({
            guard,
            status,
            hasProfile: false,
            hasCoupleId: false,
            initTimedOut: true,
          }),
          { action: "error" }
        );
      }
    }
    // After Retry resets initTimedOut back to false, it returns to waiting cleanly.
    assert.deepEqual(
      resolveGuardAction({
        guard: "protected",
        status: "INITIALIZING",
        hasProfile: false,
        hasCoupleId: false,
        initTimedOut: false,
      }),
      { action: "wait" }
    );
  });

  it("does not regress LOADING_PROFILE to AUTHENTICATED when getRedirectResult resolves concurrently for same UID", () => {
    assert.equal(
      getStatusAfterRedirectUser({
        currentStatus: "LOADING_PROFILE",
        inFlightProfileUid: "u1",
        redirectUid: "u1",
      }),
      "LOADING_PROFILE"
    );
    assert.equal(
      getStatusAfterRedirectUser({
        currentStatus: "INITIALIZING",
        inFlightProfileUid: null,
        redirectUid: "u1",
      }),
      "AUTHENTICATED"
    );
    assert.equal(
      getStatusAfterRedirectUser({
        currentStatus: "LOADING_PROFILE",
        inFlightProfileUid: "u2",
        redirectUid: "u1",
      }),
      "AUTHENTICATED"
    );
  });

  it("provides stage-specific loading messages without exposing sensitive info", () => {
    assert.equal(getAuthLoadingMessage("INITIALIZING"), "Checking session...");
    assert.equal(getAuthLoadingMessage("AUTHENTICATING"), "Signing you in...");
    assert.equal(getAuthLoadingMessage("AUTHENTICATED"), "Loading your profile...");
    assert.equal(getAuthLoadingMessage("LOADING_PROFILE"), "Loading your profile...");
  });

  it("maintains singleton Firebase app/auth initialization and preserves default mobile redirect persistence", () => {
    const firebaseSrc = readFileSync(
      resolve(process.cwd(), "src/lib/firebase.ts"),
      "utf8"
    );
    assert.match(firebaseSrc, /if \(app\) return app;/);
    assert.match(firebaseSrc, /if \(getApps\(\)\.length > 0\)/);
    assert.match(firebaseSrc, /if \(!auth\) \{\s*auth = getAuth\(getFirebaseApp\(\)\);\s*\}/);

    const authContextSrc = readFileSync(
      resolve(process.cwd(), "src/context/AuthContext.tsx"),
      "utf8"
    );
    assert.doesNotMatch(authContextSrc, /setPersistence\(/);
  });
});
