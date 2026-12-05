import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createCanonicalCrmClient } from "./canonical-crm-client.js";
import { paymentReceivedOutcomeResponse, paymentReceivedPreviewResponse, validReceivedPaymentId } from "./payment-received-response.js";

const paymentId = `pay1.${"a".repeat(64)}.synthetic`;
const previewId = "11111111-1111-4111-8111-111111111111";
const key = "22222222-2222-4222-8222-222222222222";
const receipt = "r".repeat(43);
const binding = "b".repeat(64);
const meta = { contract_version: "v1", request_id: "synthetic-payment-received" };
const preview = { version: 1, payment_id: paymentId, preview_id: previewId, eligibility: "eligible", source_version: binding,
  expires_at: "2026-10-27T00:05:00.000Z", status_before: "sent", status_after: "received", received_at: "2026-10-27T00:00:00.000Z",
  time_zone: "America/Edmonton", money: { currency: "CAD", scale: 2, subtotal_minor: 8000, tax_total_minor: 400, total_minor: 8400 },
  tax: { mode: "automatic", effective_date: "2026-10-26", snapshot_state: "frozen", effect: "finalize" },
  communications: { receipt: { disposition: "eligible", recipient_binding: binding, content_binding: binding },
    review_request: { disposition: "suppressed" } },
};
const outcome = { version: 1, payment_id: paymentId, preview_id: previewId, source_version: binding, operation_id: previewId,
  financial_state: "received", tax_state: "finalized", received_at: preview.received_at,
  communications: { receipt: { state: "accepted" }, review_request: { state: "suppressed" } },
};
const approval = { preview_id: previewId, idempotency_key: key, approval_receipt: receipt };

void test("validates amount, state, calendar, zone and communication fields without accepting private additions", () => {
  assert.deepEqual(paymentReceivedPreviewResponse({ data: preview, meta }, paymentId), { data: preview, meta });
  assert.deepEqual(paymentReceivedOutcomeResponse({ data: outcome, meta }, previewId), { data: outcome, meta });
  assert.equal(paymentReceivedPreviewResponse({ data: preview, meta }, `${paymentId}-substituted`), undefined);
  assert.equal(paymentReceivedOutcomeResponse({ data: outcome, meta }, key), undefined);
  const invalid = [
    { ...preview, recipient: "private@example.invalid" },
    { ...preview, money: { ...preview.money, total_minor: 84 } },
    { ...preview, money: { ...preview.money, currency: "JPY" } },
    { ...preview, money: { ...preview.money, total_minor: Number.MAX_SAFE_INTEGER + 1 } },
    { ...preview, received_at: "2026-02-31T00:00:00.000Z" },
    { ...preview, expires_at: "2026-10-27T00:05:00+00:00" },
    { ...preview, tax: { ...preview.tax, effective_date: "2026-02-29" } },
    { ...preview, time_zone: "+01:00" },
    { ...preview, communications: { ...preview.communications, receipt: { ...preview.communications.receipt, recipient: "private@example.invalid" } } },
  ];
  assert.ok(invalid.every(data => paymentReceivedPreviewResponse({ data, meta }, paymentId) === undefined));
  assert.equal(paymentReceivedOutcomeResponse({ data: { ...outcome, communications: { ...outcome.communications,
    receipt: { state: "delivered" } } }, meta }, previewId), undefined);
});

void test("requires a nonempty canonical native ID and supports the payment endpoint's full ID length", () => {
  const prefix = `pay1.${"a".repeat(64)}.`;
  assert.equal(validReceivedPaymentId(prefix), false);
  assert.equal(validReceivedPaymentId(`${prefix}%20`), false);
  assert.equal(validReceivedPaymentId(`${prefix}payment%20`), false);
  assert.equal(validReceivedPaymentId(`${prefix}a%2fb`), false);
  assert.equal(validReceivedPaymentId(`${prefix}a%2Fb`), true);
  assert.equal(validReceivedPaymentId(`${prefix}.legacy`), true);
  assert.equal(validReceivedPaymentId(`${prefix}${"a".repeat(129)}`), false);
  const wideId = encodeURIComponent("€".repeat(50));
  assert.equal(validReceivedPaymentId(`${prefix}${wideId}`), true);
  assert.equal(validReceivedPaymentId(`${prefix}${wideId}a`), false);
});

void test("accepts only closed ineligible and historical findings", () => {
  const ineligible = { version: 1, payment_id: paymentId, eligibility: "ineligible", reason: "original_collector_required" };
  assert.deepEqual(paymentReceivedPreviewResponse({ data: ineligible, meta }, paymentId)?.data, ineligible);
  assert.equal(paymentReceivedPreviewResponse({ data: { ...ineligible, preview_id: previewId }, meta }, paymentId), undefined);
  const unresolved = { ...ineligible, reason: "communication_unavailable", communications: {
    receipt: { disposition: "unavailable" }, review_request: { disposition: "eligible" },
  } };
  assert.deepEqual(paymentReceivedPreviewResponse({ data: unresolved, meta }, paymentId)?.data, unresolved);
  assert.equal(paymentReceivedPreviewResponse({ data: { ...unresolved, communications: { ...unresolved.communications,
    review_request: { disposition: "eligible", content_binding: binding } } }, meta }, paymentId), undefined);
  const historical = { version: 1, payment_id: paymentId, eligibility: "already_received" };
  assert.deepEqual(paymentReceivedPreviewResponse({ data: historical, meta }, paymentId)?.data, historical);
});

void test("rejects extra or inherited payment receipt keys before acquiring a token", async () => {
  const getAccessToken = mock.fn(() => Promise.resolve("synthetic-oauth"));
  const request = mock.fn((): Promise<Response> => Promise.reject(new Error("Unexpected request")));
  const client = createCanonicalCrmClient({ origin: "https://tenant.example", request, getAccessToken });
  const status = { preview_id: previewId, idempotency_key: key };
  const inherited = Object.create({ idempotency_key: key }, {
    preview_id: { value: previewId, enumerable: true },
    extra: { value: "unexpected", enumerable: true },
  }) as typeof status;

  const extra = { extra: "unexpected" };
  assert.equal((await client.previewPaymentReceived({ payment_id: paymentId, ...extra })).status, 400);
  assert.equal((await client.executePaymentReceived({ ...approval, ...extra })).status, 400);
  assert.equal((await client.paymentReceivedStatus({ ...status, ...extra })).status, 400);
  assert.equal((await client.paymentReceivedStatus(inherited)).status, 400);
  assert.equal(getAccessToken.mock.callCount(), 0);
  assert.equal(request.mock.callCount(), 0);
});

void test("sends only the fixed OAuth routes and treats an execution timeout as one submission", async (context) => {
  const timeout = context.mock.method(AbortSignal, "timeout", (milliseconds: number) =>
    milliseconds === 30_000 ? AbortSignal.abort(new DOMException("Synthetic deadline elapsed.", "TimeoutError"))
      : new AbortController().signal);
  const transport = mock.fn((url: string, init: RequestInit) => {
    const parsed = new URL(url);
    const mode = parsed.pathname.split("-").pop();
    assert.equal(parsed.origin, "https://tenant.example");
    assert.equal(parsed.pathname, `/api/agent/payments/mark-received-${mode ?? ""}`);
    assert.equal(init.redirect, "error");
    assert.equal(new Headers(init.headers).get("Authorization"), "Bearer synthetic-oauth");
    const query = { preview_id: previewId, idempotency_key: key };
    if (mode === "status") {
      assert.equal(init.method, "GET");
      assert.deepEqual(Object.fromEntries(parsed.searchParams), { api_version: "v1", ...query });
      assert.equal(init.body, undefined);
    } else {
      assert.equal(init.method, "POST");
      assert.deepEqual(Object.fromEntries(parsed.searchParams), { api_version: "v1" });
      if (typeof init.body !== "string") throw new Error("Expected a bounded JSON POST body.");
      assert.deepEqual(JSON.parse(init.body) as unknown, mode === "preview" ? { payment_id: paymentId } : approval);
    }
    if (mode === "execute") {
      const reason: unknown = init.signal?.reason;
      assert.ok(reason instanceof DOMException && reason.name === "TimeoutError");
      return Promise.reject(reason);
    }
    return Promise.resolve(Response.json({ data: mode === "preview" ? preview : outcome, meta }));
  });
  const client = createCanonicalCrmClient({ origin: "https://tenant.example", request: transport, getAccessToken: () => Promise.resolve("synthetic-oauth") });
  assert.equal((await client.previewPaymentReceived({ payment_id: "native-id" })).status, 400);
  assert.equal((await client.previewPaymentReceived({ payment_id: paymentId })).status, 200);
  assert.deepEqual(await client.executePaymentReceived(approval), { status: 503, body: { error: { code: "execution_ambiguous" } } });
  const status = await client.paymentReceivedStatus({ preview_id: previewId, idempotency_key: key });
  assert.equal(status.status, 200);
  assert.ok(status.body && typeof status.body === "object" && "data" in status.body && "meta" in status.body);
  assert.deepEqual(status.body.data, outcome);
  assert.match(JSON.stringify(status.body.meta), /"contract_version":"v1","request_id":"[0-9a-f-]{36}"/u);
  assert.equal(transport.mock.callCount(), 3);
  assert.deepEqual(timeout.mock.calls.map(call => call.arguments), [[15_000], [30_000], [15_000]]);
});

void test("retains safe denials and rejects reflected receipts or unverifiable execution replies", async () => {
  const recorded = (status: number, code: string, requestId: string): Response =>
    Response.json({ error: { code, request_id: requestId } }, { status });
  const token = "synthetic-oauth";
  const responses = [
    recorded(403, "authorization_denied", receipt.slice(0, 20)),
    recorded(403, "authorization_denied", receipt),
    recorded(404, "not_found", token.slice(0, 10)),
    recorded(409, "unknown_error", receipt),
    Response.json({ data: outcome, meta: { ...meta, request_id: receipt } }),
    Response.json({ data: outcome, meta: { ...meta, request_id: receipt.slice(0, 20) } }, { status: 202 }),
  ];
  const request = mock.fn((): Promise<Response> => Promise.reject(new Error("Unexpected request")));
  responses.forEach((response, index) => {
    request.mock.mockImplementationOnce(() => Promise.resolve(response), index);
  });
  const client = createCanonicalCrmClient({ origin: "https://tenant.example", request, getAccessToken: () => Promise.resolve(token) });
  const partialReceipt = await client.executePaymentReceived(approval);
  assert.equal(partialReceipt.status, 403);
  assert.match(JSON.stringify(partialReceipt.body), /authorization_denied/u);
  assert.match(JSON.stringify(partialReceipt.body), /"retryable":false/u);
  assert.ok(!JSON.stringify(partialReceipt.body).includes(receipt.slice(0, 20)));
  const denied = await client.executePaymentReceived(approval);
  assert.equal(denied.status, 403);
  assert.match(JSON.stringify(denied.body), /authorization_denied/u);
  assert.ok(!JSON.stringify(denied.body).includes(receipt));
  const disabled = await client.previewPaymentReceived({ payment_id: paymentId });
  assert.equal(disabled.status, 404);
  assert.match(JSON.stringify(disabled.body), /not_found/u);
  assert.ok(!JSON.stringify(disabled.body).includes(token.slice(0, 10)));
  assert.deepEqual(await client.executePaymentReceived(approval), { status: 503, body: { error: { code: "execution_ambiguous" } } });
  assert.deepEqual(await client.executePaymentReceived(approval), { status: 502, body: { error: { code: "execution_ambiguous" } } });
  const accepted = await client.executePaymentReceived(approval);
  assert.equal(accepted.status, 202);
  assert.ok(accepted.body && typeof accepted.body === "object" && "data" in accepted.body);
  assert.deepEqual(accepted.body.data, outcome);
  assert.ok(!JSON.stringify(accepted.body).includes(receipt.slice(0, 20)));
});
