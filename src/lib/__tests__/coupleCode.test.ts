import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  COUPLE_CONNECT_ERRORS,
  COUPLE_INVITATION_TYPE,
  formatCoupleCodeDisplay,
  getFriendlyCoupleConnectError,
  getInvitationOwnerUid,
  isCodeExpired,
  isCodeInactiveOrUsed,
  isCodeUsed,
  isCoupleConnectionInvitationDoc,
  isValidCoupleCodeFormat,
  normalizeCoupleCode,
  validateCoupleCodeInput,
} from "../coupleCode.ts";

describe("coupleCode lifecycle helpers", () => {
  it("normalizes all required formats without truncating valid characters", () => {
    assert.equal(normalizeCoupleCode("TF-SDNF-A8EI"), "SDNFA8EI");
    assert.equal(normalizeCoupleCode("SDNF-A8EI"), "SDNFA8EI");
    assert.equal(normalizeCoupleCode("SDNFA8EI"), "SDNFA8EI");
    assert.equal(normalizeCoupleCode("sdnfa8ei"), "SDNFA8EI");
    assert.equal(normalizeCoupleCode(" SDNFA8EI "), "SDNFA8EI");
    assert.equal(normalizeCoupleCode("  3mc98r  "), "3MC98R");
    // Does not strip legitimate leading "TF" when there is no "TF-" prefix
    assert.equal(normalizeCoupleCode("TFAB1234"), "TFAB1234");
  });

  it("formats displayed and copied couple codes canonically as TF-XXXX-XXXX", () => {
    assert.equal(formatCoupleCodeDisplay("SDNFA8EI"), "TF-SDNF-A8EI");
    assert.equal(formatCoupleCodeDisplay("TF-SDNF-A8EI"), "TF-SDNF-A8EI");
    assert.equal(formatCoupleCodeDisplay("sdnf-a8ei"), "TF-SDNF-A8EI");
    assert.equal(formatCoupleCodeDisplay("3MC98R"), "TF-3MC-98R");
  });

  it("validates canonical 8-character codes and rejects incomplete 6/7-char codes by default", () => {
    assert.deepEqual(validateCoupleCodeInput("TF-SDNF-A8EI"), {
      valid: true,
      code: "SDNFA8EI",
      isLegacy: false,
    });
    assert.deepEqual(validateCoupleCodeInput("SDNF-A8EI"), {
      valid: true,
      code: "SDNFA8EI",
      isLegacy: false,
    });
    assert.deepEqual(validateCoupleCodeInput("sdnfa8ei"), {
      valid: true,
      code: "SDNFA8EI",
      isLegacy: false,
    });

    const six = validateCoupleCodeInput("SDNFA8");
    assert.equal(six.valid, false);
    if (!six.valid) {
      assert.equal(six.reason, "incomplete");
      assert.equal(six.message, COUPLE_CONNECT_ERRORS.INCOMPLETE_CODE);
    }

    const seven = validateCoupleCodeInput("SDNFA8E");
    assert.equal(seven.valid, false);
    if (!seven.valid) {
      assert.equal(seven.reason, "incomplete");
      assert.equal(seven.message, COUPLE_CONNECT_ERRORS.INCOMPLETE_CODE);
    }

    const ten = validateCoupleCodeInput("INVALID123");
    assert.equal(ten.valid, false);
    if (!ten.valid) {
      assert.equal(ten.reason, "invalid_length");
    }

    const badChars = validateCoupleCodeInput("SDNF-A8$!");
    assert.equal(badChars.valid, false);
    if (!badChars.valid) {
      assert.equal(badChars.reason, "invalid_chars");
    }
  });

  it("supports explicit legacy 6-character redemption path only", () => {
    assert.deepEqual(validateCoupleCodeInput("3MC98R", { allowLegacy: true }), {
      valid: true,
      code: "3MC98R",
      isLegacy: true,
    });
    assert.equal(isValidCoupleCodeFormat("3MC98R"), true);
    assert.equal(isValidCoupleCodeFormat("SDNFA8EI"), true);
    assert.equal(isValidCoupleCodeFormat("SDNFA8E"), false);
  });

  it("enforces couple_connection invitation type and reads owner UID across schema variants", () => {
    assert.equal(
      isCoupleConnectionInvitationDoc({ invitationType: COUPLE_INVITATION_TYPE }),
      true
    );
    assert.equal(isCoupleConnectionInvitationDoc({ type: "couple" }), true);
    assert.equal(isCoupleConnectionInvitationDoc({}), true);
    assert.equal(
      isCoupleConnectionInvitationDoc({ invitationType: "room_invite" }),
      false
    );
    assert.equal(
      isCoupleConnectionInvitationDoc({ type: "room_invite" }),
      false
    );
    assert.equal(getInvitationOwnerUid({ uid: "u1" }), "u1");
    assert.equal(getInvitationOwnerUid({ userId: "u2" }), "u2");
    assert.equal(getInvitationOwnerUid({ ownerId: "u3" }), "u3");
    assert.equal(getInvitationOwnerUid({}), "");
  });

  it("detects used, isUsed, inactive, revoked, and expired codes accurately", () => {
    const now = 1_700_000_000_000;
    assert.equal(isCodeUsed({ used: true }), true);
    assert.equal(isCodeUsed({ isUsed: true }), true);
    assert.equal(isCodeUsed({ status: "used" }), true);
    assert.equal(isCodeUsed({ status: "active" }), false);
    assert.equal(isCodeInactiveOrUsed({ active: false }), true);
    assert.equal(isCodeInactiveOrUsed({ status: "revoked" }), true);
    assert.equal(isCodeExpired(now - 1, now), true);
    assert.equal(isCodeExpired(now + 10_000, now), false);
    assert.equal(isCodeExpired({ toMillis: () => now - 5 }, now), true);
  });

  it("maps error codes and raw messages to accurate friendly messages", () => {
    assert.equal(
      getFriendlyCoupleConnectError(new Error("INCOMPLETE_CODE")),
      COUPLE_CONNECT_ERRORS.INCOMPLETE_CODE
    );
    assert.equal(
      getFriendlyCoupleConnectError(new Error("INVITATION_ALREADY_USED")),
      COUPLE_CONNECT_ERRORS.INVITATION_ALREADY_USED
    );
    assert.equal(
      getFriendlyCoupleConnectError(new Error("INVITATION_NOT_FOUND")),
      COUPLE_CONNECT_ERRORS.INVITATION_NOT_FOUND
    );
    assert.equal(
      getFriendlyCoupleConnectError(new Error("INVITATION_EXPIRED")),
      COUPLE_CONNECT_ERRORS.INVITATION_EXPIRED
    );
    assert.equal(
      getFriendlyCoupleConnectError(new Error("WRONG_INVITATION_TYPE")),
      COUPLE_CONNECT_ERRORS.WRONG_INVITATION_TYPE
    );
    assert.equal(
      getFriendlyCoupleConnectError(new Error("TRANSACTION_CONFLICT")),
      COUPLE_CONNECT_ERRORS.TRANSACTION_CONFLICT
    );
    assert.equal(
      getFriendlyCoupleConnectError(new Error("SELF_CONNECTION")),
      COUPLE_CONNECT_ERRORS.SELF_CONNECTION
    );
    assert.equal(
      getFriendlyCoupleConnectError(new Error("Missing or insufficient permissions.")),
      COUPLE_CONNECT_ERRORS.PERMISSION_ERROR
    );
  });
});
