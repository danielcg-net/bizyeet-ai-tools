import { correlationReference } from "./agent-error.js";
import { marginReportRanges } from "./margin-report-contract.js";
import { reportRangeLabels } from "./report-period.js";

export type OperatingExpenseReportOptions = Readonly<{
  range?: typeof marginReportRanges[number];
  start_date?: string;
  end_date?: string;
  currency?: string;
  category?: string;
  page?: number;
  page_size?: number;
  view?: "margin" | "expenses_only";
}>;

const record = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const integer = (value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
const currencyCode = (value: unknown): value is string => typeof value === "string" && /^[A-Z]{3}$/u.test(value);
const categoryCode = (value: unknown): value is string => typeof value === "string" && /^[a-z_]{1,40}$/u.test(value);
const money = (value: unknown): value is string =>
  typeof value === "string" && /^-?(?:0|[1-9]\d*)\.\d{2}$/u.test(value) && Number.isFinite(Number(value));
const timestamp = (value: unknown): value is string => typeof value === "string" && value.length === 24
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const date = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(value)
  && timestamp(`${value}T00:00:00.000Z`);
const validTimeZone = (value: unknown): value is string => {
  if (typeof value !== "string" || value.length > 128 || !/^[A-Za-z0-9_+:\-/]+$/u.test(value)) return false;
  try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; }
};
const reportFields = Object.freeze(["revenue", "direct_cost", "gross_margin", "operating_expenses", "net_margin"] as const);
const percentages = Object.freeze(["gross_margin_percent", "net_margin_percent"] as const);

/** Check fixed report arguments while leaving the tenant calendar and category policy server-owned. */
export function validOperatingExpenseReportOptions(value: unknown): value is OperatingExpenseReportOptions {
  if (!record(value) || Object.keys(value).some((key) => !["range", "start_date", "end_date", "currency", "category", "page", "page_size", "view"].includes(key))) return false;
  const range = value.range ?? "7d";
  return (marginReportRanges as readonly unknown[]).includes(range)
    && (range === "custom" ? date(value.start_date) && date(value.end_date) && value.start_date <= value.end_date
      : value.start_date === undefined && value.end_date === undefined)
    && (value.currency === undefined || currencyCode(value.currency))
    && (value.category === undefined || categoryCode(value.category))
    && (value.page === undefined || integer(value.page, 1, 1_000_000))
    && (value.page_size === undefined || integer(value.page_size, 1, 100))
    && (value.view === undefined || value.view === "margin" || value.view === "expenses_only");
}

function projectRow(value: unknown, options: OperatingExpenseReportOptions): Readonly<Record<string, unknown>> | undefined {
  const expensesOnly = options.view === "expenses_only";
  if (!record(value) || !currencyCode(value.currency)
    || (options.currency !== undefined && value.currency !== options.currency)
    || !integer(value.expense_count, 0) || !money(value.operating_expenses)
    || (!expensesOnly && (!integer(value.missing_cost_count, 0)
      || value.cost_data_complete !== (value.missing_cost_count === 0)
      || !reportFields.every((field) => money(value[field]))
      || !percentages.every((field) => value[field] === null || money(value[field]))))
    || !Array.isArray(value.categories) || value.categories.length > 32) return undefined;
  const categories = (value.categories as unknown[]).map((item) => {
    if (!record(item) || !categoryCode(item.category)
      || (options.category !== undefined && options.category !== item.category)
      || !money(item.amount) || (!expensesOnly && item.percent_of_revenue !== null && !money(item.percent_of_revenue))) return undefined;
    return { category: item.category, amount: item.amount, ...(expensesOnly ? {} : { percent_of_revenue: item.percent_of_revenue }) };
  });
  if (categories.some((item) => item === undefined) || new Set(categories.map((item) => item?.category)).size !== categories.length) return undefined;
  if (expensesOnly) return { currency: value.currency, operating_expenses: value.operating_expenses,
    expense_count: value.expense_count, categories };
  return { currency: value.currency, ...Object.fromEntries([...reportFields, ...percentages].map((field) => [field, value[field]])),
    expense_count: value.expense_count, missing_cost_count: value.missing_cost_count,
    cost_data_complete: value.cost_data_complete, categories };
}

/** Verify the bounded report and retain only the committed V1 projection. */
export function operatingExpenseReportResponse(value: unknown, options: OperatingExpenseReportOptions): Readonly<Record<string, unknown>> | undefined {
  if (!validOperatingExpenseReportOptions(options) || !record(value) || !record(value.data) || !record(value.meta)) return undefined;
  const { data, meta } = value;
  const { period, source } = meta;
  const pageSize = options.page_size ?? 25;
  if (meta.contract_version !== "v1" || !integer(data.total, 0) || meta.page_size !== pageSize
    || meta.total_pages !== Math.max(1, Math.ceil(data.total / pageSize)) || !integer(meta.page, 1)
    || meta.page !== Math.min(options.page ?? 1, meta.total_pages)
    || !Array.isArray(data.items) || data.items.length !== Math.min(pageSize, Math.max(0, data.total - (meta.page - 1) * pageSize))
    || meta.returned !== data.items.length) return undefined;
  const expectedView = options.view === "expenses_only" ? "recorded_expenses" : "recorded_expenses_and_delivered_services";
  if (!record(period) || !record(source) || source.provider !== "d1" || source.view !== expectedView
    || !timestamp(source.checked_at) || typeof source.schedule_coverage !== "string"
    || !["caught_up", "pending", "unknown"].includes(source.schedule_coverage)
    || period.range !== (options.range ?? "7d") || !timestamp(period.start) || !timestamp(period.end) || period.start >= period.end
    || !date(period.startDate) || !date(period.endDate) || !date(period.endDateExclusive) || !date(period.todayDate)
    || period.startDate > period.endDate || period.startInclusive !== true || period.endInclusive !== false
    || !validTimeZone(period.timeZone)
    || (options.range === "custom" && (period.startDate !== options.start_date || period.endDate !== options.end_date))
    || !reportRangeLabels(String(period.range), period.startDate, period.endDate, period.endDateExclusive, period.todayDate)) return undefined;
  // Recurring occurrence coverage follows the server's UTC cutoff. Report period labels use the tenant calendar.
  const utcDay = source.checked_at.slice(0, 10);
  if (source.schedule_coverage_through !== (period.endDate < utcDay ? period.endDate : utcDay)
    || Math.abs(Date.parse(period.start) - Date.parse(`${period.startDate}T00:00:00.000Z`)) > 86_400_000
    || Math.abs(Date.parse(period.end) - Date.parse(`${period.endDateExclusive}T00:00:00.000Z`)) > 86_400_000) return undefined;
  const items = (data.items as unknown[]).map((item) => projectRow(item, options));
  if (items.some((item) => item === undefined) || new Set(items.map((item) => item?.currency)).size !== items.length) return undefined;
  return { data: { items, total: data.total }, meta: { contract_version: "v1", request_id: correlationReference(meta.request_id),
    page: meta.page, page_size: pageSize, total_pages: meta.total_pages, returned: items.length,
    period: { range: period.range, timeZone: period.timeZone, start: period.start, end: period.end, startDate: period.startDate,
      endDate: period.endDate, endDateExclusive: period.endDateExclusive, todayDate: period.todayDate, startInclusive: true, endInclusive: false },
    source: { provider: source.provider, view: source.view, checked_at: source.checked_at,
      schedule_coverage: source.schedule_coverage, schedule_coverage_through: source.schedule_coverage_through } } };
}
