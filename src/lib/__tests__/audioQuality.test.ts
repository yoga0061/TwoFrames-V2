import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  classifyConnectionQuality,
  getConnectionQualityMeta,
} from "../audioQuality.ts";

describe("audioQuality helpers", () => {
  it("returns measuring when no real WebRTC stats are available yet", () => {
    const tier = classifyConnectionQuality({
      rttMs: null,
      jitterMs: null,
      packetLossPct: null,
    });
    assert.equal(tier, "measuring");
    assert.equal(getConnectionQualityMeta(tier).label, "Measuring connection...");
  });

  it("classifies excellent, good, unstable, and poor tiers accurately", () => {
    assert.equal(
      classifyConnectionQuality({ rttMs: 65, jitterMs: 8, packetLossPct: 0.2 }),
      "excellent"
    );
    assert.equal(
      classifyConnectionQuality({ rttMs: 180, jitterMs: 15, packetLossPct: 0.5 }),
      "good"
    );
    assert.equal(
      classifyConnectionQuality({ rttMs: 320, jitterMs: 25, packetLossPct: 2 }),
      "unstable"
    );
    assert.equal(
      classifyConnectionQuality({ rttMs: 520, jitterMs: 10, packetLossPct: 0 }),
      "poor"
    );
    assert.equal(
      classifyConnectionQuality({ rttMs: 90, jitterMs: 12, packetLossPct: 10 }),
      "poor"
    );
  });

  it("provides actionable tips only for unstable or poor connections", () => {
    assert.equal(getConnectionQualityMeta("excellent").tip, undefined);
    assert.ok(getConnectionQualityMeta("unstable").tip);
    assert.ok(getConnectionQualityMeta("poor").tip);
  });
});
