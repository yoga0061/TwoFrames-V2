import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import nextConfig from "../../../next.config.ts";

function toMap(headers: { key: string; value: string }[]): Record<string, string> {
  return Object.fromEntries(headers.map((h) => [h.key, h.value]));
}

describe("Next.js security headers & Firebase auth iframe exception", () => {
  it("excludes /__/auth/iframe from X-Frame-Options: DENY while keeping DENY on /, /login, /dashboard, and /__/auth/handler", async () => {
    const rules = await nextConfig.headers!();
    assert.equal(rules.length, 2);

    const [globalRule, iframeRule] = rules;
    assert.equal(iframeRule.source, "/__/auth/iframe");

    // Extract the negative-lookahead regex pattern from Next.js source "/((?!__/auth/iframe$).*)"
    const globalPattern = new RegExp(`^${globalRule.source}$`);
    const iframePattern = /^\/__\/auth\/iframe$/;

    for (const appRoute of ["/", "/login", "/dashboard", "/__/auth/handler"]) {
      assert.equal(
        globalPattern.test(appRoute),
        true,
        `Expected global DENY rule to match ${appRoute}`
      );
      assert.equal(
        iframePattern.test(appRoute),
        false,
        `Expected iframe rule NOT to match ${appRoute}`
      );
    }

    assert.equal(
      globalPattern.test("/__/auth/iframe"),
      false,
      "Global DENY rule must NOT match /__/auth/iframe"
    );
    assert.equal(iframePattern.test("/__/auth/iframe"), true);

    const globalHeaders = toMap(globalRule.headers);
    assert.equal(globalHeaders["X-Frame-Options"], "DENY");
    assert.ok(globalHeaders["Strict-Transport-Security"]);
    assert.equal(globalHeaders["X-Content-Type-Options"], "nosniff");
    assert.equal(globalHeaders["Referrer-Policy"], "strict-origin-when-cross-origin");
    assert.equal(
      globalHeaders["Permissions-Policy"],
      "camera=(self), microphone=(self), geolocation=(), payment=()"
    );

    const iframeHeaders = toMap(iframeRule.headers);
    assert.equal(iframeHeaders["X-Frame-Options"], "SAMEORIGIN");
    assert.equal(iframeHeaders["Content-Security-Policy"], "frame-ancestors 'self'");
    assert.ok(iframeHeaders["Strict-Transport-Security"]);
    assert.equal(iframeHeaders["X-Content-Type-Options"], "nosniff");
    assert.equal(iframeHeaders["Referrer-Policy"], "strict-origin-when-cross-origin");
    assert.equal(
      iframeHeaders["Permissions-Policy"],
      "camera=(self), microphone=(self), geolocation=(), payment=()"
    );
  });

  it("preserves strict app CSP (frame-ancestors 'none' and nonce script-src) in src/proxy.ts", () => {
    const proxySource = readFileSync(
      resolve(process.cwd(), "src/proxy.ts"),
      "utf8"
    );
    assert.match(proxySource, /"frame-ancestors 'none'"/);
    assert.match(proxySource, /script-src 'self' 'nonce-\$\{nonce\}' 'strict-dynamic'/);
    assert.match(proxySource, /__\/auth\//);
  });
});
