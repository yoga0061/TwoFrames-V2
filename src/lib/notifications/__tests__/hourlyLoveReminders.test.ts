import test, { describe } from "node:test";
import assert from "node:assert/strict";
import {
  getLoveReminderIntervalMs,
  isNotificationPaused,
  isWithinScheduleWindow,
  mergeWithDefaultPreferences,
  shouldSendHourlyLoveReminder,
} from "../schedulerRules.ts";
import { selectNotificationTemplate } from "../messageLibrary.ts";

describe("Hourly Love Reminder & Explicit Partner Notifications", () => {
  const basePrefs = (overrides = {}) => ({
    ...mergeWithDefaultPreferences("u1", "c1", null),
    pushEnabled: true,
    loveReminderEnabled: true,
    loveReminderFrequency: "every_1h" as const,
    quietHoursEnabled: true,
    quietHoursStart: "22:00",
    quietHoursEnd: "09:00",
    scheduleStartTime: "09:00",
    scheduleEndTime: "22:00",
    timezone: "UTC",
    dailyLimit: 6,
    ...overrides,
  });

  test("1. Hourly reminders are OFF by default until explicitly enabled", () => {
    const defaults = mergeWithDefaultPreferences("u1", "c1", null);
    assert.equal(defaults.loveReminderEnabled, false);
    assert.equal(defaults.loveReminderFrequency, "off");
    assert.equal(defaults.quietHoursStart, "22:00");
    assert.equal(defaults.quietHoursEnd, "09:00");

    const check = shouldSendHourlyLoveReminder({
      prefs: defaults,
      now: new Date("2026-06-15T14:00:00Z"),
    });
    assert.equal(check.allowed, false);
    assert.equal(check.reason, "reminders_disabled");
  });

  test("2. Respects quiet hours, pause state, and schedule window", () => {
    const night = new Date("2026-06-15T23:30:00Z");
    assert.equal(
      shouldSendHourlyLoveReminder({ prefs: basePrefs(), now: night }).reason,
      "quiet_hours"
    );

    const earlyMorning = new Date("2026-06-15T07:00:00Z");
    assert.equal(
      shouldSendHourlyLoveReminder({
        prefs: basePrefs({ quietHoursEnabled: false }),
        now: earlyMorning,
      }).reason,
      "outside_schedule"
    );
    assert.equal(
      isWithinScheduleWindow(basePrefs(), new Date("2026-06-15T14:00:00Z")),
      true
    );

    const afternoon = new Date("2026-06-15T14:00:00Z");
    assert.equal(isNotificationPaused({ pausedUntil: afternoon.getTime() + 60_000 }, afternoon.getTime()), true);
    assert.equal(
      shouldSendHourlyLoveReminder({
        prefs: basePrefs({ pausedUntil: afternoon.getTime() + 3600_000 }),
        now: afternoon,
      }).reason,
      "paused"
    );
  });

  test("3. Skips recently active users, respects interval cooldown, and caps daily limit", () => {
    const afternoon = new Date("2026-06-15T14:00:00Z");

    // Active 10 minutes ago -> skip
    assert.equal(
      shouldSendHourlyLoveReminder({
        prefs: basePrefs(),
        now: afternoon,
        lastActiveMs: afternoon.getTime() - 10 * 60 * 1000,
      }).reason,
      "recently_active"
    );

    // Delivered 20 minutes ago on every_1h -> interval cooldown
    assert.equal(
      shouldSendHourlyLoveReminder({
        prefs: basePrefs({ lastDeliveredAt: afternoon.getTime() - 20 * 60 * 1000 }),
        now: afternoon,
      }).reason,
      "interval_cooldown"
    );

    // Daily limit hit on same local date -> blocked
    assert.equal(
      shouldSendHourlyLoveReminder({
        prefs: basePrefs({
          dailyNotificationCount: 6,
          dailyCountResetDate: "2026-06-15",
        }),
        now: afternoon,
      }).reason,
      "daily_limit_reached"
    );

    // Next local day resets count -> allowed
    assert.equal(
      shouldSendHourlyLoveReminder({
        prefs: basePrefs({
          dailyNotificationCount: 6,
          dailyCountResetDate: "2026-06-14",
        }),
        now: afternoon,
      }).allowed,
      true
    );

    assert.equal(
      getLoveReminderIntervalMs({ loveReminderFrequency: "custom", customIntervalHours: 5 }),
      5 * 60 * 60 * 1000
    );
  });

  test("4. Hourly love templates avoid false claims & explicit 'miss you' template uses partner name", () => {
    const pick = selectNotificationTemplate("hourly_love_reminder", [], {
      partnerName: "Sam",
    });
    assert.ok(pick.body.length > 0);
    assert.ok(!pick.body.toLowerCase().includes("misses you"));
    assert.ok(!pick.body.toLowerCase().includes("waiting online"));

    const missYou = selectNotificationTemplate("partner_miss_you", [], {
      partnerName: "Sam",
    });
    assert.equal(missYou.title, "Your partner misses you ❤️");
    assert.ok(missYou.body.includes("Sam"));
  });
});
