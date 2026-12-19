import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mintLiveKitToken } from "../server/livekit.ts";

function decodePart(seg: string) {
  return JSON.parse(Buffer.from(seg, "base64url").toString("utf8"));
}

test("mintLiveKitToken enforces HS256 signature and strict role-based publish grants", () => {
  const config = {
    url: "wss://twoframes.livekit.cloud",
    apiKey: "LK_TEST_KEY",
    apiSecret: "LK_TEST_SECRET_1234567890",
  };

  const hostRes = mintLiveKitToken({
    config,
    roomName: "tf_space_abc",
    identity: "uid_host",
    displayName: "Host User",
    role: "host",
  });
  const [h, p, sig] = hostRes.token.split(".");
  const expectedSig = createHmac("sha256", config.apiSecret)
    .update(`${h}.${p}`)
    .digest("base64url");
  assert.equal(sig, expectedSig);
  const hostPayload = decodePart(p);
  assert.equal(hostPayload.video.room, "tf_space_abc");
  assert.equal(hostPayload.video.canPublish, true);
  assert.equal(hostPayload.video.roomAdmin, true);
  assert.deepEqual(hostPayload.video.canPublishSources, ["microphone"]);

  const listenerRes = mintLiveKitToken({
    config,
    roomName: "tf_space_abc",
    identity: "uid_listener",
    displayName: "Listener",
    role: "listener",
  });
  const listenerPayload = decodePart(listenerRes.token.split(".")[1]);
  assert.equal(listenerRes.canPublish, false);
  assert.equal(listenerPayload.video.canPublish, false);
  assert.equal(listenerPayload.video.roomAdmin, false);
  assert.deepEqual(listenerPayload.video.canPublishSources, []);

  const speakerRes = mintLiveKitToken({
    config,
    roomName: "tf_space_abc",
    identity: "uid_speaker",
    displayName: "Speaker",
    role: "speaker",
  });
  const speakerPayload = decodePart(speakerRes.token.split(".")[1]);
  assert.equal(speakerRes.canPublish, true);
  assert.equal(speakerPayload.video.canPublish, true);
  assert.equal(speakerPayload.video.roomAdmin, false);
});
