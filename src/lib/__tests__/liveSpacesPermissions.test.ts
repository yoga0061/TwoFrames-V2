import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canAppointCoHost,
  canDemoteToListener,
  canEndSpace,
  canLockSpace,
  canManageSpeakerRequests,
  canPromoteToSpeaker,
  canPublishAudio,
  canRemoveParticipant,
  canRevokeCoHost,
  canTransferHost,
  getRoleBadgeMeta,
} from "../liveSpacesPermissions.ts";

describe("liveSpacesPermissions", () => {
  it("enforces audio publishing strictly by role (listeners cannot publish)", () => {
    assert.equal(canPublishAudio("host"), true);
    assert.equal(canPublishAudio("co_host"), true);
    assert.equal(canPublishAudio("speaker"), true);
    assert.equal(canPublishAudio("listener"), false);
  });

  it("grants full room management authority to host only", () => {
    assert.equal(canAppointCoHost("host"), true);
    assert.equal(canAppointCoHost("co_host"), false);
    assert.equal(canAppointCoHost("speaker"), false);
    assert.equal(canAppointCoHost("listener"), false);

    assert.equal(canRevokeCoHost("host", "co_host"), true);
    assert.equal(canRevokeCoHost("co_host", "co_host"), false);
    assert.equal(canEndSpace("host"), true);
    assert.equal(canEndSpace("co_host"), false);
    assert.equal(canTransferHost("host", "u1", "u2"), true);
    assert.equal(canTransferHost("host", "u1", "u1"), false);
    assert.equal(canTransferHost("co_host", "u1", "u2"), false);
  });

  it("respects delegated co-host permissions without allowing privilege escalation", () => {
    const limited = {
      canManageRequests: true,
      canPromoteToSpeaker: false,
      canRemoveParticipants: false,
      canInviteParticipants: true,
      canLockRoom: false,
    };
    assert.equal(canManageSpeakerRequests("co_host", limited), true);
    assert.equal(canPromoteToSpeaker("co_host", limited), false);
    assert.equal(canRemoveParticipant("co_host", "listener", limited), false);
    assert.equal(canLockSpace("co_host", limited), false);

    const moderator = {
      canManageRequests: true,
      canPromoteToSpeaker: true,
      canRemoveParticipants: true,
      canInviteParticipants: true,
      canLockRoom: true,
    };
    assert.equal(canPromoteToSpeaker("co_host", moderator), true);
    assert.equal(canDemoteToListener("co_host", "speaker", moderator), true);
    assert.equal(canDemoteToListener("co_host", "co_host", moderator), false);
    assert.equal(canDemoteToListener("co_host", "host", moderator), false);
    assert.equal(canRemoveParticipant("co_host", "listener", moderator), true);
    assert.equal(canRemoveParticipant("co_host", "speaker", moderator), true);
    assert.equal(canRemoveParticipant("co_host", "co_host", moderator), false);
    assert.equal(canRemoveParticipant("co_host", "host", moderator), false);
    assert.equal(canLockSpace("co_host", moderator), true);
  });

  it("prevents speakers and listeners from moderating anyone", () => {
    assert.equal(canManageSpeakerRequests("speaker"), false);
    assert.equal(canPromoteToSpeaker("listener"), false);
    assert.equal(canRemoveParticipant("speaker", "listener"), false);
    assert.equal(canRemoveParticipant("host", "host"), false);
  });

  it("returns distinct role badge metadata for all four roles", () => {
    assert.equal(getRoleBadgeMeta("host").label, "HOST");
    assert.equal(getRoleBadgeMeta("co_host").label, "CO-HOST");
    assert.equal(getRoleBadgeMeta("speaker").label, "SPEAKER");
    assert.equal(getRoleBadgeMeta("listener").label, "LISTENER");
  });
});
