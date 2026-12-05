import { correlationReference } from "./agent-error.js";
import { isUuid } from "./uuid.js";

type Data = Readonly<Record<string, unknown>>;
const record = (value: unknown): value is Data => typeof value === "object" && value !== null && !Array.isArray(value);
const exact = (value: unknown, required: readonly string[], optional: readonly string[] = []): value is Data =>
  record(value) && required.every(key => Object.hasOwn(value, key)) && Object.keys(value).every(key => required.includes(key) || optional.includes(key));
const baseKeys = ["version", "payment_id"];
const dispositions = ["eligible", "suppressed", "already_completed", "unavailable"];
const reasons = ["not_open", "manual_confirmation_required", "original_collector_required", "canonical_evidence_unavailable", "communication_unavailable"];
const financialStates = ["received", "already_received", "not_applied", "pending", "ambiguous"];
const taxStates = ["finalized", "already_finalized", "not_applied", "pending", "ambiguous"];
const deliveryStates = ["accepted", "already_completed", "suppressed", "not_attempted", "failed", "pending", "ambiguous"];
const currencyCodes = new Set(Intl.supportedValuesOf("currency"));
const oneOf = (value: unknown, values: readonly string[]): value is string => typeof value === "string" && values.includes(value);
const opaque = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{16,128}$/u.test(value);
const minor = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const timestamp = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/u.test(value)) return false;
  const instant = new Date(value);
  return Number.isFinite(instant.getTime()) && instant.toISOString() === (value.length === 20 ? `${value.slice(0, -1)}.000Z` : value);
};
const calendarDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(value)
  && timestamp(`${value}T00:00:00Z`);
const displayTimeZone = (value: unknown): value is string => {
  if (typeof value !== "string" || value.length > 128 || !/^[A-Za-z][A-Za-z0-9_+/-]*$/u.test(value)) return false;
  try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; }
};

/** Validate the existing canonical payment identity without extracting a selectable tenant. */
export const validReceivedPaymentId = (value: unknown): value is string => {
  if (typeof value !== "string" || value.length > 520 || !/^pay1\.[0-9a-f]{64}\..+$/u.test(value)) return false;
  const encoded = value.slice(70);
  try {
    const native = decodeURIComponent(encoded);
    return native.length > 0 && native.length <= 128 && native.trim() === native && encodeURIComponent(native) === encoded;
  } catch { return false; }
};

const envelope = (value: unknown): Readonly<{ data: Data; meta: Data }> | undefined =>
  record(value) && record(value.data) && record(value.meta) && value.meta.contract_version === "v1"
    ? { data: value.data, meta: { contract_version: "v1", request_id: correlationReference(value.meta.request_id) } } : undefined;

const moneyValid = (value: unknown): boolean => {
  if (!exact(value, ["currency", "scale", "subtotal_minor", "tax_total_minor", "total_minor"]) || typeof value.currency !== "string"
    || !currencyCodes.has(value.currency) || value.scale !== 2
    || !minor(value.subtotal_minor) || !minor(value.tax_total_minor) || !minor(value.total_minor)
    || BigInt(value.subtotal_minor) + BigInt(value.tax_total_minor) !== BigInt(value.total_minor)) return false;
  return new Intl.NumberFormat("en", { style: "currency", currency: value.currency }).resolvedOptions().maximumFractionDigits === 2;
};
const taxValid = (value: unknown): boolean => exact(value, ["mode", "effective_date", "snapshot_state", "effect"])
  && oneOf(value.mode, ["off", "manual", "automatic"]) && calendarDate(value.effective_date)
  && oneOf(value.snapshot_state, ["frozen", "unfrozen"]) && value.effect === "finalize";
const communicationNames = ["receipt", "review_request"];
const previewEffect = (value: unknown): boolean => {
  if (!record(value)) return false;
  return value.disposition === "eligible"
    ? exact(value, ["disposition", "recipient_binding", "content_binding"]) && opaque(value.recipient_binding) && opaque(value.content_binding)
    : exact(value, ["disposition"]) && oneOf(value.disposition, ["suppressed", "already_completed"]);
};

/** Read only the closed payment-received preview bound to the original payment handle. */
export const paymentReceivedPreviewResponse = (value: unknown, expectedPayment: string): Readonly<{ data: Data; meta: Data }> | undefined => {
  const result = envelope(value);
  if (result?.data.version !== 1 || result.data.payment_id !== expectedPayment || !validReceivedPaymentId(result.data.payment_id)) return undefined;
  const { data } = result;
  const common = [...baseKeys, "eligibility"];
  if (data.eligibility === "already_received") return exact(data, common) ? result : undefined;
  if (data.eligibility === "ineligible" && oneOf(data.reason, reasons)) {
    if (data.reason !== "communication_unavailable") return exact(data, [...common, "reason"]) ? result : undefined;
    const messages = data.communications;
    if (!exact(data, [...common, "reason", "communications"]) || !exact(messages, communicationNames)) return undefined;
    const effects = Object.values(messages);
    return effects.every(effect => exact(effect, ["disposition"]) && oneOf(effect.disposition, dispositions))
      && effects.some(effect => record(effect) && effect.disposition === "unavailable") ? result : undefined;
  }
  if (data.eligibility !== "eligible" || !exact(data, [...common, "preview_id", "source_version", "expires_at", "status_before", "status_after",
    "received_at", "time_zone", "money", "tax", "communications"]) || !isUuid(data.preview_id) || !opaque(data.source_version)
    || !timestamp(data.expires_at) || data.status_before !== "sent" || data.status_after !== "received" || !timestamp(data.received_at)
    || !displayTimeZone(data.time_zone) || !moneyValid(data.money) || !taxValid(data.tax) || !exact(data.communications, communicationNames)
    || !Object.values(data.communications).every(previewEffect)) return undefined;
  return result;
};

/** Read one closed outcome tied to the caller's original approved preview. */
export const paymentReceivedOutcomeResponse = (value: unknown, expectedPreview: string): Readonly<{ data: Data; meta: Data }> | undefined => {
  const result = envelope(value);
  if (!result) return undefined;
  const { data } = result;
  if (!exact(data, [...baseKeys, "preview_id", "source_version", "operation_id", "financial_state", "tax_state", "communications"],
    ["received_at", "audit_reference"]) || data.version !== 1 || !validReceivedPaymentId(data.payment_id)
    || data.preview_id !== expectedPreview.toLowerCase() || !opaque(data.source_version) || !opaque(data.operation_id)
    || !oneOf(data.financial_state, financialStates) || !oneOf(data.tax_state, taxStates)
    || !exact(data.communications, communicationNames) || !Object.values(data.communications).every(effect => exact(effect, ["state"]) && oneOf(effect.state, deliveryStates))
    || (Object.hasOwn(data, "audit_reference") && !opaque(data.audit_reference))) return undefined;
  const received = data.financial_state === "received" || data.financial_state === "already_received";
  if (Object.hasOwn(data, "received_at") ? !received || !timestamp(data.received_at) : data.financial_state === "received") return undefined;
  return result;
};
