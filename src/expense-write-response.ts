import { canonicalErrorCode, recordedFailureCode } from "./agent-error.js";
import { expenseDatePattern } from "./expense-contract.js";
import { expenseResponse } from "./expense-response.js";
import { validResourceId } from "./resource-id.js";
import { isUuid } from "./uuid.js";

export type ExpenseWriteOperation = "create" | "update";
export type ExpenseWriteFields = Readonly<Record<string, string | null>>;
export type ExpenseWriteInvocation = Readonly<{ operation: ExpenseWriteOperation }> & (
  | Readonly<{ phase: "preview"; input: Readonly<{ record: ExpenseWriteFields }> | Readonly<{ resource_id: string; changes: ExpenseWriteFields }> }>
  | Readonly<{ phase: "execute"; input: Readonly<{ preview_id: string; idempotency_key: string; approval_receipt: string }> }>
  | Readonly<{ phase: "status"; input: Readonly<{ preview_id: string; idempotency_key: string }> }>
);

const fields = Object.freeze(["name", "category", "vendor", "amount", "currency", "incurred_on", "paid_on", "status"]);
const required = Object.freeze(["name", "category", "amount", "currency", "incurred_on"]);
const reportFields = Object.freeze(["incurred_on", "currency", "category", "amount"]);
const nonblank = (value: string): boolean => value.trim().length > 0;
const amount = (value: string): boolean => {
  const match = /^(\d{1,14})(?:\.(\d{1,2}))?$/u.exec(value);
  return match !== null && BigInt(match[1] ?? "0") * 100n + BigInt((match[2] ?? "").padEnd(2, "0")) <= BigInt(Number.MAX_SAFE_INTEGER);
};
const date = (value: string): boolean => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return new RegExp(expenseDatePattern, "u").test(value) && !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
};
const record = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const exact = (value: unknown, keys: readonly string[]): value is Readonly<Record<string, unknown>> =>
  record(value) && Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
const valueAllowed = (field: string, value: unknown): boolean => {
  if (!fields.includes(field)) return false;
  if (value === null) return field === "vendor" || field === "paid_on";
  if (typeof value !== "string" || value.length > 160 || value.trim() !== value) return false;
  if (field === "amount") return amount(value);
  if (field === "currency") return /^[A-Z]{3}$/u.test(value);
  if (field === "incurred_on") return date(value);
  if (field === "paid_on") return value === "" || date(value);
  if (field === "status") return ["due", "paid", "skipped"].includes(value);
  return field === "vendor" || nonblank(value);
};

/** Validate closed, bounded expense inputs before credential acquisition or dispatch. */
export const validExpenseWriteFields = (value: unknown, operation: ExpenseWriteOperation): value is ExpenseWriteFields =>
  record(value) && Object.keys(value).length > 0 && Object.entries(value).every(([field, item]) => valueAllowed(field, item))
  && (operation === "update" || required.every((field) => Object.hasOwn(value, field)));

/** Reject unexpected operation names and inputs before constructing a route. */
export const validExpenseWriteInvocation = (value: unknown): value is ExpenseWriteInvocation => {
  if (!record(value) || !exact(value, ["operation", "phase", "input"])
    || (value.operation !== "create" && value.operation !== "update")) return false;
  const input = value.input;
  if (value.phase === "preview") return value.operation === "create"
    ? exact(input, ["record"]) && validExpenseWriteFields(input.record, "create")
    : exact(input, ["resource_id", "changes"]) && validResourceId(input.resource_id)
      && validExpenseWriteFields(input.changes, "update");
  if (value.phase !== "execute" && value.phase !== "status") return false;
  const keys = value.phase === "execute" ? ["preview_id", "idempotency_key", "approval_receipt"] : ["preview_id", "idempotency_key"];
  return exact(input, keys)
    && isUuid(input.preview_id) && isUuid(input.idempotency_key)
    && (value.phase === "status" || (typeof input.approval_receipt === "string" && /^[A-Za-z0-9_-]{43}$/u.test(input.approval_receipt)));
};

const metadata = (body: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> | undefined =>
  record(body.meta) && body.meta.contract_version === "v1"
    ? { contract_version: "v1", request_id: crypto.randomUUID() } : undefined;

const exactRecord = (value: unknown): Readonly<Record<string, unknown>> | undefined => {
  if (!record(value) || !fields.every((field) => Object.hasOwn(value, field) && valueAllowed(field, value[field]))
    || value.paid_on === "" || typeof value.amount !== "string" || !/\.\d{2}$/u.test(value.amount)) return undefined;
  return Object.fromEntries(fields.map((field) => [field, value[field]]));
};

const contributionMatches = (value: unknown, item: Readonly<Record<string, unknown>> | null): boolean =>
  !item || item.status === "skipped" ? value === null : record(value)
    && reportFields.every((key) => value[key] === item[key]);
const contribution = (item: Readonly<Record<string, unknown>> | null): Readonly<Record<string, unknown>> | null => item && item.status !== "skipped"
  ? Object.fromEntries(reportFields.map((key) => [key, item[key]])) : null;

/** Project the exact, resource-bound financial preview with no private fields. */
export const expenseWritePreviewResponse = (body: unknown, operation: ExpenseWriteOperation, expectedId: string | null): Readonly<Record<string, unknown>> | undefined => {
  if (!record(body) || !record(body.data)) return undefined;
  const meta = metadata(body);
  const data = body.data;
  const effect = data.expense_effect;
  if (!meta || !isUuid(data.preview_id) || typeof data.request_hash !== "string" || !/^[A-Za-z0-9_-]{43}$/u.test(data.request_hash)
    || typeof data.expires_at !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(data.expires_at)
    || Number.isNaN(Date.parse(data.expires_at)) || data.confirmation_class !== "financial_mutation"
    || data.operation !== `expenses.${operation}` || data.resource_id !== expectedId
    || data.idempotency_key_format !== "uuid" || data.approval_path !== `/dashboard/#/agent-approvals/${data.preview_id}`
    || !record(effect) || !record(effect.report)) return undefined;
  const before = operation === "create" ? null : exactRecord(effect.before);
  const after = exactRecord(effect.after);
  if (before === undefined || (operation === "create" && effect.before !== null) || !after
    || !contributionMatches(effect.report.before, before) || !contributionMatches(effect.report.after, after)) return undefined;
  return { data: { preview_id: data.preview_id, request_hash: data.request_hash, expires_at: data.expires_at,
    confirmation_class: data.confirmation_class, operation: data.operation, resource_id: expectedId,
    expense_effect: { before, after, report: { before: contribution(before), after: contribution(after) } },
    idempotency_key_format: "uuid", approval_path: data.approval_path }, meta };
};

/** Project only a standalone expense and its matching audit reference. */
export const expenseWriteExecutionResponse = (body: unknown, previewId: string): Readonly<Record<string, unknown>> | undefined => {
  if (!record(body) || !record(body.data)) return undefined;
  const meta = metadata(body);
  const data = body.data;
  if (!meta || !record(data.resource) || !validResourceId(data.resource.id)
    || data.resource.scheduled !== false || data.resource.period_start !== null
    || data.audit_reference !== previewId.toLowerCase() || !exactRecord(data.resource)) return undefined;
  const projected = expenseResponse({ data: data.resource, meta: body.meta }, {}, data.resource.id);
  return projected ? { data: { resource: projected.data, audit_reference: data.audit_reference }, meta } : undefined;
};

/** Read the original, sanitized expense outcome without retrying the mutation. */
export const expenseWriteStatusResponse = (body: unknown, operation: ExpenseWriteOperation, previewId: string): Readonly<Record<string, unknown>> | undefined => {
  if (!record(body) || !record(body.data)) return undefined;
  const meta = metadata(body);
  const data = body.data;
  const state = data.state;
  if (!meta || data.preview_id !== previewId.toLowerCase() || data.retry_mutation !== false
    || typeof state !== "string" || !["pending", "unknown", "succeeded", "failed", "ambiguous"].includes(state)
    || data.reconciliation_required !== (state === "unknown" || state === "ambiguous")) return undefined;
  const common = { preview_id: data.preview_id, state, retry_mutation: false, reconciliation_required: data.reconciliation_required };
  if (state === "pending" || state === "unknown") return data.outcome === null
    ? { data: { ...common, outcome: null }, meta } : undefined;
  if (!record(data.outcome)) return undefined;
  if (state === "succeeded") {
    const status = operation === "create" ? 201 : 200;
    const projected = expenseWriteExecutionResponse({ data: data.outcome.data, meta: body.meta }, previewId);
    return data.outcome.status === status && projected
      ? { data: { ...common, outcome: { status, data: projected.data } }, meta } : undefined;
  }
  const status = data.outcome.status;
  if (!record(data.outcome.error) || typeof status !== "number" || !Number.isInteger(status) || status < 400 || status > 599) return undefined;
  const code = state === "ambiguous" ? canonicalErrorCode(data.outcome.error.code) : recordedFailureCode(data.outcome.error.code);
  if (state === "ambiguous" ? code !== "execution_ambiguous" || status !== 503 : code === undefined) return undefined;
  return { data: { ...common, outcome: { status, error: { code } } }, meta };
};
