import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("V1-aligned authentication architecture", () => {
  it("uses singleton Firebase app and auth initialization in src/lib/firebase.ts", () => {
    const firebaseSrc = readFileSync(
      resolve(process.cwd(), "src/lib/firebase.ts"),
      "utf8"
    );
    assert.match(firebaseSrc, /if \(app\) return app;/);
    assert.match(firebaseSrc, /if \(getApps\(\)\.length > 0\)/);
    assert.match(firebaseSrc, /if \(!auth\) \{\s*auth = getAuth\(getFirebaseApp\(\)\);\s*\}/);
  });

  it("uses V1 signInWithPopup and simple onAuthStateChanged in src/context/AuthContext.tsx", () => {
    const authCtx = readFileSync(
      resolve(process.cwd(), "src/context/AuthContext.tsx"),
      "utf8"
    );
    assert.match(authCtx, /signInWithPopup\(getFirebaseAuth\(\), provider\)/);
    assert.match(authCtx, /onAuthStateChanged\(auth, async \(u\) =>/);
    assert.match(authCtx, /getUserProfile\(uid\)/);
    assert.doesNotMatch(authCtx, /signInWithRedirect/);
    assert.doesNotMatch(authCtx, /getRedirectResult/);
    assert.doesNotMatch(authCtx, /setPersistence\(/);
    assert.doesNotMatch(authCtx, /authStateMachine/);
  });

  it("uses V1 route protection destinations in src/components/AuthGuard.tsx", () => {
    const guardSrc = readFileSync(
      resolve(process.cwd(), "src/components/AuthGuard.tsx"),
      "utf8"
    );
    assert.match(guardSrc, /router\.replace\("\/login"\)/);
    assert.match(guardSrc, /router\.replace\("\/complete-profile"\)/);
    assert.match(guardSrc, /router\.replace\("\/connect"\)/);
    assert.match(guardSrc, /router\.replace\("\/dashboard"\)/);
    assert.doesNotMatch(guardSrc, /authStateMachine/);
  });
});
