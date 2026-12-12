export type AgentFailure = Readonly<{
  kind: "agent_failure";
  code: string;
  status: number;
  requestId: string;
  retryable: boolean;
  retryAfterSeconds?: number;
}>;

const codes = new Set([
  "authentication_required", "authorization_required", "authorization_denied", "invalid_request",
  "not_found", "conflict", "idempotency_conflict", "preview_expired", "approval_required",
  "invalid_cursor", "rate_limited", "internal_error", "provider_unavailable", "request_unavailable",
  "invalid_response", "unsupported_operation", "execution_ambiguous", "execution_in_progress", "customer_provider_not_configured", "catalog_provider_limit_exceeded",
  "crm_disabled", "cursor_stale", "export_unavailable", "external_delivery_failed",
]);
const aliases: Readonly<Record<string, string>> = Object.freeze({
  crm_operation_unsupported: "unsupported_operation",
  payment_operation_unsupported: "unsupported_operation",
  payment_provider_unsupported: "unsupported_operation",
  payment_provider_unavailable: "provider_unavailable",
  payment_provider_invalid_response: "invalid_response",
  catalog_provider_unavailable: "provider_unavailable",
  catalog_provider_invalid_response: "invalid_response",
  provider_configuration_changed: "conflict",
});
/** Normalize documented domain errors without interpreting provider routing. */
export const canonicalErrorCode = (value: unknown): string | undefined =>
  typeof value === "string" ? Object.hasOwn(aliases, value) ? aliases[value] : codes.has(value) ? value : undefined : undefined;

const recordedFailureCodes = new Set([
  "authentication_required", "authorization_denied", "invalid_request", "not_found", "conflict",
  "idempotency_conflict", "preview_expired", "approval_required", "invalid_cursor", "rate_limited",
  "internal_error", "unsupported_operation",
]);
/** Recorded server outcomes exclude client transport and response-validation failures. */
export const recordedFailureCode = (value: unknown): string | undefined => {
  // Read-domain aliases must not widen the existing customer write journal.
  const code = value === "crm_operation_unsupported" ? "unsupported_operation"
    : typeof value === "string" && codes.has(value) ? value : undefined;
  return code !== undefined && recordedFailureCodes.has(code) ? code : undefined;
};
const record = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Preserve bounded printable correlation references without requiring UUID syntax. */
export const correlationReference = (value: unknown): string =>
  typeof value === "string" && value.length >= 1 && value.length <= 128
    && !/[\p{Cc}\p{Cf}\p{Cs}\p{Z}]/u.test(value)
    ? value : crypto.randomUUID();

const positiveSafeInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 3_600;

/** Normalizes machine semantics and allowlists the structured rate-limit delay. */
export const agentFailure = (status: number, body: unknown, readOnly: boolean): AgentFailure => {
  const error = record(body) && record(body.error) ? body.error : {};
  const code = canonicalErrorCode(error.code) ?? "internal_error";
  const requestId = correlationReference(error.request_id);
  const retryable = ["execution_ambiguous", "execution_in_progress", "customer_provider_not_configured", "catalog_provider_limit_exceeded", "crm_disabled", "external_delivery_failed"].includes(code) ? false
    : typeof error.retryable === "boolean" ? error.retryable : status === 429 || status >= 500;
  const details = readOnly && status === 429 && code === "rate_limited" && retryable && Object.hasOwn(error, "details")
    ? error.details : undefined;
  const retryAfterSeconds = record(details) ? details.retry_after_seconds : undefined;
  return Object.freeze({ kind: "agent_failure", code, status, requestId, retryable,
    ...(positiveSafeInteger(retryAfterSeconds) ? { retryAfterSeconds } : {}) });
};

/** Recognizes only the typed internal failure boundary. */
export const isAgentFailure = (value: unknown): value is AgentFailure => record(value) && value.kind === "agent_failure"
  && typeof value.code === "string" && codes.has(value.code) && typeof value.status === "number"
  && typeof value.requestId === "string" && typeof value.retryable === "boolean"
  && (value.retryAfterSeconds === undefined ? !("retryAfterSeconds" in value)
    : Object.hasOwn(value, "retryAfterSeconds") && value.status === 429 && value.code === "rate_limited"
      && value.retryable && positiveSafeInteger(value.retryAfterSeconds));

/** Maps the common API contract to stable CLI exit codes. */
export const agentFailureExitCode = (failure: AgentFailure): number => {
  if (["authentication_required", "authorization_required"].includes(failure.code) || failure.status === 401) return 3;
  if (failure.code === "authorization_denied" || failure.status === 403) return 4;
  if (["approval_required", "preview_expired", "idempotency_conflict"].includes(failure.code)) return 5;
  if (["not_found", "conflict", "cursor_stale", "export_unavailable"].includes(failure.code)) return 6;
  if (["invalid_request", "invalid_cursor", "unsupported_operation"].includes(failure.code)) return 2;
  return failure.retryable ? 7 : 1;
};

/** Emits local safe recovery copy; never repeats an upstream error payload. */
export const agentFailureMessage = (failure: AgentFailure): string => {
  if (failure.code === "catalog_provider_limit_exceeded") return "The catalog exceeds the server's bounded read capacity. Ask your tenant administrator for help; changing the page size or signing in again will not fix this limit.";
  if (failure.code === "crm_disabled") return "CRM is disabled for this tenant. Ask your tenant administrator to review the CRM provider setting.";
  if (failure.code === "customer_provider_not_configured") return "Ask your tenant administrator to configure the customer provider in BizYeet settings, then retry. Signing in again will not fix provider configuration.";
  if (["execution_ambiguous", "execution_in_progress"].includes(failure.code)) return "Read the outcome with the matching resource's status command: customers create status for a customer, leads create status for a lead, leads update status for a lead, customers update status for a customer, quotes create status for a created quote, quotes update status for a revised quote, quotes accept status for an acceptance, quotes decline status for a decline, services create status for a new service, services update status for a revised service, services deposit status for a deposit request, payments mark-received status for a payment receipt, expenses create status for a new expense, or expenses update status for an edited expense. Use the original preview ID and idempotency key. Do not retry with a new idempotency key or create a replacement write.";
  if (agentFailureExitCode(failure) === 3) return "Run auth login to reconnect this profile.";
  if (failure.code === "invalid_cursor") return "Start a fresh list request without the expired or incompatible cursor.";
  if (failure.code === "cursor_stale") return "The report changed after the previous page. Start a fresh report without the stale cursor.";
  if (failure.code === "export_unavailable") return "A complete export is unavailable for this report. Use the paginated read, or narrow the dates when the result exceeds the export limit.";
  if (failure.code === "authorization_denied") return "You do not have permission for this operation.";
  if (failure.code === "unsupported_operation") return "This operation is not supported by the configured service.";
  if (failure.code === "external_delivery_failed") return "The service could not send the deposit request.";
  return failure.retryable ? "The service is temporarily unavailable. Retry later." : "The service could not complete this request.";
};
