// Webhook signature checks against vectors computed independently with `openssl dgst -hmac`.
import { describe, expect, it } from "vitest";
import { verifyCalSignature, verifyFlutterwaveHash, verifyPaystackSignature, verifyStripeSignature, signBody, verifyBodySignature, verifyTimedBodySignature } from "../signatures";

const paystackBody = '{"event":"charge.success","data":{"reference":"tl-abc-123","amount":300,"currency":"USD"}}';
const paystackSig = "7a29470c7f0f2d49eefc35e64e7404f772984147b1f47be89068735810df170a4c9e3182a8f1f0d6c73c50e01c3d659462d1cfa588d5d38073ad5106421ffa78";

const stripeBody = '{"id":"evt_1","type":"checkout.session.completed","data":{"object":{"client_reference_id":"tl-abc-123"}}}';
const stripeT = 1767225600;
const stripeV1 = "434cdc7ae8aa361821356d6330de8ac6053c98f7af14b559b4f9f805e8fbc35f";

const calBody = '{"triggerEvent":"BOOKING_CREATED","payload":{"uid":"bk1","metadata":{"applicationId":"a1"}}}';
const calSig = "19f8c42129eef0335bc53a0650c601e4dd0ac805c97bff9eceace179779f8427";

describe("Paystack x-paystack-signature (HMAC-SHA512 of raw body)", () => {
  it("accepts the known vector", () => expect(verifyPaystackSignature(paystackBody, paystackSig, "sk_test_vector")).toBe(true));
  it("accepts upper-case hex", () => expect(verifyPaystackSignature(paystackBody, paystackSig.toUpperCase(), "sk_test_vector")).toBe(true));
  it("rejects a changed body", () => expect(verifyPaystackSignature(paystackBody.replace("300", "30000"), paystackSig, "sk_test_vector")).toBe(false));
  it("rejects the wrong key", () => expect(verifyPaystackSignature(paystackBody, paystackSig, "sk_other")).toBe(false));
  it("rejects a missing header", () => expect(verifyPaystackSignature(paystackBody, null, "sk_test_vector")).toBe(false));
});

describe("Flutterwave verif-hash", () => {
  it("accepts the configured hash", () => expect(verifyFlutterwaveHash("my-secret-hash", "my-secret-hash")).toBe(true));
  it("rejects anything else", () => {
    expect(verifyFlutterwaveHash("my-secret-has", "my-secret-hash")).toBe(false);
    expect(verifyFlutterwaveHash(null, "my-secret-hash")).toBe(false);
    expect(verifyFlutterwaveHash("x", "")).toBe(false);
  });
});

describe("Stripe-Signature (t, v1 = HMAC-SHA256 of 't.body')", () => {
  const header = `t=${stripeT},v1=${stripeV1},v0=deadbeef`;
  it("accepts the known vector inside the tolerance", () =>
    expect(verifyStripeSignature(stripeBody, header, "whsec_test_vector", { nowSec: stripeT + 60 })).toBe(true));
  it("accepts when any of several v1 signatures matches (secret rotation)", () =>
    expect(verifyStripeSignature(stripeBody, `t=${stripeT},v1=${"0".repeat(64)},v1=${stripeV1}`, "whsec_test_vector", { nowSec: stripeT })).toBe(true));
  it("rejects an old timestamp (replay)", () =>
    expect(verifyStripeSignature(stripeBody, header, "whsec_test_vector", { nowSec: stripeT + 301 })).toBe(false));
  it("rejects a changed timestamp", () =>
    expect(verifyStripeSignature(stripeBody, `t=${stripeT + 1},v1=${stripeV1}`, "whsec_test_vector", { nowSec: stripeT })).toBe(false));
  it("rejects a changed body", () =>
    expect(verifyStripeSignature(stripeBody + " ", header, "whsec_test_vector", { nowSec: stripeT })).toBe(false));
  it("rejects a header without v1", () =>
    expect(verifyStripeSignature(stripeBody, `t=${stripeT},v0=${stripeV1}`, "whsec_test_vector", { nowSec: stripeT })).toBe(false));
});

describe("Cal.com X-Cal-Signature-256 (HMAC-SHA256 of raw body)", () => {
  it("accepts the known vector", () => expect(verifyCalSignature(calBody, calSig, "cal_secret")).toBe(true));
  it("rejects a changed body", () => expect(verifyCalSignature(calBody.replace("a1", "a2"), calSig, "cal_secret")).toBe(false));
  it("rejects 'no-secret-provided'", () => expect(verifyCalSignature(calBody, "no-secret-provided", "cal_secret")).toBe(false));
});

describe("platform HMAC (n8n)", () => {
  it("round-trips with and without the sha256= prefix", () => {
    const sig = signBody('{"a":1}', "s3cret");
    expect(verifyBodySignature('{"a":1}', `sha256=${sig}`, "s3cret")).toBe(true);
    expect(verifyBodySignature('{"a":1}', sig, "s3cret")).toBe(true);
    expect(verifyBodySignature('{"a":2}', sig, "s3cret")).toBe(false);
  });
});

describe("n8n timed signature", () => {
  const now = 1_798_000_000_000;
  const ts = String(now / 1000);
  const body = '{"application_id":"x"}';
  const sig = `sha256=${signBody(`${ts}.${body}`, "s3cret")}`;
  it("accepts a fresh, signed call", () => expect(verifyTimedBodySignature(body, sig, ts, "s3cret", 300, now)).toBe(true));
  it("rejects a stale or future timestamp", () => {
    expect(verifyTimedBodySignature(body, sig, ts, "s3cret", 300, now + 301_000)).toBe(false);
    expect(verifyTimedBodySignature(body, sig, ts, "s3cret", 300, now - 301_000)).toBe(false);
  });
  it("rejects a missing timestamp or one not covered by the signature", () => {
    expect(verifyTimedBodySignature(body, sig, null, "s3cret", 300, now)).toBe(false);
    expect(verifyTimedBodySignature(body, sig, String(now / 1000 + 1), "s3cret", 300, now)).toBe(false);
    expect(verifyTimedBodySignature(body, `sha256=${signBody(body, "s3cret")}`, ts, "s3cret", 300, now)).toBe(false);
  });
});
