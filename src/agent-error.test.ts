import assert from "node:assert/strict";
import { test } from "node:test";
import { agentFailure, agentFailureExitCode, agentFailureMessage, correlationReference, isAgentFailure, recordedFailureCode, type AgentFailure } from "./agent-error.js";

const normalizedFailure = (status: number, body: unknown): AgentFailure => agentFailure(status, body, false);

await Promise.all([
  ["payment_operation_unsupported", "unsupported_operation", 2],
  ["payment_provider_unsupported", "unsupported_operation", 2],
  ["payment_provider_unavailable", "provider_unavailable", 1],
  ["payment_provider_invalid_response", "invalid_response", 1],
  ["catalog_provider_unavailable", "provider_unavailable", 1],
  ["catalog_provider_invalid_response", "invalid_response", 1],
  ["provider_configuration_changed", "conflict", 6],
].map(([wire, code, exit]) => test(`normalizes canonical read failure ${String(wire)}`, () => {
  const failure = normalizedFailure(503, { error: { code: wire, retryable: false, message: "private-provider-message" } });
  assert.equal(failure.code, code);
  assert.equal(agentFailureExitCode(failure), exit);
  assert.equal(isAgentFailure(failure), true);
  assert.equal(recordedFailureCode(wire), undefined);
  assert.doesNotMatch(JSON.stringify(failure) + agentFailureMessage(failure), /private-provider-message/u);
})));

await Promise.all(["__proto__", "constructor", "toString"].map((code) => test(`error aliases reject inherited property ${code}`, () => {
  assert.equal(normalizedFailure(503, { error: { code } }).code, "internal_error");
})));

await Promise.all([undefined, false, true].map((retryable) => test(`catalog capacity is actionable without blind retries: ${String(retryable)}`, () => {
  const failure = normalizedFailure(503, { error: { code: "catalog_provider_limit_exceeded", retryable,
    message: "private-provider-detail", details: { token: "private-token" } } });
  assert.equal(failure.code, "catalog_provider_limit_exceeded");
  assert.equal(failure.retryable, false);
  assert.equal(isAgentFailure(failure), true);
  assert.equal(agentFailureExitCode(failure), 1);
  assert.match(agentFailureMessage(failure), /bounded read capacity/u);
  assert.doesNotMatch(JSON.stringify(failure) + agentFailureMessage(failure), /private-provider-detail|private-token/u);
  assert.equal(recordedFailureCode(failure.code), undefined);
})));

await Promise.all([undefined, false, true].map((retryable) => test(`customer configuration failure is actionable and never auto-retryable: ${String(retryable)}`, () => {
  const failure = normalizedFailure(503, { error: { code: "customer_provider_not_configured", retryable,
    message: "secret-provider-config", details: { token: "secret-token" } } });
  assert.equal(failure.code, "customer_provider_not_configured");
  assert.equal(failure.retryable, false);
  assert.equal(isAgentFailure(failure), true);
  assert.equal(agentFailureExitCode(failure), 1);
  assert.match(agentFailureMessage(failure), /tenant administrator.*customer provider/u);
  assert.doesNotMatch(JSON.stringify(failure) + agentFailureMessage(failure), /secret-provider-config|secret-token/u);
  assert.equal(recordedFailureCode(failure.code), undefined);
})));

await Promise.all([undefined, false, true].map((retryable) => test(`disabled CRM is actionable and non-retryable: ${String(retryable)}`, () => {
  const failure = normalizedFailure(503, { error: { code: "crm_disabled", retryable,
    request_id: "synthetic-disabled-crm", message: "private-provider-detail", details: { token: "private-token" } } });
  assert.deepEqual(failure, { kind: "agent_failure", code: "crm_disabled", status: 503,
    requestId: "synthetic-disabled-crm", retryable: false });
  assert.equal(isAgentFailure(failure), true);
  assert.equal(agentFailureExitCode(failure), 1);
  assert.match(agentFailureMessage(failure), /CRM is disabled.*tenant administrator/u);
  assert.doesNotMatch(JSON.stringify(failure) + agentFailureMessage(failure), /private-provider-detail|private-token/u);
  assert.equal(recordedFailureCode(failure.code), undefined);
})));

await Promise.all(["execution_ambiguous", "execution_in_progress"].map((code) => test(`quote acceptance ${code} names read-only reconciliation`, () => {
  const failure = normalizedFailure(503, { error: { code, retryable: false, message: "private-provider-detail" } });
  assert.match(agentFailureMessage(failure), /quotes accept status for an acceptance/u);
  assert.match(agentFailureMessage(failure), /quotes decline status for a decline/u);
  assert.match(agentFailureMessage(failure), /services create status for a new service/u);
  assert.match(agentFailureMessage(failure), /services update status for a revised service/u);
  assert.match(agentFailureMessage(failure), /original preview ID and idempotency key/u);
  assert.match(agentFailureMessage(failure), /Do not retry/u);
  assert.doesNotMatch(agentFailureMessage(failure), /private-provider-detail/u);
})));

await Promise.all(["req_abc", "opaque:request-1", "x".repeat(128), "référence:😀"].map((id) => test(`preserves opaque correlation ${id.slice(0, 20)}`, () => {
  assert.equal(normalizedFailure(400, { error: { code: "invalid_request", request_id: id } }).requestId, id);
})));
await Promise.all([undefined, null, 3, "", "x".repeat(129), "Bearer secret", "id\n", "id\u007f", "id\u009b", "id\u0085", "id\u00a0", "id\u2028", "id\u2029", "id\u202e", "id\u200b", "id\ud800"].map((id, index) => test(`replaces unsafe correlation case ${String(index)}`, () => {
  assert.match(correlationReference(id), /^[a-f0-9-]{36}$/u);
})));

await Promise.all([
  { code: "authorization_required", status: 401, exit: 3 },
  { code: "authorization_denied", status: 403, exit: 4 },
  { code: "approval_required", status: 409, exit: 5 },
  { code: "preview_expired", status: 409, exit: 5 },
  { code: "idempotency_conflict", status: 409, exit: 5 },
  { code: "conflict", status: 409, exit: 6 },
  { code: "not_found", status: 404, exit: 6 },
  { code: "invalid_cursor", status: 400, exit: 2 },
  { code: "unsupported_operation", status: 422, exit: 2 },
  { code: "provider_unavailable", status: 503, exit: 7 },
  { code: "rate_limited", status: 429, exit: 7 },
  { code: "internal_error", status: 500, exit: 1, retryable: false },
].map(({ code, status, exit, retryable }) => test(`maps ${code} to exit ${String(exit)}`, () => {
  const failure = normalizedFailure(status, { error: { code, ...(retryable === undefined ? {} : { retryable }) } });
  assert.equal(agentFailureExitCode(failure), exit);
})));

await test("preserves safe correlation metadata but never untrusted messages or details", () => {
  const requestId = "12345678-1234-1234-1234-123456789abc";
  const failure = normalizedFailure(400, { error: { code: "invalid_cursor", request_id: requestId, retryable: false,
    message: "Bearer secret-access", details: { refresh_token: "secret-refresh" } } });
  assert.equal(failure.requestId, requestId);
  assert.equal(failure.retryable, false);
  assert.match(agentFailureMessage(failure), /fresh list/u);
  assert.doesNotMatch(JSON.stringify(failure), /secret-access|secret-refresh/u);
  const unknown = normalizedFailure(500, { error: { code: "secret-code", request_id: "secret-id\n" } });
  assert.equal(unknown.code, "internal_error");
  assert.notEqual(unknown.requestId, "secret-id\n");
});

await test("preserves only a bounded positive whole-second delay from a retryable rate-limit response", () => {
  const rateLimit = (hint: unknown): AgentFailure => agentFailure(429, { error: {
    code: "rate_limited", retryable: true, request_id: "synthetic-rate", details: {
      retry_after_seconds: hint, provider: "synthetic-private-detail",
    },
  } }, true);
  assert.deepEqual(rateLimit(7), { kind: "agent_failure", code: "rate_limited", status: 429,
    requestId: "synthetic-rate", retryable: true, retryAfterSeconds: 7 });
  assert.equal(rateLimit(3_600).retryAfterSeconds, 3_600);
  assert.equal(Object.hasOwn(rateLimit(3_601), "retryAfterSeconds"), false);
  assert.equal(Object.hasOwn(agentFailure(429, { error: { code: "rate_limited", retryable: true } }, false), "retryAfterSeconds"), false);
  [undefined, null, "7", 0, -1, 0.5, Number.MAX_SAFE_INTEGER + 1, Number.POSITIVE_INFINITY, [7], { seconds: 7 }]
    .forEach((hint) => { assert.equal(Object.hasOwn(rateLimit(hint), "retryAfterSeconds"), false); });
});

await test("rejects inherited retry hints at the internal failure boundary", () => {
  const inherited = Object.assign(Object.create({ retryAfterSeconds: 7 }) as object, {
    kind: "agent_failure", code: "rate_limited", status: 429, requestId: "synthetic-rate", retryable: true,
  });
  assert.equal(isAgentFailure(inherited), false);
});

await test("ignores inherited retry details from an untrusted response object", () => {
  const error = Object.assign(Object.create({ details: { retry_after_seconds: 7 } }) as object, {
    code: "rate_limited", retryable: true, request_id: "synthetic-rate",
  });
  const failure = agentFailure(429, { error }, true);
  assert.equal(Object.hasOwn(failure, "retryAfterSeconds"), false);
});

await test("omits the delay outside the structured retryable 429 contract", () => {
  [
    { status: 503, code: "request_unavailable", retryable: true },
    { status: 503, code: "rate_limited", retryable: true },
    { status: 429, code: "request_unavailable", retryable: true },
    { status: 429, code: "rate_limited", retryable: false },
  ].forEach(({ status, code, retryable }) => {
    const failure = agentFailure(status, { error: { code, retryable, details: { retry_after_seconds: 7 } } }, true);
    assert.equal(Object.hasOwn(failure, "retryAfterSeconds"), false);
    assert.equal(isAgentFailure({ ...failure, retryAfterSeconds: 7 }), false);
  });
});
