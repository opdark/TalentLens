import { describe, expect, it } from "vitest";
import { signState, verifyState } from "../state";

const KEY = "test-key-base64==";
const base = { org: "org-1", uid: "user-1", kind: "google" as const };

describe("Google OAuth state", () => {
  it("round-trips a signed state", () => {
    const s = signState(base, KEY);
    expect(verifyState(s, KEY)).toMatchObject(base);
  });
  it("is different every time (nonce)", () => expect(signState(base, KEY)).not.toBe(signState(base, KEY)));
  it("rejects a tampered payload", () => {
    const [, sig] = signState(base, KEY).split(".");
    const forged = Buffer.from(JSON.stringify({ ...base, org: "org-2", n: "x", exp: 9999999999 })).toString("base64url");
    expect(verifyState(`${forged}.${sig}`, KEY)).toBeNull();
  });
  it("rejects another key", () => expect(verifyState(signState(base, KEY), "other-key")).toBeNull());
  it("expires", () => {
    const s = signState(base, KEY, 600, Date.now());
    expect(verifyState(s, KEY, Date.now() + 601_000)).toBeNull();
    expect(verifyState(s, KEY, Date.now() + 599_000)).not.toBeNull();
  });
  it("rejects junk", () => {
    expect(verifyState(null, KEY)).toBeNull();
    expect(verifyState("abc", KEY)).toBeNull();
    expect(verifyState("a.b", KEY)).toBeNull();
  });
  it("rejects an unknown kind", () => {
    const s = signState({ ...base, kind: "drive" as unknown as "google" }, KEY);
    expect(verifyState(s, KEY)).toBeNull();
  });
});
