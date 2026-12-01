import { correlationReference } from "./agent-error.js";

export const salesReportModes = Object.freeze(["cohort", "activity"] as const);
export type SalesReportOptions = Readonly<{
  mode?: typeof salesReportModes[number]; start_date?: string; end_date?: string; currency?: string;
  sort_dir?: "asc" | "desc"; page_size?: number; cursor?: string; export?: true;
}>;

const allowed = Object.freeze(["mode", "start_date", "end_date", "currency", "sort_dir", "page_size", "cursor", "export"]);
const metricKeys = Object.freeze(["billed_minor", "received_minor", "refunded_minor", "credited_minor", "net_collected_minor",
  "tax_minor", "reserved_minor", "outstanding_minor", "unapplied_minor"]);
const record = (value: unknown): value is Readonly<Record<string, unknown>> => typeof value === "object" && value !== null && !Array.isArray(value);
const integer = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value);
const count = (value: unknown): value is number => integer(value) && value >= 0;
const amount = (value: unknown): boolean => value === null || integer(value);
const currency = (value: unknown): value is string => typeof value === "string" && /^[A-Z]{3}$/u.test(value);
const id = (value: unknown): value is string => typeof value === "string" && /^sale1\.[A-Za-z0-9_-]{43}$/u.test(value);
const cursor = (value: unknown): value is string => typeof value === "string" && value.length <= 2048 && /^[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+$/u.test(value);
const instant = (value: unknown): value is string => typeof value === "string" && value.length <= 27
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const date = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(value)
  && instant(`${value}T00:00:00.000Z`);
const validMode = (value: unknown): boolean => value === undefined || value === "cohort" || value === "activity";

/** Validate public report transport without selecting a provider or computing its calendar. */
export const validSalesReportOptions = (value: unknown): value is SalesReportOptions => {
  if (!record(value) || Object.keys(value).some((key) => !allowed.includes(key))) return false;
  const dates = value.start_date === undefined && value.end_date === undefined
    || date(value.start_date) && date(value.end_date) && value.start_date <= value.end_date;
  return validMode(value.mode) && dates && (value.currency === undefined || (value.mode !== "activity" && currency(value.currency)))
    && (value.sort_dir === undefined || value.sort_dir === "asc" || value.sort_dir === "desc")
    && (value.page_size === undefined || count(value.page_size) && value.page_size >= 1 && value.page_size <= 100)
    && (value.cursor === undefined || cursor(value.cursor))
    && (value.export === undefined || value.export === true && value.page_size === undefined && value.cursor === undefined);
};

const projectMetrics = (value: unknown, aggregate: boolean): Readonly<Record<string, unknown>> | undefined => {
  if (!record(value)) return undefined;
  const keys = metricKeys.filter((key) => Object.hasOwn(value, key));
  if (keys.length === 0) return undefined;
  const project = (entry: unknown): unknown => {
    if (!aggregate) return amount(entry) ? entry : undefined;
    if (!record(entry) || !amount(entry.total_minor) || !integer(entry.known_subtotal_minor)
      || !count(entry.unavailable) || typeof entry.coverage_complete !== "boolean") return undefined;
    return { total_minor: entry.total_minor, known_subtotal_minor: entry.known_subtotal_minor,
      unavailable: entry.unavailable, coverage_complete: entry.coverage_complete };
  };
  const entries = keys.map((key) => [key, project(value[key])] as const);
  return entries.every(([, entry]) => entry !== undefined) ? Object.fromEntries(entries) : undefined;
};
const projectCurrencies = (value: unknown, key: "metrics" | "amounts_minor", maximum: number): readonly unknown[] | undefined => {
  if (!Array.isArray(value) || value.length > maximum) return undefined;
  const groups = value.map((entry: unknown) => {
    if (!record(entry) || !(currency(entry.currency) || key === "amounts_minor" && entry.currency === null)) return undefined;
    const metrics = projectMetrics(entry[key], key === "metrics");
    return metrics ? { currency: entry.currency, [key]: metrics } : undefined;
  });
  return groups.every((entry) => entry !== undefined) && new Set(groups.map((entry) => entry.currency)).size === groups.length ? groups : undefined;
};
const projectSubtotals = (value: unknown, selectedCurrency: string | undefined): readonly unknown[] | undefined => {
  if (!Array.isArray(value) || value.length > 100) return undefined;
  const totals = value.map((entry: unknown) => record(entry) && currency(entry.currency) && (!selectedCurrency || entry.currency === selectedCurrency) && integer(entry.known_subtotal_minor)
    && count(entry.included) && count(entry.unavailable) && typeof entry.coverage_complete === "boolean"
    ? { currency: entry.currency, known_subtotal_minor: entry.known_subtotal_minor, included: entry.included,
        unavailable: entry.unavailable, coverage_complete: entry.coverage_complete } : undefined);
  return totals.every((entry) => entry !== undefined) && new Set(totals.map((entry) => entry.currency)).size === totals.length ? totals : undefined;
};
const projectItem = (item: unknown, cohort: boolean, financial: boolean): Readonly<Record<string, unknown>> | undefined => {
  if (!record(item) || !id(item.id) || !id(item.service_id) || typeof item.label !== "string" || item.label.length > 1000
    || !(item.currency === null || currency(item.currency)) || typeof item.commercial_state !== "string"
    || !["unrecorded", "original_terms_unavailable", "committed", "canceled"].includes(item.commercial_state)
    || typeof item.source_state !== "string" || !["backlog", "in_progress", "executed", "delivered", "cancelled"].includes(item.source_state)) return undefined;
  const base = { id: item.id, service_id: item.service_id, label: item.label, currency: item.currency,
    commercial_state: item.commercial_state, source_state: item.source_state };
  if (cohort) {
    if (item.id !== item.service_id || !instant(item.committed_at) || !amount(item.accepted_subtotal_minor)) return undefined;
    const financialGroups = financial ? projectCurrencies(item.financial_currencies, "amounts_minor", 16) : undefined;
    return financial && !financialGroups ? undefined : { ...base, committed_at: item.committed_at,
      accepted_subtotal_minor: item.accepted_subtotal_minor, ...(financialGroups ? { financial_currencies: financialGroups } : {}) };
  }
  if (!financial || item.id === item.service_id || typeof item.event_type !== "string"
    || !["receipt", "refund", "void", "correction"].includes(item.event_type) || !(item.event_at === null || instant(item.event_at))) return undefined;
  const amounts = projectMetrics(item.amounts_minor, false);
  return amounts ? { ...base, event_type: item.event_type, event_at: item.event_at, amounts_minor: amounts } : undefined;
};

const validPeriod = (value: unknown, cohort: boolean, requested: SalesReportOptions): value is Readonly<Record<string, unknown>> => {
  if (!record(value) || value.basis !== (cohort ? "commitment" : "event") || typeof value.timezone !== "string"
    || !/^[A-Za-z0-9_+/-]{1,128}$/u.test(value.timezone) || value.start_inclusive !== true || value.end_inclusive !== false
    || value.start_date !== (requested.start_date ?? null) || value.end_date !== (requested.end_date ?? null)) return false;
  return requested.start_date === undefined ? value.start === null && value.end === null
    : instant(value.start) && instant(value.end) && Date.parse(value.start) < Date.parse(value.end);
};

const insidePeriod = (value: unknown, { start, end }: Readonly<Record<string, unknown>>): boolean =>
  !instant(start) || !instant(end) || instant(value) && Date.parse(start) <= Date.parse(value) && Date.parse(value) < Date.parse(end);

/** Project the allowlisted native operational Sales report, leaving all arithmetic to the server. */
export const salesReportResponse = (value: unknown, requested: SalesReportOptions): Readonly<Record<string, unknown>> | undefined => {
  if (!validSalesReportOptions(requested) || !record(value) || !record(value.data) || !record(value.meta)) return undefined;
  const { data, meta } = value;
  const mode = requested.mode ?? "cohort";
  const cohort = mode === "cohort";
  const limit = requested.export ? 1000 : requested.page_size ?? 25;
  if (data.mode !== mode || data.source !== "service" || typeof data.financial_read !== "boolean" || typeof data.coverage_complete !== "boolean"
    || !record(data.counts) || !count(data.counts.known_visible) || !(data.counts.visible === null || data.counts.visible === data.counts.known_visible)
    || !Array.isArray(data.items) || data.items.length > Math.min(limit, data.counts.known_visible)
    || meta.contract_version !== "v1" || !instant(meta.as_of) || meta.page_size !== limit
    || !(meta.next_cursor === null || !requested.export && data.items.length === limit && cursor(meta.next_cursor))
    || !validPeriod(meta.period, cohort, requested)) return undefined;
  const period = meta.period;
  const totals = data.financial_read ? projectCurrencies(data.financial_currencies, "metrics", 100) : undefined;
  const subtotals = cohort ? projectSubtotals(data.accepted_subtotals, requested.currency) : undefined;
  const items = data.items.map((item: unknown) => projectItem(item, cohort, data.financial_read === true));
  if (data.financial_read && !totals || cohort && !subtotals || items.some((item) => item === undefined)
    || new Set(items.map((item) => item?.id)).size !== items.length
    || !cohort && !data.financial_read && (data.coverage_complete || data.counts.known_visible !== 0 || data.counts.visible !== null)
    || requested.currency && items.some((item) => item?.currency !== requested.currency)
    || items.some((item) => !insidePeriod(item?.[cohort ? "committed_at" : "event_at"], period))) return undefined;
  return { data: { mode, source: "service", financial_read: data.financial_read, coverage_complete: data.coverage_complete,
    counts: { visible: data.counts.visible, known_visible: data.counts.known_visible },
    ...(totals ? { financial_currencies: totals } : {}), ...(subtotals ? { accepted_subtotals: subtotals } : {}), items },
    meta: { contract_version: "v1", request_id: correlationReference(meta.request_id), as_of: meta.as_of,
      period: { basis: period.basis, timezone: period.timezone, start: period.start, end: period.end,
        start_date: period.start_date, end_date: period.end_date,
        start_inclusive: true, end_inclusive: false }, page_size: limit, next_cursor: meta.next_cursor } };
};
