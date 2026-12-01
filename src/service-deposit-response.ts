import { canonicalErrorCode, correlationReference, recordedFailureCode } from "./agent-error.js";
import { validResourceId } from "./resource-id.js";
import { isUuid } from "./uuid.js";

export type ServiceDepositTerms = Readonly<{ deposit_amount: string; due_at: string; due_text: string; memo: string }>;
export type ServiceDepositPreview = ServiceDepositTerms & Readonly<{ resource_id: string }>;
type ObjectRecord = Readonly<Record<string, unknown>>;
type DepositState = "pending" | "unknown" | "succeeded" | "failed" | "ambiguous";

const termFields = Object.freeze(["deposit_amount", "due_at", "due_text", "memo"]);
const record = (value: unknown): value is ObjectRecord => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown, limit: number): value is string => typeof value === "string" && value.trim().length > 0
  && value.trim().length <= limit && !/\p{Cs}/u.test(value) && !value.includes("\u0000");
const timestamp = (value: unknown): value is string => typeof value === "string"
  && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/u.test(value) && Number.isFinite(Date.parse(value));
const descriptions = (value: unknown, minimum: number): value is readonly string[] => Array.isArray(value)
  && value.length >= minimum && value.length <= 8 && value.every((entry: unknown) => text(entry, 512));
const matchingUuid = (value: unknown, expected: string): value is string =>
  isUuid(value) && value.toLowerCase() === expected.toLowerCase();

// The verified deposit contract supplies CAD itself. Compare integer cents,
// including inputs with the supported CAD adornments, without rounding.
const minorAmount = (value: unknown, normalize: boolean): bigint | undefined => {
  if (!text(value, 128)) return undefined;
  const decimal = normalize ? value.trim().replace(/^\$/u, "").replace(/\s*CAD$/iu, "") : value;
  const parts = /^(\d+)(?:\.(\d{1,2}))?$/u.exec(decimal);
  const whole = parts?.[1];
  if (whole === undefined) return undefined;
  const amount = BigInt(whole) * 100n + BigInt((parts?.[2] ?? "").padEnd(2, "0"));
  return amount > 0n && amount <= BigInt(Number.MAX_SAFE_INTEGER) ? amount : undefined;
};

const validTerms = (value: ObjectRecord): value is ServiceDepositTerms =>
  termFields.every((key) => Object.hasOwn(value, key)) && minorAmount(value.deposit_amount, true) !== undefined
    && text(value.due_at, 128) && Number.isFinite(Date.parse(value.due_at))
    && text(value.due_text, 140) && text(value.memo, 500);

/** Accept only the four financial terms from the preview input pipe. */
export const validServiceDepositTerms = (value: unknown): value is ServiceDepositTerms =>
  record(value) && Object.keys(value).length === termFields.length && validTerms(value);

/** Bind an exact valid deposit proposal to one opaque service identifier. */
export const validServiceDepositPreview = (value: unknown): value is ServiceDepositPreview =>
  record(value) && Object.keys(value).length === termFields.length + 1
    && Object.hasOwn(value, "resource_id") && validResourceId(value.resource_id) && validTerms(value);

/** Retain printable request references without reflecting a receipt-shaped value. */
export const serviceDepositRequestReference = (value: unknown): string =>
  correlationReference(typeof value === "string" && !/[A-Za-z0-9_-]{43}/u.test(value) ? value : undefined);

const metadata = (value: unknown): ObjectRecord | undefined => record(value) && value.contract_version === "v1"
  ? { contract_version: "v1", request_id: serviceDepositRequestReference(value.request_id) } : undefined;

/** Project exactly the authoritative preview bound to the requested terms and service. */
export const serviceDepositPreviewResponse = (body: unknown, proposal: ServiceDepositPreview): ObjectRecord | undefined => {
  if (!record(body) || !record(body.data)) return undefined;
  const meta = metadata(body.meta);
  const data = body.data;
  const changes = data.proposed_changes;
  const amount = record(changes) ? minorAmount(changes.depositAmount, false) : undefined;
  if (!meta || !isUuid(data.preview_id) || typeof data.request_hash !== "string" || !/^[A-Za-z0-9_-]{43}$/u.test(data.request_hash)
    || !timestamp(data.expires_at) || data.confirmation_class !== "externally_visible_send" || data.operation !== "service_deposit_request"
    || data.resource_id !== proposal.resource_id || !text(data.resource_label, 512)
    || !record(changes) || changes.serviceName !== data.resource_label
    || changes.currency !== "CAD" || amount === undefined || amount !== minorAmount(proposal.deposit_amount, true)
    || changes.depositDueAt !== proposal.due_at.trim() || changes.depositDueText !== proposal.due_text.trim()
    || changes.depositMemo !== proposal.memo.trim() || !text(changes.notification, 512)
    || !descriptions(data.side_effects, 2) || !descriptions(data.warnings, 1)
    || data.idempotency_key_format !== "uuid" || data.approval_path !== `/dashboard/#/agent-approvals/${data.preview_id}`) return undefined;
  return { data: { preview_id: data.preview_id, request_hash: data.request_hash, expires_at: data.expires_at,
    confirmation_class: data.confirmation_class, operation: data.operation, resource_id: data.resource_id, resource_label: data.resource_label,
    proposed_changes: { serviceName: changes.serviceName, depositAmount: changes.depositAmount, currency: changes.currency,
      depositDueAt: changes.depositDueAt, depositDueText: changes.depositDueText, depositMemo: changes.depositMemo, notification: changes.notification },
    side_effects: data.side_effects, warnings: data.warnings, idempotency_key_format: data.idempotency_key_format,
    approval_path: data.approval_path }, meta };
};

const knownFact = (value: unknown): value is boolean | null => typeof value === "boolean" || value === null;
const executionData = (data: unknown, previewId: string, status: number): ObjectRecord | undefined => {
  if (!record(data) || !matchingUuid(data.audit_reference, previewId) || !record(data.notification)) return undefined;
  const notification = data.notification;
  if (status !== 200 && status !== 202 || notification.attempted !== true || notification.reconciliation_required !== (status === 202)
    || !knownFact(data.payment_created) || !knownFact(notification.sent)
    || (status === 200 && (data.payment_created !== true || notification.sent !== true))) return undefined;
  return { payment_created: data.payment_created, notification: { attempted: true, sent: notification.sent,
    reconciliation_required: notification.reconciliation_required }, audit_reference: data.audit_reference };
};

/** Project confirmed execution facts, including accepted outcomes needing reconciliation. */
export const serviceDepositExecutionResponse = (body: unknown, previewId: string, status: number): ObjectRecord | undefined => {
  if (!record(body)) return undefined;
  const meta = metadata(body.meta);
  const data = executionData(body.data, previewId, status);
  return meta && data ? { data, meta } : undefined;
};

const terminalDepositFailures = new Set(["external_delivery_failed", "provider_unavailable", "crm_disabled",
  "customer_provider_not_configured"]);
const validState = (value: unknown): value is DepositState =>
  value === "pending" || value === "unknown" || value === "succeeded" || value === "failed" || value === "ambiguous";

const statusOutcome = (value: unknown, state: DepositState, previewId: string): ObjectRecord | null | undefined => {
  if (state === "pending" || state === "unknown") return value === null ? null : undefined;
  if (!record(value) || typeof value.status !== "number") return undefined;
  if ((state === "succeeded" && value.status === 200) || (state === "ambiguous" && value.status === 202)) {
    const data = executionData(value.data, previewId, value.status);
    return data ? { status: value.status, data } : undefined;
  }
  if (!record(value.error) || !Number.isInteger(value.status) || value.status < 400 || value.status > 599) return undefined;
  const code = canonicalErrorCode(value.error.code);
  if (state === "ambiguous") return code === "execution_ambiguous" && value.status === 503
    ? { status: value.status, error: { code } } : undefined;
  if (state !== "failed" || code === undefined || (!terminalDepositFailures.has(code) && recordedFailureCode(value.error.code) === undefined)) return undefined;
  return { status: value.status, error: { code } };
};

/** Reconcile only the journal entry for the caller's exact preview. */
export const serviceDepositStatusResponse = (body: unknown, previewId: string): ObjectRecord | undefined => {
  if (!record(body) || !record(body.data)) return undefined;
  const meta = metadata(body.meta);
  const data = body.data;
  if (!meta || !matchingUuid(data.preview_id, previewId) || data.retry_mutation !== false || !validState(data.state)
    || data.reconciliation_required !== (data.state === "unknown" || data.state === "ambiguous")) return undefined;
  const outcome = statusOutcome(data.outcome, data.state, previewId);
  return outcome === undefined ? undefined : { data: { preview_id: data.preview_id, state: data.state, retry_mutation: false,
    reconciliation_required: data.reconciliation_required, outcome }, meta };
};

/** Retain known deposit failures and keep unrecognized execute outcomes uncertain. */
export const serviceDepositFailureCode = (value: unknown, executing: boolean): string => {
  const code = canonicalErrorCode(value);
  if (!executing) return code ?? "internal_error";
  const known = code && (terminalDepositFailures.has(code) || code === "execution_ambiguous" || code === "execution_in_progress"
    || code === "authorization_required" || (code !== "internal_error" && recordedFailureCode(value) !== undefined));
  return known ? code : "execution_ambiguous";
};
