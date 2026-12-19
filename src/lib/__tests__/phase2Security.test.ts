import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCloudinarySignature,
  createExpiringSignedDeliveryUrl,
  createSignedAuthenticatedUploadParams,
} from "../server/cloudinaryAdmin.ts";
import {
  checkDistributedRateLimit,
  getClientIpKey,
} from "../server/security.ts";

test("buildCloudinarySignature signs sorted params deterministically", () => {
  const sigA = buildCloudinarySignature(
    { timestamp: 1700000000, folder: "twoframes/couples/c1/image", type: "authenticated" },
    "test-secret"
  );
  const sigB = buildCloudinarySignature(
    { type: "authenticated", timestamp: 1700000000, folder: "twoframes/couples/c1/image" },
    "test-secret"
  );
  assert.equal(sigA, sigB);
  assert.match(sigA, /^[a-f0-9]{40}$/);
});

test("createSignedAuthenticatedUploadParams enforces authenticated type and isolated namespaces", () => {
  const res = createSignedAuthenticatedUploadParams({
    config: {
      cloudName: "demo",
      apiKey: "123456",
      apiSecret: "secret-xyz",
    },
    scopeType: "couple",
    scopeId: "couple_abc",
    kind: "image",
  });

  assert.equal(res.type, "authenticated");
  assert.equal(res.folder, "twoframes/couples/couple_abc/image");
  assert.equal(res.resourceType, "image");
  assert.ok(!("apiSecret" in res));
  assert.match(res.signature, /^[a-f0-9]{40}$/);

  const signedUrl = createExpiringSignedDeliveryUrl({
    config: {
      cloudName: "demo",
      apiKey: "123456",
      apiSecret: "secret-xyz",
    },
    publicId: `${res.folder}/${res.publicId}`,
    resourceType: "image",
    expiresInSec: 600,
  });
  assert.match(signedUrl.url, /\/image\/authenticated\/s--/);
  assert.match(signedUrl.url, /_exp=\d+/);
});

test("checkDistributedRateLimit fails safely to memory fallback when Upstash is unset", async () => {
  const key = `phase2-dist-${Date.now()}`;
  const r1 = await checkDistributedRateLimit({ key, limit: 2, windowMs: 10_000 });
  const r2 = await checkDistributedRateLimit({ key, limit: 2, windowMs: 10_000 });
  const r3 = await checkDistributedRateLimit({ key, limit: 2, windowMs: 10_000 });

  assert.equal(r1.allowed, true);
  assert.equal(r1.backend, "memory");
  assert.equal(r2.allowed, true);
  assert.equal(r3.allowed, false);
  assert.ok(r3.retryAfterSec >= 1);
});

test("getClientIpKey hashes IP addresses instead of exposing raw IPs", () => {
  const headers = new Headers({ "x-forwarded-for": "203.0.113.10, 10.0.0.1" });
  const key = getClientIpKey(headers);
  assert.equal(key.length, 16);
  assert.ok(!key.includes("203.0.113.10"));
});
