import { readBoundedJson as boundedResponse } from "./bounded-json.js";
import { agentFailure, canonicalErrorCode, correlationReference, recordedFailureCode } from "./agent-error.js";
import { isUuid as uuid } from "./uuid.js";
import { validCursor } from "./cursor.js";
import { validPaymentSummaryOptions, type PaymentSummaryOptions } from "./payment-summary-contract.js";
import { paymentSummaryResponse } from "./payment-summary-response.js";
import { validTaxReportOptions, taxReportDefaultFields, type TaxReportOptions } from "./tax-report-contract.js";
import { taxReportResponse } from "./tax-report-response.js";
import { marginReportDefaultFields, marginReportEvidenceFields, validMarginReportOptions, type MarginReportOptions } from "./margin-report-contract.js";
import { marginReportResponse } from "./margin-report-response.js";
import { salesReportResponse, validSalesReportOptions, type SalesReportOptions } from "./operational-sales-report.js";
import { operatingExpenseReportResponse, validOperatingExpenseReportOptions, type OperatingExpenseReportOptions } from "./operating-expense-report.js";
import { validPaymentQuery } from "./payment-contract.js";
import { paymentReceivedOutcomeResponse, paymentReceivedPreviewResponse, validReceivedPaymentId } from "./payment-received-response.js";
import { validExpenseListOptions } from "./expense-contract.js";
import { expenseResponse } from "./expense-response.js";
import { expenseWriteExecutionResponse, expenseWritePreviewResponse, expenseWriteStatusResponse,
  validExpenseWriteInvocation, type ExpenseWriteInvocation } from "./expense-write-response.js";
import { validExpenseScheduleGetOptions, validExpenseScheduleListOptions } from "./expense-schedule-contract.js";
import { expenseScheduleResponse } from "./expense-schedule-response.js";
import { validBookingSummaryOptions, type BookingSummaryOptions } from "./booking-contract.js";
import { bookingSummaryResponse } from "./booking-response.js";
import { bookingCapabilitiesResponse } from "./booking-capabilities-response.js";
import { validServiceReadFields } from "./service-read-contract.js";
import { serviceResponse } from "./service-response.js";
import { serviceHistoryResponse, validServiceHistoryOptions, type ServiceHistoryOptions } from "./service-history-contract.js";
import { servicePaymentResponse, validServicePaymentOptions, type ServicePaymentOptions } from "./service-payment-contract.js";
import { serviceCreateExecutionResponse, serviceCreatePreviewResponse, serviceCreateStatusResponse } from "./service-create-response.js";
import { serviceUpdateExecutionResponse, serviceUpdatePreviewResponse, serviceUpdateStatusResponse } from "./service-update-response.js";
import { serviceTransitionExecutionResponse, serviceTransitionPreviewResponse, serviceTransitionStatusResponse } from "./service-transition-response.js";
import { serviceDeliveryExecutionResponse, serviceDeliveryPreviewResponse, serviceDeliveryStatusResponse } from "./service-delivery-response.js";
import { serviceDepositExecutionResponse, serviceDepositFailureCode, serviceDepositPreviewResponse, serviceDepositRequestReference,
  serviceDepositStatusResponse, validServiceDepositPreview, type ServiceDepositPreview } from "./service-deposit-response.js";
import { validQuoteReadFields } from "./quote-read-contract.js";
import { quoteResponse } from "./quote-response.js";
import { quoteCreateExecutionResponse, quoteCreatePreviewResponse, quoteCreateStatusResponse,
  quoteUpdateExecutionResponse, quoteUpdatePreviewResponse, quoteUpdateStatusResponse } from "./quote-write-response.js";
import { recordCreateExecutionResponse, recordCreatePreviewResponse, recordCreateStatusResponse,
  leadPromotionPreviewResponse, validRecordCreateInput } from "./record-create-response.js";
import { quoteAcceptExecutionResponse, quoteAcceptPreviewResponse, quoteAcceptStatusResponse } from "./quote-accept-response.js";
import { quoteDeclineExecutionResponse, quoteDeclinePreviewResponse, quoteDeclineStatusResponse } from "./quote-decline-response.js";
import { validCatalogReadFields } from "./catalog-read-contract.js";
import { catalogResponse } from "./catalog-response.js";
import { validSalesSearch } from "./search-contract.js";
import { validResourceId } from "./resource-id.js";
import { communicationResponse, validCommunicationOptions, validCommunicationResource, type CommunicationOptions, type CommunicationResource } from "./communication-contract.js";
export { validResourceId } from "./resource-id.js";

export type CrmResource = "customers" | "leads";
export type ReadResource = CrmResource | "payments" | "expenses" | "expense-schedules" | "services" | "quotes" | "catalog";
export type ReadOptions = Readonly<{ fields?: readonly string[] }>;
export type ListOptions = ReadOptions & Readonly<{
  page_size?: number;
  cursor?: string;
  search?: string;
  sort?: string;
  dir?: "asc" | "desc";
  status?: string;
  date_field?: string;
  start?: string;
  end?: string;
  category?: string;
  currency?: string;
  schedule?: string;
  start_date?: string;
  end_date?: string;
  frequency?: string;
  active?: string;
}>;
export type CanonicalResult = Readonly<{ status: number; body: unknown }>;
export type CustomerUpdatePreview = Readonly<{ resource_id: string; changes: Readonly<Record<string, string>> }>;
export type RecordCreatePreview = Readonly<{ record: Readonly<Record<string, string | null>> }>;
export type LeadPromotionPreview = Readonly<{ record: Readonly<{ leadId: string }> }>;
export type CustomerUpdateExecution = Readonly<{ preview_id: string; approval_receipt: string; idempotency_key: string }>;
export type CustomerUpdateStatusQuery = Readonly<{ preview_id: string; idempotency_key: string }>;
export type PaymentReceivedPreview = Readonly<{ payment_id: string }>;
export type QuoteCreatePreview = Readonly<{ quote: Readonly<Record<string, unknown>> }>;
export type QuoteUpdatePreview = Readonly<{ resource_id: string; quote: Readonly<Record<string, unknown>> }>;
export type QuoteAcceptPreview = Readonly<{ resource_id: string }>;
export type ServiceCreatePreview = Readonly<{ service: Readonly<Record<string, unknown>> }>;
export type ServiceUpdatePreview = Readonly<{ resource_id: string; service: Readonly<Record<string, unknown>> }>;
export type ServiceTransitionPreview = Readonly<{ resource_id: string; status: "backlog" | "in_progress" | "executed" | "cancelled" }>;
export type ClientDependencies = Readonly<{
  origin: string;
  /** Obtain an OAuth access token bound to this resource origin; never an API key. */
  getAccessToken: (resourceOrigin: string) => Promise<string>;
  request?: (url: string, init: RequestInit) => Promise<Response>;
  wait?: (milliseconds: number) => Promise<void>;
}>;
export type CanonicalCrmClient = Readonly<{
  writeExpense: (command: ExpenseWriteInvocation) => Promise<CanonicalResult>;
  communications: (resource: CommunicationResource, id: string, options?: CommunicationOptions) => Promise<CanonicalResult>;
  serviceHistory: (id: string, options?: ServiceHistoryOptions) => Promise<CanonicalResult>;
  servicePayments: (id: string, options?: ServicePaymentOptions) => Promise<CanonicalResult>;
  receivedPaymentSummary: (options?: PaymentSummaryOptions) => Promise<CanonicalResult>;
  bookingSummary: (options?: BookingSummaryOptions) => Promise<CanonicalResult>;
  bookingCapabilities: () => Promise<CanonicalResult>;
  taxReport: (options?: TaxReportOptions) => Promise<CanonicalResult>;
  marginReport: (options?: MarginReportOptions) => Promise<CanonicalResult>;
  salesReport: (options?: SalesReportOptions) => Promise<CanonicalResult>;
  operatingExpenseReport: (options?: OperatingExpenseReportOptions) => Promise<CanonicalResult>;
  list: (resource: ReadResource, options?: ListOptions) => Promise<CanonicalResult>;
  get: (resource: ReadResource, id: string, options?: ReadOptions) => Promise<CanonicalResult>;
  previewPaymentReceived: (input: PaymentReceivedPreview) => Promise<CanonicalResult>;
  executePaymentReceived: (input: CustomerUpdateExecution) => Promise<CanonicalResult>;
  paymentReceivedStatus: (input: CustomerUpdateStatusQuery) => Promise<CanonicalResult>;
  previewCustomerUpdate: (input: CustomerUpdatePreview) => Promise<CanonicalResult>;
  executeCustomerUpdate: (input: CustomerUpdateExecution) => Promise<CanonicalResult>;
  customerUpdateStatus: (input: CustomerUpdateStatusQuery) => Promise<CanonicalResult>;
  previewLeadUpdate: (input: CustomerUpdatePreview) => Promise<CanonicalResult>;
  executeLeadUpdate: (input: CustomerUpdateExecution) => Promise<CanonicalResult>;
  leadUpdateStatus: (input: CustomerUpdateStatusQuery) => Promise<CanonicalResult>;
  previewCustomerCreate: (input: RecordCreatePreview) => Promise<CanonicalResult>;
  executeCustomerCreate: (input: CustomerUpdateExecution) => Promise<CanonicalResult>;
  customerCreateStatus: (input: CustomerUpdateStatusQuery) => Promise<CanonicalResult>;
  previewLeadCreate: (input: RecordCreatePreview) => Promise<CanonicalResult>;
  executeLeadCreate: (input: CustomerUpdateExecution) => Promise<CanonicalResult>;
  leadCreateStatus: (input: CustomerUpdateStatusQuery) => Promise<CanonicalResult>;
  previewLeadPromotion: (input: LeadPromotionPreview) => Promise<CanonicalResult>;
  executeLeadPromotion: (input: CustomerUpdateExecution) => Promise<CanonicalResult>;
  leadPromotionStatus: (input: CustomerUpdateStatusQuery) => Promise<CanonicalResult>;
  previewQuoteCreate: (input: QuoteCreatePreview) => Promise<CanonicalResult>;
  executeQuoteCreate: (input: CustomerUpdateExecution) => Promise<CanonicalResult>;
  quoteCreateStatus: (input: CustomerUpdateStatusQuery) => Promise<CanonicalResult>;
  previewQuoteUpdate: (input: QuoteUpdatePreview) => Promise<CanonicalResult>;
  executeQuoteUpdate: (input: CustomerUpdateExecution) => Promise<CanonicalResult>;
  quoteUpdateStatus: (input: CustomerUpdateStatusQuery) => Promise<CanonicalResult>;
  previewQuoteAccept: (input: QuoteAcceptPreview) => Promise<CanonicalResult>;
  executeQuoteAccept: (input: CustomerUpdateExecution) => Promise<CanonicalResult>;
  quoteAcceptStatus: (input: CustomerUpdateStatusQuery) => Promise<CanonicalResult>;
  previewQuoteDecline: (input: QuoteAcceptPreview) => Promise<CanonicalResult>;
  executeQuoteDecline: (input: CustomerUpdateExecution) => Promise<CanonicalResult>;
  quoteDeclineStatus: (input: CustomerUpdateStatusQuery) => Promise<CanonicalResult>;
  previewServiceCreate: (input: ServiceCreatePreview) => Promise<CanonicalResult>;
  executeServiceCreate: (input: CustomerUpdateExecution) => Promise<CanonicalResult>;
  serviceCreateStatus: (input: CustomerUpdateStatusQuery) => Promise<CanonicalResult>;
  previewServiceUpdate: (input: ServiceUpdatePreview) => Promise<CanonicalResult>;
  executeServiceUpdate: (input: CustomerUpdateExecution) => Promise<CanonicalResult>;
  serviceUpdateStatus: (input: CustomerUpdateStatusQuery) => Promise<CanonicalResult>;
  previewServiceTransition: (input: ServiceTransitionPreview) => Promise<CanonicalResult>;
  executeServiceTransition: (input: CustomerUpdateExecution) => Promise<CanonicalResult>;
  serviceTransitionStatus: (input: CustomerUpdateStatusQuery) => Promise<CanonicalResult>;
  previewServiceDelivery: (input: QuoteAcceptPreview) => Promise<CanonicalResult>;
  executeServiceDelivery: (input: CustomerUpdateExecution) => Promise<CanonicalResult>;
  serviceDeliveryStatus: (input: CustomerUpdateStatusQuery) => Promise<CanonicalResult>;
  previewServiceDeposit: (input: ServiceDepositPreview) => Promise<CanonicalResult>;
  executeServiceDeposit: (input: CustomerUpdateExecution) => Promise<CanonicalResult>;
  serviceDepositStatus: (input: CustomerUpdateStatusQuery) => Promise<CanonicalResult>;
}>;

const record = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const validResource = (value: unknown): value is ReadResource => value === "customers" || value === "leads" || value === "payments" || value === "expenses" || value === "expense-schedules" || value === "services" || value === "quotes" || value === "catalog";
const failure = (status: number, code: string): CanonicalResult => ({ status, body: { error: { code } } });
const recordCreateFailure = (status: number, body: unknown): CanonicalResult => {
  const error = agentFailure(status, body, false);
  return {status, body: {error: {code: error.code, request_id: error.requestId, retryable: error.retryable}}};
};
const containsProtectedValue = (body: Readonly<Record<string, unknown>> | string, secrets: readonly string[]): boolean => {
  const serialized = JSON.stringify(body);
  return secrets.some((secret) => secret.length > 0 && serialized.includes(JSON.stringify(secret).slice(1, -1)));
};
const depositFailure = (status: number, body: unknown, executing: boolean, secrets: readonly string[]): CanonicalResult => {
  const error = record(body) && record(body.error) ? body.error : {};
  const code = serviceDepositFailureCode(error.code, executing);
  const requestId = serviceDepositRequestReference(error.request_id);
  const request_id = containsProtectedValue(requestId, secrets) ? serviceDepositRequestReference(undefined) : requestId;
  return { status: code === "execution_ambiguous" ? 503 : status, body: { error: { code, request_id,
    retryable: !executing && (typeof error.retryable === "boolean" ? error.retryable : status === 429 || status >= 500) } } };
};
const utcTimestamp = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T[0-2]\d:[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|\+00:00)$/iu.test(value)) return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 19) === value.slice(0, 19).toUpperCase();
};
const leadPreviewFields = Object.freeze(["business", "company", "contactName", "email", "phone", "birthday",
  "service", "serviceType", "pain", "urgency", "location", "consultationType", "qualification", "nextAction",
  "pipelineStage", "leadSource", "notes", "preferredLocale", "communicationLocaleSource"]);
const validWrite = (body: unknown, preview: boolean, resource: CrmResource = "customers"): boolean => {
  if (!record(body) || !record(body.meta) || body.meta.contract_version !== "v1" || !record(body.data)) return false;
  const data = body.data;
  if (!preview) return uuid(data.audit_reference) && record(data.resource) && validResourceId(data.resource.id)
    && Object.keys(data.resource).every((key) => ["id", "business", "company", "contact_name", "updated_at", ...(resource === "leads" ? ["pipeline_stage"] : [])].includes(key))
    && Object.values(data.resource).every((value) => value === null || typeof value === "string")
    && (data.resource.updated_at == null || utcTimestamp(data.resource.updated_at));
  return uuid(data.preview_id) && validResourceId(data.resource_id) && data.confirmation_class === "reversible_write"
    && typeof data.request_hash === "string" && /^[A-Za-z0-9_-]{43}$/u.test(data.request_hash)
    && utcTimestamp(data.expires_at)
    && data.approval_path === `/dashboard/#/agent-approvals/${data.preview_id}`
    && record(data.proposed_changes) && Object.values(data.proposed_changes).every((value) => typeof value === "string" || (resource === "leads" && value === null))
    && (resource !== "leads" || (typeof data.proposed_changes.business === "string" && data.proposed_changes.business.length > 0
      && Object.keys(data.proposed_changes).every((field) => leadPreviewFields.includes(field))))
    && Array.isArray(data.side_effects) && data.side_effects.every((value: unknown) => typeof value === "string")
    && Array.isArray(data.warnings) && data.warnings.every((value: unknown) => typeof value === "string")
    && data.idempotency_key_format === "uuid";
};
const resourceOrigin = (input: string): string => {
  const url = new URL(input);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
      url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Use an HTTPS OAuth resource origin, or HTTP loopback for local development.");
  }
  return url.origin;
};
const statusData = (body: unknown, previewId: string, resource: CrmResource): Readonly<Record<string, unknown>> | undefined => {
  if (!record(body) || !record(body.meta) || body.meta.contract_version !== "v1" || !record(body.data)) return undefined;
  const data = body.data;
  if (data.preview_id !== previewId || data.retry_mutation !== false
    || !["pending", "unknown", "succeeded", "failed", "ambiguous"].includes(String(data.state))
    || data.reconciliation_required !== (data.state === "unknown" || data.state === "ambiguous")) return undefined;
  const outcome = data.outcome;
  const projected = (value: unknown): Readonly<Record<string, unknown>> => ({ preview_id: previewId,
    state: data.state, retry_mutation: false, reconciliation_required: data.reconciliation_required, outcome: value });
  if (data.state === "pending" || data.state === "unknown") return outcome === null ? projected(null) : undefined;
  if (!record(outcome)) return undefined;
  if (data.state === "succeeded") {
    if (outcome.status !== 200 || !validWrite({ data: outcome.data, meta: body.meta }, false, resource)
      || !record(outcome.data)) return undefined;
    return projected({ status: 200, data: { resource: outcome.data.resource, audit_reference: outcome.data.audit_reference } });
  }
  if (!record(outcome.error) || typeof outcome.status !== "number" || !Number.isInteger(outcome.status)
    || outcome.status < 400 || outcome.status > 599) return undefined;
  const code = data.state === "ambiguous" ? canonicalErrorCode(outcome.error.code) : recordedFailureCode(outcome.error.code);
  if (data.state === "ambiguous" ? code !== "execution_ambiguous" || outcome.status !== 503
    : code === undefined || ["execution_ambiguous", "execution_in_progress"].includes(code)) return undefined;
  return projected({ status: outcome.status, error: { code } });
};
const query = (options: ListOptions): string => new URLSearchParams([
  ["api_version", "v1"],
  ...(options.page_size === undefined ? [] : [["limit", String(options.page_size)]]),
  ...(options.cursor === undefined ? [] : [["cursor", options.cursor]]),
  ...(options.search === undefined ? [] : [["search", options.search]]),
  ...(options.sort === undefined ? [] : [["sort", options.sort]]),
  ...(options.dir === undefined ? [] : [["dir", options.dir]]),
  ...(options.fields === undefined ? [] : [["fields", options.fields.join(",")]]),
  ...(options.status === undefined ? [] : [["status", options.status]]),
  ...(options.date_field === undefined ? [] : [["date_field", options.date_field]]),
  ...(options.start === undefined ? [] : [["start", options.start]]),
  ...(options.end === undefined ? [] : [["end", options.end]]),
  ...Object.entries(options).filter(([key, value]) => typeof value === "string" && ["category", "currency", "schedule", "start_date", "end_date", "frequency", "active"].includes(key)).map(([key, value]) => [key, String(value)]),
]).toString();
const validEnvelope = (body: unknown, id: string | null, pageSize: number): boolean => {
  if (!record(body) || !record(body.meta) || body.meta.contract_version !== "v1" || !record(body.data)) return false;
  if (id !== null) return validResourceId(body.data.id) && body.data.id === id;
  return Array.isArray(body.data.items) && body.data.items.length <= pageSize && body.data.items.every((item: unknown) => record(item) && validResourceId(item.id)) &&
    Number.isSafeInteger(body.data.total) && typeof body.data.total === "number" && body.data.total >= body.data.items.length &&
    (body.meta.next_cursor === null || validCursor(body.meta.next_cursor));
};

/** Provider-neutral transport with a closed capability set; mutations are never automatically retried. */
export const createCanonicalCrmClient = (dependencies: ClientDependencies): CanonicalCrmClient => {
  const origin = resourceOrigin(dependencies.origin);
  const request = dependencies.request ?? fetch;
  const wait = dependencies.wait ?? ((milliseconds: number): Promise<void> => new Promise((resolve) => { setTimeout(resolve, milliseconds); }));
  const requestRead = async (url: string, init: RequestInit): Promise<Response> => {
    try {
      return await request(url, init);
    } catch (error) {
      // Only transport failures on this GET-only boundary may retry, once.
      // Keep the original deadline; never replay an HTTP denial or token exchange.
      if (init.signal?.aborted) throw error;
      await wait(250);
      if (init.signal?.aborted) throw error;
      return request(url, init);
    }
  };
  const read = async (resource: ReadResource, id: string | null, options: ListOptions): Promise<CanonicalResult> => {
    if (!validResource(resource)) return failure(400, "invalid_request");
    if (["catalog", "quotes", "services"].includes(resource) && !validSalesSearch(options.search ?? "")) return failure(400, "invalid_request");
    if (resource === "catalog" && (!validCatalogReadFields(options.fields ?? [])
      || Object.keys(options).some((key) => !(id === null ? ["fields", "page_size", "cursor", "search"] : ["fields"]).includes(key)))) return failure(400, "invalid_request");
    if (resource === "quotes" && (!validQuoteReadFields(options.fields ?? [])
      || Object.keys(options).some((key) => !(id === null ? ["fields", "page_size", "cursor", "search"] : ["fields"]).includes(key)))) return failure(400, "invalid_request");
    if (resource === "services" && (!validServiceReadFields(options.fields ?? [], id !== null)
      || Object.keys(options).some((key) => !(id === null ? ["fields", "page_size", "cursor", "search"] : ["fields"]).includes(key)))) return failure(400, "invalid_request");
    if (resource === "expense-schedules") {
      if (id === null ? !validExpenseScheduleListOptions(options) : !validExpenseScheduleGetOptions(options)) return failure(400, "invalid_request");
    } else if (resource === "expenses") {
      if (!validExpenseListOptions(options) || (id !== null && Object.keys(options).some((key) => key !== "fields"))) return failure(400, "invalid_request");
    } else {
      if ([options.category, options.currency, options.schedule, options.start_date, options.end_date, options.frequency, options.active].some((value) => value !== undefined)) return failure(400, "invalid_request");
      if (resource === "payments" ? !validPaymentQuery(options)
        : [options.status, options.date_field, options.start, options.end].some((value) => value !== undefined)) return failure(400, "invalid_request");
    }
    if (id !== null && !validResourceId(id)) return failure(400, "invalid_request");
    if (options.cursor !== undefined && !validCursor(options.cursor)) return failure(400, "invalid_request");
    const pageSize = options.page_size ?? 25;
    if (id === null && (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100)) return failure(400, "invalid_request");
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/.test(token)) return failure(401, "authorization_required");
      const path = `/api/agent/${resource}${id === null ? "" : `/${encodeURIComponent(id)}`}`;
      const response = await requestRead(`${origin}${path}?${query(options)}`, {
        method: "GET", headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 1_048_576);
      // The bearer middleware uses the OAuth error shape, not a business
      // envelope. Preserve its 401 so the shared session can refresh once.
      if (response.status === 401 && record(body) && body.error === "invalid_token") return failure(401, "authorization_required");
      if (!response.ok) return record(body) && record(body.error) && typeof body.error.code === "string"
        ? { status: response.status, body } : failure(502, "invalid_response");
      if (resource === "expenses") {
        const projected = validExpenseListOptions(options) ? expenseResponse(body, options, id) : undefined;
        return projected ? { status: response.status, body: projected } : failure(502, "invalid_response");
      }
      if (resource === "expense-schedules") {
        const validOptions = id === null ? validExpenseScheduleListOptions(options) : validExpenseScheduleGetOptions(options);
        const projected = validOptions ? expenseScheduleResponse(body, options, id) : undefined;
        return projected ? { status: response.status, body: projected } : failure(502, "invalid_response");
      }
      if (resource === "services") {
        const projected = serviceResponse(body, options, id);
        return projected ? { status: response.status, body: projected } : failure(502, "invalid_response");
      }
      if (resource === "quotes") {
        const projected = quoteResponse(body, options, id);
        return projected ? { status: response.status, body: projected } : failure(502, "invalid_response");
      }
      if (resource === "catalog") {
        const projected = catalogResponse(body, options, id);
        return projected ? { status: response.status, body: projected } : failure(502, "invalid_response");
      }
      if (!validEnvelope(body, id, pageSize) || !record(body) || !record(body.meta)) return failure(502, "invalid_response");
      return { status: response.status, body: { ...body, meta: { ...body.meta,
        ...(Object.hasOwn(body.meta, "request_id") ? { request_id: correlationReference(body.meta.request_id) } : {}),
      } } };
    } catch {
      return failure(503, "request_unavailable");
    }
  };
  const reportRead = async (path: string, parameters: URLSearchParams, project: (body: unknown) => Readonly<Record<string, unknown>> | undefined): Promise<CanonicalResult> => {
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/u.test(token)) return failure(401, "authorization_required");
      const response = await requestRead(`${origin}${path}?${parameters.toString()}`, {
        method: "GET", headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 1_048_576);
      if (response.status === 401 && record(body) && body.error === "invalid_token") return failure(401, "authorization_required");
      if (!response.ok) return record(body) && record(body.error) && typeof body.error.code === "string"
        ? { status: response.status, body } : failure(502, "invalid_response");
      const projected = project(body);
      return projected ? { status: response.status, body: projected } : failure(502, "invalid_response");
    } catch { return failure(503, "request_unavailable"); }
  };
  const receivedPaymentSummary = async (options: PaymentSummaryOptions = {}): Promise<CanonicalResult> => {
    if (!validPaymentSummaryOptions(options)) return failure(400, "invalid_request");
    const parameters = new URLSearchParams([["api_version", "v1"],
      ...(options.range === undefined ? [] : [["range", options.range]]),
      ...(options.start_date === undefined ? [] : [["start_date", options.start_date]]),
      ...(options.end_date === undefined ? [] : [["end_date", options.end_date]]),
    ]);
    return reportRead("/api/agent/payments/received-summary", parameters, (body) => paymentSummaryResponse(body, options));
  };
  const bookingSummary = async (options: BookingSummaryOptions = {}): Promise<CanonicalResult> => {
    if (!validBookingSummaryOptions(options)) return failure(400, "invalid_request");
    const parameters = new URLSearchParams({ api_version: "v1" });
    if (options.hours !== undefined) parameters.set("hours", String(options.hours));
    return reportRead("/api/agent/bookings/upcoming", parameters, (body) => bookingSummaryResponse(body, options));
  };
  const bookingCapabilities = async (): Promise<CanonicalResult> =>
    reportRead("/api/agent/bookings/capabilities", new URLSearchParams({ api_version: "v1" }), (body) => bookingCapabilitiesResponse(body, origin));
  const communications = async (resource: CommunicationResource, id: string, options: CommunicationOptions = {}): Promise<CanonicalResult> => {
    if (!validCommunicationResource(resource) || !validResourceId(id) || !validCommunicationOptions(options)) return failure(400, "invalid_request");
    const parameters = new URLSearchParams([["api_version", "v1"], ...(options.page === undefined ? [] : [["page", String(options.page)]]),
      ...(options.page_size === undefined ? [] : [["page_size", String(options.page_size)]])]);
    return reportRead(`/api/agent/${resource}/${encodeURIComponent(id)}/communications`, parameters, (body) => communicationResponse(body, options));
  };
  const serviceHistory = async (id: string, options: ServiceHistoryOptions = {}): Promise<CanonicalResult> => {
    if (!validResourceId(id) || !validServiceHistoryOptions(options)) return failure(400, "invalid_request");
    const parameters = new URLSearchParams({ api_version: "v1", limit: String(options.limit ?? 25) });
    if (options.cursor !== undefined) parameters.set("cursor", options.cursor);
    return reportRead(`/api/agent/services/${encodeURIComponent(id)}/history`, parameters,
      (body) => serviceHistoryResponse(body, options));
  };
  const servicePayments = async (id: string, options: ServicePaymentOptions = {}): Promise<CanonicalResult> => {
    if (!validResourceId(id) || !validServicePaymentOptions(options)) return failure(400, "invalid_request");
    const parameters = new URLSearchParams({ api_version: "v1", limit: String(options.limit ?? 25) });
    Object.entries(options as Readonly<Record<string, unknown>>).filter(([key, value]) => key !== "limit" && value !== undefined)
      .forEach(([key, value]) => { parameters.set(key, Array.isArray(value) ? value.join(",") : String(value)); });
    return reportRead(`/api/agent/services/${encodeURIComponent(id)}/payments`, parameters,
      (body) => servicePaymentResponse(body, options));
  };
  const taxReport = async (options: TaxReportOptions = {}): Promise<CanonicalResult> => {
    if (!validTaxReportOptions(options)) return failure(400, "invalid_request");
    const evidence = (["currency", "authority", "entry_type", "province"] as const).filter((field) => options[field] !== undefined);
    const transport = { ...options, fields: [...new Set([...(options.fields ?? taxReportDefaultFields), ...evidence, "currency", "received_at"])] };
    const parameters = new URLSearchParams([["api_version", "v1"], ...Object.entries(transport as Readonly<Record<string, unknown>>)
      .filter(([, value]) => value !== undefined).map(([key, value]) => [key, Array.isArray(value) ? value.join(",") : String(value)])]);
    return reportRead("/api/agent/reports/taxes", parameters, (body) => taxReportResponse(body, options));
  };
  const marginReport = async (options: MarginReportOptions = {}): Promise<CanonicalResult> => {
    if (!validMarginReportOptions(options)) return failure(400, "invalid_request");
    const transport = { ...options, fields: [...new Set([...(options.fields ?? marginReportDefaultFields), ...marginReportEvidenceFields])] };
    const parameters = new URLSearchParams([["api_version", "v1"], ...Object.entries(transport as Readonly<Record<string, unknown>>)
      .filter(([, value]) => value !== undefined).map(([key, value]) => [key, Array.isArray(value) ? value.join(",") : String(value)])]);
    return reportRead("/api/agent/reports/margin", parameters, (body) => marginReportResponse(body, options));
  };
  const salesReport = async (options: SalesReportOptions = {}): Promise<CanonicalResult> => {
    if (!validSalesReportOptions(options)) return failure(400, "invalid_request");
    const parameters = new URLSearchParams([["api_version", "v1"], ...Object.entries(options as Readonly<Record<string, unknown>>)
      .filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)])]);
    return reportRead("/api/agent/reports/sales", parameters, (body) => salesReportResponse(body, options));
  };
  const operatingExpenseReport = async (options: OperatingExpenseReportOptions = {}): Promise<CanonicalResult> => {
    if (!validOperatingExpenseReportOptions(options)) return failure(400, "invalid_request");
    const parameters = new URLSearchParams([["api_version", "v1"], ...Object.entries(options as Readonly<Record<string, unknown>>)
      .filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)])]);
    return reportRead("/api/agent/reports/operating-expenses", parameters, (body) => operatingExpenseReportResponse(body, options));
  };
  const write = async (input: CustomerUpdatePreview | CustomerUpdateExecution, preview: boolean, resource: CrmResource): Promise<CanonicalResult> => {
    if (!record(input)) return failure(400, "invalid_request");
    const keys = preview ? ["resource_id", "changes"] : ["preview_id", "approval_receipt", "idempotency_key"];
    if (Object.keys(input).length !== keys.length || !keys.every((key) => Object.hasOwn(input, key))) return failure(400, "invalid_request");
    const valid = preview
      ? "resource_id" in input && validResourceId(input.resource_id) && record(input.changes)
        && Object.values(input.changes).every((value) => typeof value === "string")
      : "preview_id" in input && uuid(input.preview_id) && uuid(input.idempotency_key)
        && /^[A-Za-z0-9_-]{43}$/u.test(input.approval_receipt);
    if (!valid) return failure(400, "invalid_request");
    const serialized = JSON.stringify(input);
    if (new TextEncoder().encode(serialized).byteLength > 16_384) return failure(400, "invalid_request");
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/.test(token)) return failure(401, "authorization_required");
      const response = await request(`${origin}/api/agent/${resource}/${preview ? "update-preview" : "update-execute"}?api_version=v1`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
        body: serialized, redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 32_768);
      if (!response.ok) return !preview && response.status >= 500 ? failure(response.status, "execution_ambiguous") : { status: response.status, body };
      if (!validWrite(body, preview, resource) || !record(body) || !record(body.data)) return failure(502, preview ? "invalid_response" : "execution_ambiguous");
      if (preview && "resource_id" in input && body.data.resource_id !== input.resource_id) return failure(502, "invalid_response");
      // Only documented fields cross the agent boundary. Never reflect a receipt,
      // extra private record fields or server diagnostics from a success response.
      const fields = preview ? ["preview_id", "request_hash", "expires_at", "confirmation_class", "resource_id", "proposed_changes", "side_effects", "warnings", "idempotency_key_format", "approval_path"] : ["resource", "audit_reference"];
      const data = body.data;
      const metadata = record(body.meta) ? body.meta : {};
      return { status: response.status, body: { data: Object.fromEntries(fields.map((key) => [key, data[key]])),
        meta: { contract_version: "v1", request_id: correlationReference(metadata.request_id) } } };
    } catch {
      return failure(503, preview ? "request_unavailable" : "execution_ambiguous");
    }
  };
  const updateStatus = async (input: CustomerUpdateStatusQuery, resource: CrmResource): Promise<CanonicalResult> => {
    if (!record(input) || Object.keys(input).length !== 2 || !uuid(input.preview_id) || !uuid(input.idempotency_key)) return failure(400, "invalid_request");
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/u.test(token)) return failure(401, "authorization_required");
      const queryString = new URLSearchParams({ api_version: "v1", preview_id: input.preview_id, idempotency_key: input.idempotency_key }).toString();
      const response = await requestRead(`${origin}/api/agent/${resource}/update-status?${queryString}`, {
        method: "GET", headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 32_768);
      if (!response.ok) return { status: response.status, body };
      const data = statusData(body, input.preview_id, resource);
      if (!data) return failure(502, "invalid_response");
      const metadata = record(body) && record(body.meta) ? body.meta : {};
      return { status: response.status, body: { data,
        meta: { contract_version: "v1", request_id: correlationReference(metadata.request_id) } } };
    } catch { return failure(503, "request_unavailable"); }
  };
  const ownDataFields = (value: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> | undefined => {
    const fields = Object.entries(Object.getOwnPropertyDescriptors(value)).filter(([, descriptor]) => descriptor.enumerable);
    return fields.every(([, descriptor]) => Object.hasOwn(descriptor, "value"))
      ? Object.fromEntries(fields.map(([key, descriptor]) => [key, descriptor.value as unknown] as const))
      : undefined;
  };

  const recordCreate = async (input: unknown,
    preview: boolean, resource: CrmResource | "promotion"): Promise<CanonicalResult> => {
    if (!record(input)) return failure(400, "invalid_request");
    // Take one own-field snapshot before validation and serialize only that snapshot.
    const wire = ((): Readonly<{ body: string; proposal: Readonly<Record<string, unknown>> | undefined }> | undefined => {
      try {
        const fields = ownDataFields(input);
        if (!fields) return undefined;
        const proposal = preview && record(fields.record) ? ownDataFields(fields.record) : undefined;
        if (preview
          ? Object.keys(fields).length !== 1 || !proposal || (resource === "promotion"
            ? Object.keys(proposal).length !== 1 || !validResourceId(proposal.leadId)
            : !validRecordCreateInput(proposal, resource))
          : Object.keys(fields).length !== 3 || !uuid(fields.preview_id) || !uuid(fields.idempotency_key)
            || typeof fields.approval_receipt !== "string" || !/^[A-Za-z0-9_-]{43}$/u.test(fields.approval_receipt)) return undefined;
        const body = JSON.stringify(proposal ? { record: proposal } : fields);
        return new TextEncoder().encode(body).byteLength <= 16_384 ? { body, proposal } : undefined;
      } catch { return undefined; }
    })();
    if (!wire) return failure(400, "invalid_request");
    const { proposal } = wire;
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/u.test(token)) return failure(401, "authorization_required");
      const response = await request(`${origin}/api/agent/${resource === "promotion" ? "leads/promotion" : `${resource}/create`}-${preview ? "preview" : "execute"}?api_version=v1`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
        body: wire.body, redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 32_768);
      if (!response.ok) return !preview && response.status >= 500 ? failure(response.status, "execution_ambiguous") : recordCreateFailure(response.status, body);
      const projected = proposal ? resource === "promotion"
        ? leadPromotionPreviewResponse(body, typeof proposal.leadId === "string" ? proposal.leadId : "")
        : recordCreatePreviewResponse(body, resource, proposal)
        : recordCreateExecutionResponse(body, resource === "promotion" ? "customers" : resource);
      return projected && response.status === (preview ? 200 : 201)
        ? { status: response.status, body: projected } : failure(502, preview ? "invalid_response" : "execution_ambiguous");
    } catch { return failure(503, preview ? "request_unavailable" : "execution_ambiguous"); }
  };
  const recordCreateStatus = async (input: CustomerUpdateStatusQuery, resource: CrmResource | "promotion"): Promise<CanonicalResult> => {
    if (!record(input) || Object.keys(input).length !== 2 || !uuid(input.preview_id) || !uuid(input.idempotency_key)) return failure(400, "invalid_request");
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/u.test(token)) return failure(401, "authorization_required");
      const parameters = new URLSearchParams({ api_version: "v1", preview_id: input.preview_id, idempotency_key: input.idempotency_key });
      const response = await requestRead(`${origin}/api/agent/${resource === "promotion" ? "leads/promotion" : `${resource}/create`}-status?${parameters.toString()}`, {
        method: "GET", headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 32_768);
      if (!response.ok) return recordCreateFailure(response.status, body);
      const projected = recordCreateStatusResponse(body, resource === "promotion" ? "customers" : resource, input.preview_id);
      return projected && response.status === 200 ? { status: response.status, body: projected } : failure(502, "invalid_response");
    } catch { return failure(503, "request_unavailable"); }
  };
  const writeExpense = async (command: ExpenseWriteInvocation): Promise<CanonicalResult> => {
    if (!validExpenseWriteInvocation(command)) return failure(400, "invalid_request");
    const { phase, operation, input } = command;
    const isStatus = phase === "status";
    const isExecute = phase === "execute";
    const serialized = isStatus ? "" : ((): string => {
      try { return JSON.stringify(input); } catch { return ""; }
    })();
    if (!isStatus && (!serialized || new TextEncoder().encode(serialized).byteLength > 16_384)) return failure(400, "invalid_request");
    const query = phase === "status"
      ? new URLSearchParams({ api_version: "v1", preview_id: input.preview_id, idempotency_key: input.idempotency_key })
      : new URLSearchParams({ api_version: "v1" });
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/u.test(token)) return failure(401, "authorization_required");
      const response = await (isStatus ? requestRead : request)(`${origin}/api/agent/expenses/${operation}-${phase}?${query.toString()}`, {
        method: isStatus ? "GET" : "POST",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json",
          ...(isStatus ? {} : { "Content-Type": "application/json" }) },
        ...(isStatus ? {} : { body: serialized }), redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 32_768);
      if (!response.ok) {
        if (isExecute && response.status >= 500) return failure(response.status, "execution_ambiguous");
        const error = agentFailure(response.status, body, false);
        // Reconciliation uses the original preview and idempotency key. Keep upstream error references private.
        return { status: response.status, body: { error: {
          code: error.code, request_id: crypto.randomUUID(), retryable: error.retryable,
        } } };
      }
      const projected = phase === "preview" ? expenseWritePreviewResponse(body, operation, "resource_id" in input ? input.resource_id : null)
        : phase === "execute" ? expenseWriteExecutionResponse(body, input.preview_id)
          : expenseWriteStatusResponse(body, operation, input.preview_id);
      const expectedStatus = isExecute && operation === "create" ? 201 : 200;
      return projected && response.status === expectedStatus
        ? { status: response.status, body: projected } : failure(502, isExecute ? "execution_ambiguous" : "invalid_response");
    } catch { return failure(503, isExecute ? "execution_ambiguous" : "request_unavailable"); }
  };
  const quoteCreate = async (input: unknown, preview: boolean): Promise<CanonicalResult> => {
    if (!record(input) || (preview
      ? Object.keys(input).length !== 1 || !record(input.quote)
      : Object.keys(input).length !== 3 || !uuid(input.preview_id) || !uuid(input.idempotency_key)
        || typeof input.approval_receipt !== "string" || !/^[A-Za-z0-9_-]{43}$/u.test(input.approval_receipt))) return failure(400, "invalid_request");
    const serialized = ((): string => { try { return JSON.stringify(input); } catch { return ""; } })();
    if (!serialized) return failure(400, "invalid_request");
    if (new TextEncoder().encode(serialized).byteLength > 16_384) return failure(400, "invalid_request");
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/u.test(token)) return failure(401, "authorization_required");
      const response = await request(`${origin}/api/agent/quotes/${preview ? "create-preview" : "create-execute"}?api_version=v1`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
        body: serialized, redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 32_768);
      if (!response.ok) return !preview && response.status >= 500 ? failure(response.status, "execution_ambiguous") : { status: response.status, body };
      const projected = preview ? quoteCreatePreviewResponse(body) : quoteCreateExecutionResponse(body);
      return projected && response.status === (preview ? 200 : 201) ? { status: response.status, body: projected }
        : failure(502, preview ? "invalid_response" : "execution_ambiguous");
    } catch { return failure(503, preview ? "request_unavailable" : "execution_ambiguous"); }
  };
  const quoteStatus = async (input: CustomerUpdateStatusQuery, operation: "create" | "update"): Promise<CanonicalResult> => {
    if (!record(input) || Object.keys(input).length !== 2 || !uuid(input.preview_id) || !uuid(input.idempotency_key)) return failure(400, "invalid_request");
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/u.test(token)) return failure(401, "authorization_required");
      const parameters = new URLSearchParams({ api_version: "v1", preview_id: input.preview_id, idempotency_key: input.idempotency_key });
      const response = await requestRead(`${origin}/api/agent/quotes/${operation}-status?${parameters.toString()}`, {
        method: "GET", headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 32_768);
      if (!response.ok) return { status: response.status, body };
      const projected = operation === "create" ? quoteCreateStatusResponse(body, input.preview_id) : quoteUpdateStatusResponse(body, input.preview_id);
      return projected && response.status === 200 ? { status: response.status, body: projected } : failure(502, "invalid_response");
    } catch { return failure(503, "request_unavailable"); }
  };
  const quoteUpdate = async (input: unknown, preview: boolean): Promise<CanonicalResult> => {
    if (!record(input) || (preview
      ? Object.keys(input).length !== 2 || !validResourceId(input.resource_id) || !record(input.quote)
      : Object.keys(input).length !== 3 || !uuid(input.preview_id) || !uuid(input.idempotency_key)
        || typeof input.approval_receipt !== "string" || !/^[A-Za-z0-9_-]{43}$/u.test(input.approval_receipt))) return failure(400, "invalid_request");
    const serialized = ((): string => { try { return JSON.stringify(input); } catch { return ""; } })();
    if (!serialized || new TextEncoder().encode(serialized).byteLength > 16_384) return failure(400, "invalid_request");
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/u.test(token)) return failure(401, "authorization_required");
      const response = await request(`${origin}/api/agent/quotes/update-${preview ? "preview" : "execute"}?api_version=v1`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
        body: serialized, redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 32_768);
      if (!response.ok) return !preview && response.status >= 500 ? failure(response.status, "execution_ambiguous") : { status: response.status, body };
      const projected = preview && "resource_id" in input && typeof input.resource_id === "string"
        ? quoteUpdatePreviewResponse(body, input.resource_id) : quoteUpdateExecutionResponse(body);
      return projected && response.status === 200 ? { status: response.status, body: projected }
        : failure(502, preview ? "invalid_response" : "execution_ambiguous");
    } catch { return failure(503, preview ? "request_unavailable" : "execution_ambiguous"); }
  };
  const quoteLifecycle = async (input: unknown, preview: boolean, action: "accept" | "decline"): Promise<CanonicalResult> => {
    if (!record(input) || (preview
      ? Object.keys(input).length !== 1 || !validResourceId(input.resource_id)
      : Object.keys(input).length !== 3 || !uuid(input.preview_id) || !uuid(input.idempotency_key)
        || typeof input.approval_receipt !== "string" || !/^[A-Za-z0-9_-]{43}$/u.test(input.approval_receipt))) return failure(400, "invalid_request");
    const payload = preview ? { resource_id: input.resource_id }
      : { preview_id: input.preview_id, approval_receipt: input.approval_receipt, idempotency_key: input.idempotency_key };
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/u.test(token)) return failure(401, "authorization_required");
      const response = await request(`${origin}/api/agent/quotes/${action}-${preview ? "preview" : "execute"}?api_version=v1`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify(payload), redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 32_768);
      if (!response.ok) return !preview && response.status >= 500 ? failure(response.status, "execution_ambiguous") : { status: response.status, body };
      const projected = preview && "resource_id" in input && typeof input.resource_id === "string"
        ? action === "accept" ? quoteAcceptPreviewResponse(body, input.resource_id) : quoteDeclinePreviewResponse(body, input.resource_id)
        : action === "accept" ? quoteAcceptExecutionResponse(body) : quoteDeclineExecutionResponse(body);
      return projected && response.status === 200 ? { status: response.status, body: projected }
        : failure(502, preview ? "invalid_response" : "execution_ambiguous");
    } catch { return failure(503, preview ? "request_unavailable" : "execution_ambiguous"); }
  };
  const quoteLifecycleStatus = async (input: CustomerUpdateStatusQuery, action: "accept" | "decline"): Promise<CanonicalResult> => {
    if (!record(input) || Object.keys(input).length !== 2 || !uuid(input.preview_id) || !uuid(input.idempotency_key)) return failure(400, "invalid_request");
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/u.test(token)) return failure(401, "authorization_required");
      const parameters = new URLSearchParams({ api_version: "v1", preview_id: input.preview_id, idempotency_key: input.idempotency_key });
      const response = await requestRead(`${origin}/api/agent/quotes/${action}-status?${parameters.toString()}`, {
        method: "GET", headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 32_768);
      if (!response.ok) return { status: response.status, body };
      const projected = action === "accept" ? quoteAcceptStatusResponse(body, input.preview_id)
        : quoteDeclineStatusResponse(body, input.preview_id);
      return projected && response.status === 200 ? { status: response.status, body: projected } : failure(502, "invalid_response");
    } catch { return failure(503, "request_unavailable"); }
  };
  const paymentReceived = async (input: unknown, mode: "preview" | "execute" | "status"): Promise<CanonicalResult> => {
    if (!record(input)) return failure(400, "invalid_request");
    const preview = mode === "preview";
    const execute = mode === "execute";
    const required = preview ? ["payment_id"]
      : execute ? ["preview_id", "idempotency_key", "approval_receipt"] : ["preview_id", "idempotency_key"];
    const keys = Object.keys(input);
    if (keys.length !== required.length || !keys.every(key => required.includes(key))) return failure(400, "invalid_request");
    if (preview ? !validReceivedPaymentId(input.payment_id)
      : !uuid(input.preview_id) || !uuid(input.idempotency_key)
      || (execute && (typeof input.approval_receipt !== "string" || !/^[A-Za-z0-9_-]{43}$/u.test(input.approval_receipt)))) {
      return failure(400, "invalid_request");
    }
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/u.test(token)) return failure(401, "authorization_required");
      const parameters = new URLSearchParams({ api_version: "v1" });
      const previewId = typeof input.preview_id === "string" ? input.preview_id : "";
      const key = typeof input.idempotency_key === "string" ? input.idempotency_key : "";
      if (mode === "status") {
        parameters.set("preview_id", previewId);
        parameters.set("idempotency_key", key);
      }
      const payload = preview ? { payment_id: input.payment_id }
        : { preview_id: previewId, idempotency_key: key, approval_receipt: input.approval_receipt };
      const url = `${origin}/api/agent/payments/mark-received-${mode}?${parameters.toString()}`;
      const headers = { Authorization: `Bearer ${token}`, Accept: "application/json" };
      // Execution may wait for both provider calls, receipt and review request, after committing.
      const init = { redirect: "error" as const, signal: AbortSignal.timeout(execute ? 30_000 : 15_000) };
      const response = mode === "status" ? await requestRead(url, { ...init, method: "GET", headers })
        : await request(url, { ...init, method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const body = await boundedResponse(response, 32_768).catch(() => undefined);
      const protectedValues = execute && typeof input.approval_receipt === "string" ? [token, input.approval_receipt] : [token];
      if (!response.ok) {
        const error = agentFailure(response.status, body, false);
        if (execute && (response.status >= 500 || error.code === "internal_error")) {
          return failure(response.status >= 500 ? response.status : 503, "execution_ambiguous");
        }
        // Upstream error references can contain credential fragments. Reconciliation uses the preview ID and idempotency key.
        return { status: response.status, body: { error: {
          code: error.code, request_id: crypto.randomUUID(), retryable: !execute && error.retryable,
        } } };
      }
      const projected = preview ? paymentReceivedPreviewResponse(body, String(input.payment_id)) : paymentReceivedOutcomeResponse(body, previewId);
      return projected && !containsProtectedValue(projected, protectedValues) && (response.status === 200 || (execute && response.status === 202))
        ? { status: response.status, body: { data: projected.data, meta: { ...projected.meta, request_id: crypto.randomUUID() } } }
        : failure(502, execute ? "execution_ambiguous" : "invalid_response");
    } catch { return failure(503, execute ? "execution_ambiguous" : "request_unavailable"); }
  };
  const serviceCreate = async (input: unknown, preview: boolean): Promise<CanonicalResult> => {
    if (!record(input) || (preview
      ? Object.keys(input).length !== 1 || !record(input.service) || !validResourceId(input.service.customerId)
      : Object.keys(input).length !== 3 || !uuid(input.preview_id) || !uuid(input.idempotency_key)
        || typeof input.approval_receipt !== "string" || !/^[A-Za-z0-9_-]{43}$/u.test(input.approval_receipt))) return failure(400, "invalid_request");
    const serialized = ((): string => { try { return JSON.stringify(input); } catch { return ""; } })();
    if (!serialized || new TextEncoder().encode(serialized).byteLength > 16_384) return failure(400, "invalid_request");
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/u.test(token)) return failure(401, "authorization_required");
      const response = await request(`${origin}/api/agent/services/create-${preview ? "preview" : "execute"}?api_version=v1`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
        body: serialized, redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 32_768);
      if (!response.ok) return !preview && response.status >= 500 ? failure(response.status, "execution_ambiguous") : { status: response.status, body };
      const projected = preview && "service" in input && record(input.service) && typeof input.service.customerId === "string"
        ? serviceCreatePreviewResponse(body, input.service.customerId) : serviceCreateExecutionResponse(body);
      return projected && response.status === (preview ? 200 : 201) ? { status: response.status, body: projected }
        : failure(502, preview ? "invalid_response" : "execution_ambiguous");
    } catch { return failure(503, preview ? "request_unavailable" : "execution_ambiguous"); }
  };
  const serviceCreateStatus = async (input: CustomerUpdateStatusQuery): Promise<CanonicalResult> => {
    if (!record(input) || Object.keys(input).length !== 2 || !uuid(input.preview_id) || !uuid(input.idempotency_key)) return failure(400, "invalid_request");
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/u.test(token)) return failure(401, "authorization_required");
      const parameters = new URLSearchParams({ api_version: "v1", preview_id: input.preview_id, idempotency_key: input.idempotency_key });
      const response = await requestRead(`${origin}/api/agent/services/create-status?${parameters.toString()}`, {
        method: "GET", headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 32_768);
      if (!response.ok) return { status: response.status, body };
      const projected = serviceCreateStatusResponse(body, input.preview_id);
      return projected && response.status === 200 ? { status: response.status, body: projected } : failure(502, "invalid_response");
    } catch { return failure(503, "request_unavailable"); }
  };
  const serviceUpdate = async (input: unknown, preview: boolean): Promise<CanonicalResult> => {
    if (!record(input) || (preview
      ? Object.keys(input).length !== 2 || !validResourceId(input.resource_id) || !record(input.service)
      : Object.keys(input).length !== 3 || !uuid(input.preview_id) || !uuid(input.idempotency_key)
        || typeof input.approval_receipt !== "string" || !/^[A-Za-z0-9_-]{43}$/u.test(input.approval_receipt))) return failure(400, "invalid_request");
    const serialized = ((): string => { try { return JSON.stringify(input); } catch { return ""; } })();
    if (!serialized || new TextEncoder().encode(serialized).byteLength > 16_384) return failure(400, "invalid_request");
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/u.test(token)) return failure(401, "authorization_required");
      const response = await request(`${origin}/api/agent/services/update-${preview ? "preview" : "execute"}?api_version=v1`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
        body: serialized, redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 32_768);
      if (!response.ok) return !preview && response.status >= 500 ? failure(response.status, "execution_ambiguous") : { status: response.status, body };
      const projected = preview && "resource_id" in input && typeof input.resource_id === "string"
        ? serviceUpdatePreviewResponse(body, input.resource_id) : serviceUpdateExecutionResponse(body);
      return projected && response.status === 200 ? { status: response.status, body: projected }
        : failure(502, preview ? "invalid_response" : "execution_ambiguous");
    } catch { return failure(503, preview ? "request_unavailable" : "execution_ambiguous"); }
  };
  const serviceUpdateStatus = async (input: CustomerUpdateStatusQuery): Promise<CanonicalResult> => {
    if (!record(input) || Object.keys(input).length !== 2 || !uuid(input.preview_id) || !uuid(input.idempotency_key)) return failure(400, "invalid_request");
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/u.test(token)) return failure(401, "authorization_required");
      const parameters = new URLSearchParams({ api_version: "v1", preview_id: input.preview_id, idempotency_key: input.idempotency_key });
      const response = await requestRead(`${origin}/api/agent/services/update-status?${parameters.toString()}`, {
        method: "GET", headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 32_768);
      if (!response.ok) return { status: response.status, body };
      const projected = serviceUpdateStatusResponse(body, input.preview_id);
      return projected && response.status === 200 ? { status: response.status, body: projected } : failure(502, "invalid_response");
    } catch { return failure(503, "request_unavailable"); }
  };
  const serviceLifecycle = async (input: unknown, preview: boolean, action: "transition" | "deliver"): Promise<CanonicalResult> => {
    if (!record(input) || (preview
      ? !validResourceId(input.resource_id) || (action === "transition"
        ? Object.keys(input).length !== 2 || typeof input.status !== "string"
          || !["backlog", "in_progress", "executed", "cancelled"].includes(input.status)
        : Object.keys(input).length !== 1)
      : Object.keys(input).length !== 3 || !uuid(input.preview_id) || !uuid(input.idempotency_key)
        || typeof input.approval_receipt !== "string" || !/^[A-Za-z0-9_-]{43}$/u.test(input.approval_receipt))) return failure(400, "invalid_request");
    const serialized = ((): string => { try { return JSON.stringify(input); } catch { return ""; } })();
    if (!serialized || new TextEncoder().encode(serialized).byteLength > 16_384) return failure(400, "invalid_request");
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/u.test(token)) return failure(401, "authorization_required");
      const response = await request(`${origin}/api/agent/services/${action}-${preview ? "preview" : "execute"}?api_version=v1`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
        body: serialized, redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 32_768);
      if (!response.ok) return !preview && response.status >= 500 ? failure(response.status, "execution_ambiguous") : { status: response.status, body };
      const projected = preview && "resource_id" in input && typeof input.resource_id === "string"
        ? action === "deliver" ? serviceDeliveryPreviewResponse(body, input.resource_id)
          : serviceTransitionPreviewResponse(body, input.resource_id, String(input.status))
        : action === "deliver" ? serviceDeliveryExecutionResponse(body) : serviceTransitionExecutionResponse(body);
      return projected && response.status === 200 ? { status: 200, body: projected }
        : failure(502, preview ? "invalid_response" : "execution_ambiguous");
    } catch { return failure(503, preview ? "request_unavailable" : "execution_ambiguous"); }
  };
  const serviceLifecycleStatus = async (input: CustomerUpdateStatusQuery, action: "transition" | "deliver"): Promise<CanonicalResult> => {
    if (!record(input) || Object.keys(input).length !== 2 || !uuid(input.preview_id) || !uuid(input.idempotency_key)) return failure(400, "invalid_request");
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/u.test(token)) return failure(401, "authorization_required");
      const parameters = new URLSearchParams({ api_version: "v1", preview_id: input.preview_id, idempotency_key: input.idempotency_key });
      const response = await requestRead(`${origin}/api/agent/services/${action}-status?${parameters.toString()}`, {
        method: "GET", headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 32_768);
      if (!response.ok) return { status: response.status, body };
      const projected = action === "deliver" ? serviceDeliveryStatusResponse(body, input.preview_id)
        : serviceTransitionStatusResponse(body, input.preview_id);
      return projected && response.status === 200 ? { status: 200, body: projected } : failure(502, "invalid_response");
    } catch { return failure(503, "request_unavailable"); }
  };
  const serviceDepositPost = async (input: unknown, preview: boolean): Promise<CanonicalResult> => {
    const proposal = preview && validServiceDepositPreview(input) ? input : undefined;
    const approval = !preview && record(input) && Object.keys(input).length === 3
      && ["preview_id", "idempotency_key", "approval_receipt"].every((key) => Object.hasOwn(input, key)) && uuid(input.preview_id) && uuid(input.idempotency_key)
      && typeof input.approval_receipt === "string" && /^[A-Za-z0-9_-]{43}$/u.test(input.approval_receipt)
      ? { preview_id: input.preview_id, approval_receipt: input.approval_receipt, idempotency_key: input.idempotency_key } : undefined;
    const payload = proposal ? { resource_id: proposal.resource_id, deposit_amount: proposal.deposit_amount,
      due_at: proposal.due_at, due_text: proposal.due_text, memo: proposal.memo } : approval;
    if (!payload) return failure(400, "invalid_request");
    const serialized = JSON.stringify(payload);
    if (new TextEncoder().encode(serialized).byteLength > 16_384) return failure(400, "invalid_request");
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/u.test(token)) return failure(401, "authorization_required");
      const secrets = approval ? [token, approval.approval_receipt] : [token];
      const response = await request(`${origin}/api/agent/services/deposit-${preview ? "preview" : "execute"}?api_version=v1`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
        body: serialized, redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 32_768).catch(() => undefined);
      // An unrecognized or invalid execute reply cannot establish absence of effects.
      if (!response.ok) return depositFailure(response.status, body, !preview, secrets);
      const projected = proposal && response.status === 200 ? serviceDepositPreviewResponse(body, proposal)
        : approval ? serviceDepositExecutionResponse(body, approval.preview_id, response.status) : undefined;
      return projected && !containsProtectedValue(projected, secrets) ? { status: response.status, body: projected }
        : failure(502, preview ? "invalid_response" : "execution_ambiguous");
    } catch { return failure(503, preview ? "request_unavailable" : "execution_ambiguous"); }
  };
  const serviceDepositStatus = async (input: CustomerUpdateStatusQuery): Promise<CanonicalResult> => {
    if (!record(input) || Object.keys(input).length !== 2 || !Object.hasOwn(input, "preview_id") || !Object.hasOwn(input, "idempotency_key")
      || !uuid(input.preview_id) || !uuid(input.idempotency_key)) return failure(400, "invalid_request");
    try {
      const token = await dependencies.getAccessToken(origin);
      if (!token || /\s/u.test(token)) return failure(401, "authorization_required");
      const parameters = new URLSearchParams({ api_version: "v1", preview_id: input.preview_id, idempotency_key: input.idempotency_key });
      const response = await requestRead(`${origin}/api/agent/services/deposit-status?${parameters.toString()}`, {
        method: "GET", headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      const body = await boundedResponse(response, 32_768).catch(() => undefined);
      if (!response.ok) return depositFailure(response.status, body, false, [token]);
      const projected = serviceDepositStatusResponse(body, input.preview_id);
      return projected && response.status === 200 && !containsProtectedValue(projected, [token])
        ? { status: response.status, body: projected } : failure(502, "invalid_response");
    } catch { return failure(503, "request_unavailable"); }
  };

  return Object.freeze({
    communications,
    serviceHistory,
    servicePayments,
    receivedPaymentSummary,
    bookingSummary,
    bookingCapabilities,
    taxReport,
    marginReport,
    salesReport,
    operatingExpenseReport,
    list: (resource: ReadResource, options: ListOptions = {}): Promise<CanonicalResult> => read(resource, null, options),
    get: (resource: ReadResource, id: string, options: ReadOptions = {}): Promise<CanonicalResult> => read(resource, id, options),
    writeExpense,
    previewCustomerUpdate: (input: CustomerUpdatePreview): Promise<CanonicalResult> => write(input, true, "customers"),
    executeCustomerUpdate: (input: CustomerUpdateExecution): Promise<CanonicalResult> => write(input, false, "customers"),
    customerUpdateStatus: (input: CustomerUpdateStatusQuery): Promise<CanonicalResult> => updateStatus(input, "customers"),
    previewLeadUpdate: (input: CustomerUpdatePreview): Promise<CanonicalResult> => write(input, true, "leads"),
    executeLeadUpdate: (input: CustomerUpdateExecution): Promise<CanonicalResult> => write(input, false, "leads"),
    leadUpdateStatus: (input: CustomerUpdateStatusQuery): Promise<CanonicalResult> => updateStatus(input, "leads"),
    previewCustomerCreate: (input: RecordCreatePreview): Promise<CanonicalResult> => recordCreate(input, true, "customers"),
    executeCustomerCreate: (input: CustomerUpdateExecution): Promise<CanonicalResult> => recordCreate(input, false, "customers"),
    customerCreateStatus: (input: CustomerUpdateStatusQuery): Promise<CanonicalResult> => recordCreateStatus(input, "customers"),
    previewLeadCreate: (input: RecordCreatePreview): Promise<CanonicalResult> => recordCreate(input, true, "leads"),
    executeLeadCreate: (input: CustomerUpdateExecution): Promise<CanonicalResult> => recordCreate(input, false, "leads"),
    leadCreateStatus: (input: CustomerUpdateStatusQuery): Promise<CanonicalResult> => recordCreateStatus(input, "leads"),
    previewLeadPromotion: (input: LeadPromotionPreview): Promise<CanonicalResult> => recordCreate(input, true, "promotion"),
    executeLeadPromotion: (input: CustomerUpdateExecution): Promise<CanonicalResult> => recordCreate(input, false, "promotion"),
    leadPromotionStatus: (input: CustomerUpdateStatusQuery): Promise<CanonicalResult> => recordCreateStatus(input, "promotion"),
    previewQuoteCreate: (input: QuoteCreatePreview): Promise<CanonicalResult> => quoteCreate(input, true),
    executeQuoteCreate: (input: CustomerUpdateExecution): Promise<CanonicalResult> => quoteCreate(input, false),
    quoteCreateStatus: (input: CustomerUpdateStatusQuery): Promise<CanonicalResult> => quoteStatus(input, "create"),
    previewQuoteUpdate: (input: QuoteUpdatePreview): Promise<CanonicalResult> => quoteUpdate(input, true),
    executeQuoteUpdate: (input: CustomerUpdateExecution): Promise<CanonicalResult> => quoteUpdate(input, false),
    quoteUpdateStatus: (input: CustomerUpdateStatusQuery): Promise<CanonicalResult> => quoteStatus(input, "update"),
    previewQuoteAccept: (input: QuoteAcceptPreview): Promise<CanonicalResult> => quoteLifecycle(input, true, "accept"),
    executeQuoteAccept: (input: CustomerUpdateExecution): Promise<CanonicalResult> => quoteLifecycle(input, false, "accept"),
    quoteAcceptStatus: (input: CustomerUpdateStatusQuery): Promise<CanonicalResult> => quoteLifecycleStatus(input, "accept"),
    previewQuoteDecline: (input: QuoteAcceptPreview): Promise<CanonicalResult> => quoteLifecycle(input, true, "decline"),
    executeQuoteDecline: (input: CustomerUpdateExecution): Promise<CanonicalResult> => quoteLifecycle(input, false, "decline"),
    quoteDeclineStatus: (input: CustomerUpdateStatusQuery): Promise<CanonicalResult> => quoteLifecycleStatus(input, "decline"),
    previewPaymentReceived: (input: PaymentReceivedPreview): Promise<CanonicalResult> => paymentReceived(input, "preview"),
    executePaymentReceived: (input: CustomerUpdateExecution): Promise<CanonicalResult> => paymentReceived(input, "execute"),
    paymentReceivedStatus: (input: CustomerUpdateStatusQuery): Promise<CanonicalResult> => paymentReceived(input, "status"),
    previewServiceCreate: (input: ServiceCreatePreview): Promise<CanonicalResult> => serviceCreate(input, true),
    executeServiceCreate: (input: CustomerUpdateExecution): Promise<CanonicalResult> => serviceCreate(input, false),
    serviceCreateStatus,
    previewServiceUpdate: (input: ServiceUpdatePreview): Promise<CanonicalResult> => serviceUpdate(input, true),
    executeServiceUpdate: (input: CustomerUpdateExecution): Promise<CanonicalResult> => serviceUpdate(input, false),
    serviceUpdateStatus,
    previewServiceTransition: (input: ServiceTransitionPreview): Promise<CanonicalResult> => serviceLifecycle(input, true, "transition"),
    executeServiceTransition: (input: CustomerUpdateExecution): Promise<CanonicalResult> => serviceLifecycle(input, false, "transition"),
    serviceTransitionStatus: (input: CustomerUpdateStatusQuery): Promise<CanonicalResult> => serviceLifecycleStatus(input, "transition"),
    previewServiceDelivery: (input: QuoteAcceptPreview): Promise<CanonicalResult> => serviceLifecycle(input, true, "deliver"),
    executeServiceDelivery: (input: CustomerUpdateExecution): Promise<CanonicalResult> => serviceLifecycle(input, false, "deliver"),
    serviceDeliveryStatus: (input: CustomerUpdateStatusQuery): Promise<CanonicalResult> => serviceLifecycleStatus(input, "deliver"),
    previewServiceDeposit: (input: ServiceDepositPreview): Promise<CanonicalResult> => serviceDepositPost(input, true),
    executeServiceDeposit: (input: CustomerUpdateExecution): Promise<CanonicalResult> => serviceDepositPost(input, false),
    serviceDepositStatus,
  });
};
