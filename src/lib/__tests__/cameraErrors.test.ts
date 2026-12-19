import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  getFriendlyCameraError,
  shouldRetryWithBasicConstraints,
} from "../cameraErrors.ts";

describe("cameraErrors helper", () => {
  it("maps every standard MediaDevices error to a friendly message", () => {
    const cases: Array<[string, RegExp, boolean]> = [
      ["NotAllowedError", /blocked|allow camera permission/i, true],
      ["NotFoundError", /no camera was detected/i, false],
      ["NotReadableError", /already be in use/i, true],
      ["OverconstrainedError", /not supported/i, true],
      ["SecurityError", /secure connection/i, false],
      ["AbortError", /interrupted/i, true],
    ];

    for (const [name, pattern, canRetry] of cases) {
      const err = getFriendlyCameraError({ name });
      assert.equal(err.code, name);
      assert.match(err.message, pattern);
      assert.equal(err.canRetry, canRetry);
    }
  });

  it("includes browser site-settings guidance on NotAllowedError", () => {
    const err = getFriendlyCameraError({ name: "NotAllowedError" });
    assert.ok(err.hint && err.hint.includes("Allow"));
  });

  it("retries with basic constraints only for OverconstrainedError", () => {
    assert.equal(shouldRetryWithBasicConstraints({ name: "OverconstrainedError" }), true);
    assert.equal(shouldRetryWithBasicConstraints({ name: "ConstraintNotSatisfiedError" }), true);
    assert.equal(shouldRetryWithBasicConstraints({ name: "NotAllowedError" }), false);
  });
});
