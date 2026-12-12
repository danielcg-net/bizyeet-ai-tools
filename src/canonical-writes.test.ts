import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createCanonicalCrmClient } from "./canonical-crm-client.js";
import { agentFailure, agentFailureMessage } from "./agent-error.js";

const id = "11111111-1111-4111-8111-111111111111";
const resourceId = `crm1.${"a".repeat(64)}.customers.123`;
const approval = { preview_id: id, approval_receipt: "r".repeat(43), idempotency_key: "22222222-2222-4222-8222-222222222222" };
const proposal = { resource_id: resourceId, changes: { business: "Proposed name" } };
const preview = { preview_id: id, request_hash: "b".repeat(41) + "-_", expires_at: "2099-01-01T00:00:00.000Z", confirmation_class: "reversible_write",
  resource_id: resourceId, proposed_changes: proposal.changes, side_effects: ["Update customer"], warnings: [], idempotency_key_format: "uuid", approval_path: `/dashboard/#/agent-approvals/${id}` };
const envelope = (data: unknown): Readonly<Record<string, unknown>> => ({ data, meta: { contract_version: "v1", request_id: "req_write_abc" } });
const token = (): Promise<string> => Promise.resolve("oauth-access");

await Promise.all([
  { value: undefined, valid: true }, { value: null, valid: true },
  { value: "2026-09-09T12:00:00.123Z", valid: true },
  { value: "2026-09-09T12:00:00+00:00", valid: true },
  ...["not-a-date", "2026-02-30T12:00:00Z", "2026-09-09", "2026-09-09T12:00:00+01:00"].map((value) => ({ value, valid: false })),
].map(({ value, valid }, index) => test(`validates mutation timestamp in execute and recovered status ${String(index)}`, async () => {
  const data = { resource: { id: resourceId, ...(value === undefined ? {} : { updated_at: value }) }, audit_reference: id };
  const request = mock.fn((url: string) => Promise.resolve(Response.json(envelope(url.includes("update-status")
    ? { preview_id: id, state: "succeeded", retry_mutation: false, reconciliation_required: false, outcome: { status: 200, data } }
    : data))));
  const client = createCanonicalCrmClient({ origin: "https://tenant.example", getAccessToken: token, request });
  const execution = await client.executeCustomerUpdate(approval);
  const status = await client.customerUpdateStatus({ preview_id: id, idempotency_key: approval.idempotency_key });
  assert.equal(execution.status, valid ? 200 : 502);
  assert.equal(status.status, valid ? 200 : 502);
  if (!valid) {
    assert.deepEqual(execution.body, { error: { code: "execution_ambiguous" } });
    assert.deepEqual(status.body, { error: { code: "invalid_response" } });
  }
  assert.equal(request.mock.callCount(), 2);
})));

await Promise.all([6, 7, 8].map((version) => test(`write transport preserves UUIDv${String(version)} identifiers`, async () => {
  const uuid = `abcdefab-1234-${String(version)}abc-8def-abcdefabcdef`;
  const request = mock.fn((url: string, init: RequestInit): Promise<Response> => {
    if (url.includes("update-preview")) return Promise.resolve(Response.json(envelope({ ...preview, preview_id: uuid, approval_path: `/dashboard/#/agent-approvals/${uuid}` })));
    if (url.includes("update-status")) {
      assert.equal(new URL(url).searchParams.get("idempotency_key"), uuid);
      return Promise.resolve(Response.json(envelope({ preview_id: uuid, state: "pending", retry_mutation: false, reconciliation_required: false, outcome: null })));
    }
    assert.equal(init.body, JSON.stringify({ ...approval, preview_id: uuid, idempotency_key: uuid }));
    return Promise.resolve(Response.json(envelope({ resource: { id: resourceId }, audit_reference: uuid })));
  });
  const client = createCanonicalCrmClient({ origin: "https://tenant.example", getAccessToken: token, request });
  assert.equal((await client.previewCustomerUpdate(proposal)).status, 200);
  assert.equal((await client.executeCustomerUpdate({ ...approval, preview_id: uuid, idempotency_key: uuid })).status, 200);
  assert.equal((await client.customerUpdateStatus({ preview_id: uuid, idempotency_key: uuid })).status, 200);
  assert.equal(request.mock.callCount(), 3);
})));

await Promise.all([
  { value: "2099-01-01T00:00:00Z", valid: true },
  { value: "2099-01-01T00:00:00.123456Z", valid: true },
  { value: "2099-01-01t00:00:00.123456789123z", valid: true },
  { value: "2099-01-01T00:00:00+00:00", valid: true },
  { value: "2000-02-29T23:59:59.999Z", valid: true },
  ...["1", "2099-01-01", "2099-01-01 00:00:00Z", "2099-01-01T00:00:00", "2099-01-01T00:00:00+01:00", "2099-02-29T00:00:00Z", "2099-02-30T00:00:00Z", "2099-01-01T24:00:00Z", "2099-13-01T00:00:00Z"].map((value) => ({ value, valid: false })),
].map(({ value, valid }, index) => test(`validates UTC preview expiry case ${String(index)}`, async () => {
  const request = mock.fn(() => Promise.resolve(Response.json(envelope({ ...preview, expires_at: value }))));
  const client = createCanonicalCrmClient({ origin: "https://tenant.example", getAccessToken: token, request });
  assert.equal((await client.previewCustomerUpdate(proposal)).status, valid ? 200 : 502);
  assert.equal(request.mock.callCount(), 1);
})));

await test("preview uses one canonical POST and projects only documented response fields", async () => {
  const request = mock.fn((url: string, init: RequestInit): Promise<Response> => {
    assert.equal(url, "https://tenant.example/api/agent/customers/update-preview?api_version=v1");
    assert.equal(init.method, "POST");
    assert.equal(init.redirect, "error");
    assert.equal(init.body, JSON.stringify(proposal));
    assert.equal(new Headers(init.headers).get("Authorization"), "Bearer oauth-access");
    return Promise.resolve(Response.json(envelope({ ...preview, approval_receipt: "must-not-leak" })));
  });
  const client = createCanonicalCrmClient({ origin: "https://tenant.example", getAccessToken: token, request });
  assert.deepEqual(await client.previewCustomerUpdate(proposal), { status: 200, body: envelope(preview) });
  assert.equal(request.mock.callCount(), 1);
});

await test("execution preserves exact receipt and idempotency key without reflecting receipt", async () => {
  const data = { resource: { id: resourceId, business: "Updated" }, audit_reference: id };
  const request = mock.fn((url: string, init: RequestInit): Promise<Response> => {
    assert.equal(url, "https://tenant.example/api/agent/customers/update-execute?api_version=v1");
    assert.equal(init.body, JSON.stringify(approval));
    return Promise.resolve(Response.json(envelope({ ...data, approval_receipt: approval.approval_receipt })));
  });
  const client = createCanonicalCrmClient({ origin: "https://tenant.example", getAccessToken: token, request });
  assert.deepEqual(await client.executeCustomerUpdate(approval), { status: 200, body: envelope(data) });
  assert.equal(request.mock.callCount(), 1);
});

await test("rejects a structurally valid preview for a different customer", async () => {
  const client = createCanonicalCrmClient({ origin: "https://tenant.example", getAccessToken: token,
    request: () => Promise.resolve(Response.json(envelope({ ...preview, resource_id: "other-customer" }))) });
  assert.deepEqual(await client.previewCustomerUpdate(proposal), { status: 502, body: { error: { code: "invalid_response" } } });
});

await Promise.all(["network", "malformed", "private-field", "oversized", "nested"].map((scenario) => test(`execution ${scenario} fails ambiguous without retry`, async () => {
  const request = mock.fn((): Promise<Response> => scenario === "network" ? Promise.reject(new Error(approval.approval_receipt))
    : Promise.resolve(Response.json(scenario === "malformed" ? {}
      : scenario === "oversized" ? envelope({ resource: { id: resourceId, business: "x".repeat(32_768) }, audit_reference: id })
      : scenario === "nested" ? envelope({ resource: { id: resourceId, business: { private: "hidden" } }, audit_reference: id })
      : envelope({ resource: { id: resourceId, email: "private" }, audit_reference: id }))));
  const client = createCanonicalCrmClient({ origin: "https://tenant.example", getAccessToken: token, request });
  const result = await client.executeCustomerUpdate(approval);
  const failure = agentFailure(result.status, result.body, false);
  assert.equal(failure.code, "execution_ambiguous");
  assert.equal(failure.retryable, false);
  assert.match(agentFailureMessage(failure), /Do not retry/u);
  assert.equal(request.mock.callCount(), 1);
  assert.doesNotMatch(JSON.stringify(result), /private|rrrrrrrr/u);
})));

await test("rejects receipt, route, extra-field and byte-bound violations before credentials", async () => {
  const getAccessToken = mock.fn(token);
  const client = createCanonicalCrmClient({ origin: "https://tenant.example", getAccessToken });
  assert.equal((await client.executeCustomerUpdate({ ...approval, approval_receipt: "invalid" })).status, 400);
  assert.equal((await client.previewCustomerUpdate({ ...proposal, resource_id: "../me" })).status, 400);
  assert.equal((await client.previewCustomerUpdate({ ...proposal, changes: { business: "é".repeat(9000) } })).status, 400);
  const extra = { ...approval, tenant_id: "other" };
  assert.equal((await client.executeCustomerUpdate(extra)).status, 400);
  assert.equal(getAccessToken.mock.callCount(), 0);
});

await Promise.all([401, 403, 409, 503].map((status) => test(`never retries execution HTTP ${String(status)}`, async () => {
  const request = mock.fn((): Promise<Response> => Promise.resolve(Response.json({ error: { code: "execution_in_progress" } }, { status })));
  const client = createCanonicalCrmClient({ origin: "https://tenant.example", getAccessToken: token, request });
  assert.equal((await client.executeCustomerUpdate(approval)).status, status);
  assert.equal(request.mock.callCount(), 1);
})));
