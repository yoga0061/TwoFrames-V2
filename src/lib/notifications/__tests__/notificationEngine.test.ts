import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  getEffectivePushContent,
  isCategoryEnabled,
  isDuplicateTrigger,
  isWithinQuietHours,
  mergeWithDefaultPreferences,
  shouldSkipPromotionalByFrequency,
} from "../schedulerRules.ts";
import {
  renderTemplateText,
  selectNotificationTemplate,
} from "../messageLibrary.ts";

describe("Smart Engagement Notification Engine", () => {
  it("1. Personalizes partner activity notifications with partner name and deep link", () => {
    const res = selectNotificationTemplate("partner_memory_uploaded", [], {
      partnerName: "Aarav",
    });
    assert.ok(res.title.includes("Aarav"));
    assert.equal(res.template.deepLink, "/dashboard");
    assert.equal(res.template.priority, "high");
  });

  it("2. Selects memory reminder variations without repeating recent templates", () => {
    const first = selectNotificationTemplate("no_memory_24h", [], {
      partnerName: "Maya",
    });
    const second = selectNotificationTemplate(
      "no_memory_24h",
      [first.template.id],
      { partnerName: "Maya" }
    );
    assert.notEqual(second.template.id, first.template.id);
    assert.ok(second.body.includes("Maya"));
  });

  it("3. Selects daily game and mystery drop triggers with accurate deep links", () => {
    const game = selectNotificationTemplate("daily_game_available", [], {
      partnerName: "Sam",
    });
    const drop = selectNotificationTemplate("mystery_drop_available", [], {
      partnerName: "Sam",
    });
    assert.equal(game.template.deepLink, "/playzone?tab=games");
    assert.equal(drop.template.deepLink, "/playzone?tab=drops");
  });

  it("4. Respects disabled category and push preferences", () => {
    const prefs = mergeWithDefaultPreferences("u1", "c1", {
      pushEnabled: false,
      memoryReminders: false,
      mysteryDropNotifications: false,
      gameNotifications: true,
    });
    assert.equal(prefs.pushEnabled, false);
    assert.equal(
      isCategoryEnabled(prefs, "engagement", "no_memory_24h"),
      false
    );
    assert.equal(
      isCategoryEnabled(prefs, "gamification", "mystery_drop_available"),
      false
    );
    assert.equal(
      isCategoryEnabled(prefs, "partner_activity", "game_invite"),
      true
    );
  });

  it("5. Respects overnight quiet hours in the user's local timezone", () => {
    const prefs = mergeWithDefaultPreferences("u1", "c1", {
      quietHoursEnabled: true,
      quietHoursStart: "22:00",
      quietHoursEnd: "08:00",
      timezone: "UTC",
    });

    // 23:30 UTC -> inside quiet hours
    assert.equal(
      isWithinQuietHours(prefs, new Date("2026-12-11T23:30:00Z")),
      true
    );
    // 07:15 UTC -> inside quiet hours
    assert.equal(
      isWithinQuietHours(prefs, new Date("2026-12-11T07:15:00Z")),
      true
    );
    // 14:00 UTC -> outside quiet hours
    assert.equal(
      isWithinQuietHours(prefs, new Date("2026-12-11T14:00:00Z")),
      false
    );
  });

  it("6. Prevents duplicate triggers and enforces frequency cooldowns", () => {
    const nowMs = Date.now();
    const fakeLogs = [
      {
        triggerCondition: "no_memory_24h" as const,
        sentAt: { toMillis: () => nowMs - 4 * 60 * 60 * 1000 } as never,
      },
    ];

    assert.equal(isDuplicateTrigger("no_memory_24h", fakeLogs, nowMs, 20), true);
    assert.equal(isDuplicateTrigger("daily_game_available", fakeLogs, nowMs, 20), false);

    // Balanced frequency caps at 1 promotional message per 24h
    assert.equal(
      shouldSkipPromotionalByFrequency(
        { frequency: "balanced" },
        [nowMs - 6 * 60 * 60 * 1000],
        nowMs
      ),
      true
    );
    assert.equal(
      shouldSkipPromotionalByFrequency(
        { frequency: "balanced" },
        [nowMs - 26 * 60 * 60 * 1000],
        nowMs
      ),
      false
    );
  });

  it("7. Masks lock-screen notification content unless detailedLockScreen is enabled", () => {
    const masked = getEffectivePushContent({
      title: "Aarav shared today's memory!",
      body: "Secret romantic details",
      privateTitle: "TwoFrames",
      privateBody: "You have a new update 💕",
      detailedLockScreen: false,
      priority: "high",
    });
    assert.equal(masked.title, "TwoFrames");
    assert.equal(masked.body, "You have a new update 💕");

    const detailed = getEffectivePushContent({
      title: "Aarav shared today's memory!",
      body: "Secret romantic details",
      privateTitle: "TwoFrames",
      privateBody: "You have a new update 💕",
      detailedLockScreen: true,
      priority: "high",
    });
    assert.equal(detailed.title, "Aarav shared today's memory!");
    assert.equal(detailed.body, "Secret romantic details");
  });

  it("8. Renders personalization placeholders cleanly", () => {
    const text = renderTemplateText(
      "Only {xpRemaining} XP left with {partnerName}!",
      { partnerName: "Riya", xpRemaining: 35 }
    );
    assert.equal(text, "Only 35 XP left with Riya!");
  });
});
