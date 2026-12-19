import test from "node:test";
import assert from "node:assert/strict";
import {
  checkRateLimit,
  safeSecretCompare,
  sanitizeInternalPath,
  sanitizeTextInput,
} from "../server/security.ts";

test("sanitizeInternalPath allows safe relative paths and blocks open redirects", () => {
  assert.equal(sanitizeInternalPath("/rooms?room=abc"), "/rooms?room=abc");
  assert.equal(sanitizeInternalPath("/playzone?tab=games"), "/playzone?tab=games");

  // Open redirect & XSS scheme attempts
  assert.equal(sanitizeInternalPath("https://evil.com/phish"), "/dashboard");
  assert.equal(sanitizeInternalPath("//evil.com/phish"), "/dashboard");
  assert.equal(sanitizeInternalPath("javascript:alert(1)"), "/dashboard");
  assert.equal(sanitizeInternalPath("/\\evil.com"), "/dashboard");
  assert.equal(sanitizeInternalPath("/ok\r\nSet-Cookie: bad=1"), "/dashboard");
});

test("checkRateLimit enforces sliding limit and returns Retry-After", () => {
  const key = `test-rl-${Date.now()}`;
  const r1 = checkRateLimit({ key, limit: 2, windowMs: 10_000 });
  const r2 = checkRateLimit({ key, limit: 2, windowMs: 10_000 });
  const r3 = checkRateLimit({ key, limit: 2, windowMs: 10_000 });

  assert.equal(r1.allowed, true);
  assert.equal(r2.allowed, true);
  assert.equal(r3.allowed, false);
  assert.ok(r3.retryAfterSec >= 1);
});

test("safeSecretCompare matches identical strings and rejects mismatches", () => {
  assert.equal(safeSecretCompare("super-secret-123", "super-secret-123"), true);
  assert.equal(safeSecretCompare("super-secret-123", "super-secret-124"), false);
  assert.equal(safeSecretCompare("short", "longer-secret"), false);
});

test("sanitizeTextInput strips control chars and truncates long strings", () => {
  assert.equal(sanitizeTextInput("Hello\u0000 World\u0007!", 50), "Hello World!");
  assert.equal(sanitizeTextInput("a".repeat(200), 120)?.length, 120);
  assert.equal(sanitizeTextInput(12345, 50), undefined);
});
