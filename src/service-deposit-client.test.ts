import assert from "node:assert/strict";
import { mock, test } from "node:test";

import { executeServiceDeposit, previewServiceDeposit } from "./agent-client.js";
import { isAgentFailure } from "./agent-error.js";
import { createCanonicalCrmClient } from "./canonical-crm-client.js";
import { serviceDepositPreviewResponse, serviceDepositStatusResponse, validServiceDepositTerms } from "./service-deposit-response.js";

const origin = "https://tenant.example";
const service = "sales1.fingerprint.services.service";
const previewId = "b1111111-b111-4111-8111-b11111111111";
const executionKey = "a2222222-a222-4222-8222-a22222222222";
const receipt = "r".repeat(43);
const token = "synthetic-oauth-bearer";
const terms = { deposit_amount: "$25.50 CAD", due_at: "2030-01-01T00:00:00.000Z", due_text: "January 1", memo: "Deposit" };
const proposal = { ...terms, resource_id: service };
const query = { preview_id: previewId.toUpperCase(), idempotency_key: executionKey };
const approval = { ...query, approval_receipt: receipt };
const meta = { contract_version: "v1", request_id: "synthetic-reference", credentials: token };
const changes = { serviceName: "Transfer", depositAmount: "25.50", currency: "CAD", depositDueAt: terms.due_at,
  depositDueText: terms.due_text, depositMemo: terms.memo, notification: "Send a reviewed deposit request." };
const preview = { data: { preview_id: previewId, request_hash: "h".repeat(43), expires_at: "2030-02-01T00:00:00.000Z",
  confirmation_class: "externally_visible_send", operation: "service_deposit_request", resource_id: service, resource_label: "Transfer",
  proposed_changes: { ...changes, recipient: "private@example.invalid" }, side_effects: ["Send one email.", "Create one pending payment."],
  warnings: ["Payment follows provider acceptance."], idempotency_key_format: "uuid", approval_path: `/dashboard/#/agent-approvals/${previewId}` }, meta };
const confirmed = { payment_created: true, notification: { attempted: true, sent: true, reconciliation_required: false }, audit_reference: previewId };
const reconciling = { payment_created: null, notification: { attempted: true, sent: true, reconciliation_required: true }, audit_reference: previewId };
const depositClient = (request: (url: string, init: RequestInit) => Promise<Response>): ReturnType<typeof createCanonicalCrmClient> =>
  createCanonicalCrmClient({ origin, getAccessToken: () => Promise.resolve(token), request });
const status = (state: string, reconciliation_required: boolean, outcome: unknown): unknown =>
  ({ data: { preview_id: previewId, state, retry_mutation: false, reconciliation_required, outcome, approval_receipt: receipt }, meta });

void test("deposit bindings use exact canonical POST bodies and only original identifiers for status", async () => {
  const request = mock.fn((url: string, init: RequestInit) => {
    const target = new URL(url);
    assert.equal(target.origin, origin);
    assert.equal(new Headers(init.headers).get("Authorization"), `Bearer ${token}`);
    assert.equal(new Headers(init.headers).get("Cookie"), null);
    assert.equal(init.redirect, "error");
    if (target.pathname.endsWith("-status")) {
      assert.equal(init.method, "GET");
      assert.equal(init.body ?? null, null);
      assert.deepEqual(Object.fromEntries(target.searchParams), { api_version: "v1", ...query });
      return Promise.resolve(Response.json(status("succeeded", false, { status: 200, data: confirmed })));
    }
    assert.equal(init.method, "POST");
    assert.deepEqual(Object.fromEntries(target.searchParams), { api_version: "v1" });
    if (typeof init.body !== "string") throw new Error("Expected JSON body");
    const isPreview = target.pathname.endsWith("-preview");
    assert.equal(target.pathname, `/api/agent/services/deposit-${isPreview ? "preview" : "execute"}`);
    assert.deepEqual(JSON.parse(init.body) as unknown, isPreview ? proposal : approval);
    return Promise.resolve(Response.json(isPreview ? preview : { data: { ...confirmed, approval_receipt: receipt }, meta }));
  });
  const client = depositClient(request);
  const prepared = await client.previewServiceDeposit(proposal);
  const applied = await client.executeServiceDeposit(approval);
  const reconciled = await client.serviceDepositStatus(query);
  assert.deepEqual([prepared.status, applied.status, reconciled.status], [200, 200, 200]);
  assert.deepEqual((prepared.body as { data: { proposed_changes: unknown } }).data.proposed_changes, changes);
  assert.deepEqual((applied.body as { data: unknown }).data, confirmed);
  assert.doesNotMatch(JSON.stringify([prepared, applied, reconciled]), /private@example|synthetic-oauth|rrrrrrrr/u);
  assert.equal(request.mock.callCount(), 3);
});

void test("deposit input and preview preserve exact cents and authoritative CAD", () => {
  assert.equal(validServiceDepositTerms({ ...terms, deposit_amount: "90071992547409.91" }), true);
  ["0", "25.50 USD", "25.500", "90071992547409.92", "2.55e1", "25,50"].forEach((deposit_amount) => {
    assert.equal(validServiceDepositTerms({ ...terms, deposit_amount }), false);
  });
  assert.equal(validServiceDepositTerms({ ...terms, memo: "x".repeat(501) }), false);
  assert.equal(validServiceDepositTerms({ ...terms, recipient: "other@example.invalid" }), false);
  assert.equal(validServiceDepositTerms({ ...terms, due_at: "invalid date" }), false);
  [{ currency: undefined }, { currency: "USD" }, { depositAmount: "25.51" }, { depositAmount: "25.500" },
    { depositDueAt: "2030-01-02T00:00:00.000Z" }, { depositMemo: "unreviewed" }, { serviceName: "other service" }].forEach((altered) => {
    assert.equal(serviceDepositPreviewResponse({ ...preview, data: { ...preview.data, proposed_changes: { ...changes, ...altered } } }, proposal), undefined);
  });
});

void test("deposit journals preserve both forms of ambiguity and unknown payment facts", async () => {
  const outcomes = [
    ["pending", false, null], ["unknown", true, null], ["succeeded", false, { status: 200, data: confirmed }],
    ["ambiguous", true, { status: 202, data: reconciling }], ["ambiguous", true, { status: 503, error: { code: "execution_ambiguous" } }],
    ["failed", false, { status: 502, error: { code: "external_delivery_failed" } }], ["failed", false, { status: 503, error: { code: "payment_provider_unavailable" } }],
  ] as const;
  outcomes.forEach(([state, reconciliation, outcome]) => {
    const projected = serviceDepositStatusResponse(status(state, reconciliation, outcome), query.preview_id);
    assert.ok(projected);
    assert.doesNotMatch(JSON.stringify(projected), /rrrrrrrr|synthetic-oauth/u);
  });
  assert.equal(serviceDepositStatusResponse(status("ambiguous", false, { status: 202, data: reconciling }), previewId), undefined);
  const body = { data: { ...reconciling, notification: { ...reconciling.notification, diagnostics: receipt } }, meta: { ...meta, request_id: receipt } };
  const applied = await depositClient(() => Promise.resolve(Response.json(body, { status: 202 }))).executeServiceDeposit(approval);
  assert.equal(applied.status, 202);
  assert.deepEqual((applied.body as { data: unknown }).data, reconciling);
  assert.doesNotMatch(JSON.stringify(applied.body), /rrrrrrrr|synthetic-oauth/u);
});

void test("deposit executes once and preserves definitive and ambiguous failures", async () => {
  const failures = [
    [403, "authorization_denied", "authorization_denied"], [409, "approval_required", "approval_required"],
    [502, "external_delivery_failed", "external_delivery_failed"], [503, "payment_provider_unavailable", "provider_unavailable"],
    [503, "internal_error", "execution_ambiguous"], [502, "unknown-provider-code", "execution_ambiguous"],
  ] as const;
  await failures.reduce(async (previous, [statusCode, upstreamCode, expected]) => {
    await previous;
    const request = mock.fn(() => Promise.resolve(Response.json({ error: { code: upstreamCode, request_id: receipt,
      message: token, retryable: true, details: { approval_receipt: receipt } } }, { status: statusCode })));
    const response = await depositClient(request).executeServiceDeposit(approval);
    const error = (response.body as { error: { code: string; retryable: boolean } }).error;
    assert.equal(error.code, expected);
    assert.equal(error.retryable, false);
    assert.equal(request.mock.callCount(), 1);
    assert.doesNotMatch(JSON.stringify(response.body), /rrrrrrrr|synthetic-oauth/u);
  }, Promise.resolve());
  const transport = mock.fn(() => Promise.reject(new Error("socket ended prematurely")));
  assert.deepEqual((await depositClient(transport).executeServiceDeposit(approval)).body, { error: { code: "execution_ambiguous" } });
  assert.equal(transport.mock.callCount(), 1);
});

void test("both deposit POSTs avoid repeating after an authorization challenge", async () => {
  const fetcher = mock.fn(() => Promise.resolve(Response.json({ error: { code: "authentication_required" } }, { status: 401 })));
  const metadata = mock.fn(() => Promise.reject(new Error("Unexpected OAuth refresh")));
  const profile = { issuer: origin, clientId: "synthetic-client" };
  const session = { profile, credentials: { profile, accessToken: token, expiresAt: "2099-01-01T00:00:00.000Z",
    refreshToken: "synthetic-refresh", scope: "payments.write mail.send" }, fetcher, metadata, now: (): number => 0,
  persistCredentials: (): Promise<void> => Promise.resolve() };
  const authenticationRequired = (error: unknown): boolean =>
    error instanceof Error && isAgentFailure(error.cause) && error.cause.code === "authentication_required";
  await assert.rejects(previewServiceDeposit({ ...session, proposal }), authenticationRequired);
  await assert.rejects(executeServiceDeposit({ ...session, approval }), authenticationRequired);
  assert.equal(fetcher.mock.callCount(), 2);
  assert.equal(metadata.mock.callCount(), 0);
});
