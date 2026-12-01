import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { createCanonicalCrmClient } from "./canonical-crm-client.js";
import { salesReportResponse, validSalesReportOptions } from "./operational-sales-report.js";

const service = `sale1.${"a".repeat(43)}`;
const event = `sale1.${"b".repeat(43)}`;
const payment = { received_minor: 300, private: "internal-payment" };
const state = { label: "Sample", currency: "CAD", commercial_state: "committed", source_state: "executed" };
const commitment = { ...state, id: service, service_id: service, committed_at: "2026-11-01T06:00:00.000Z",
  accepted_subtotal_minor: 1000, private: "private-id", financial_currencies: [{ currency: "CAD", amounts_minor: payment }] };
const subtotal = { currency: "CAD", known_subtotal_minor: 1000, included: 1, unavailable: 0, coverage_complete: true };
const total = { total_minor: 300, known_subtotal_minor: 300, unavailable: 0, coverage_complete: true, private: "internal-count" };
const cohort = { mode: "cohort", source: "service", financial_read: true, coverage_complete: true, counts: { visible: 1, known_visible: 1 },
  accepted_subtotals: [subtotal], financial_currencies: [{ currency: "CAD", metrics: { received_minor: total } }], items: [commitment] };
const dates = { start_date: "2026-11-01", end_date: "2026-11-01" };
const meta = { contract_version: "v1", as_of: "2026-11-03T02:00:00.000Z", request_id: "synthetic-reference", page_size: 25, next_cursor: null,
  period: { basis: "commitment", timezone: "America/Edmonton", start: "2026-11-01T06:00:00.000Z", end: "2026-11-02T07:00:00.000Z",
    start_date: dates.start_date, end_date: dates.end_date,
    start_inclusive: true, end_inclusive: false } };

void test("Sales reports validate a tenant-local DST period and project only allowed committed values", () => {
  const projected = salesReportResponse({ data: cohort, meta }, dates);
  assert.ok(projected);
  assert.match(JSON.stringify(projected), /known_subtotal_minor.*300/u);
  assert.doesNotMatch(JSON.stringify(projected), /private-id|internal-payment|internal-count/u);
  assert.equal(salesReportResponse({ data: cohort, meta: { ...meta, period: { ...meta.period, end_date: "2026-11-02" } } }, dates), undefined);
  assert.equal(salesReportResponse({ data: cohort, meta: { ...meta, period: { ...meta.period, end: commitment.committed_at } } }, dates), undefined);
  assert.equal(salesReportResponse({ data: cohort, meta }, { ...dates, currency: "USD" }), undefined);
});

void test("currency-filtered cohorts keep accepted totals in original currency and cash in its own currency", () => {
  const options = { ...dates, currency: "CAD" };
  const cash = [{ currency: "USD", metrics: { received_minor: total } }];
  const data = { ...cohort, financial_currencies: cash };
  assert.ok(salesReportResponse({ data, meta }, options));
  assert.equal(salesReportResponse({ data: { ...data, accepted_subtotals: [{ ...subtotal, currency: "USD" }] }, meta }, options), undefined);
  assert.equal(validSalesReportOptions({ mode: "cohort", currency: "cad" }), false);
});

void test("activity is event-dated and fails closed if a restricted response contains payment rows", () => {
  const activity = { ...cohort, mode: "activity", items: [{ ...state, id: event, service_id: service, event_type: "receipt",
    event_at: "2026-11-02T04:00:00.000Z", amounts_minor: payment }] };
  const activityMeta = { ...meta, period: { ...meta.period, basis: "event" } };
  const options = { ...dates, mode: "activity" } as const;
  assert.ok(salesReportResponse({ data: activity, meta: activityMeta }, options));
  const restricted = { ...activity, financial_read: false, coverage_complete: false, counts: { visible: null, known_visible: 0 } };
  assert.equal(salesReportResponse({ data: restricted, meta: activityMeta }, options), undefined);
  const projected = salesReportResponse({ data: { ...restricted, items: [] }, meta: activityMeta }, options);
  assert.ok(projected);
  assert.doesNotMatch(JSON.stringify(projected), /financial_currencies|internal-payment/u);
});

void test("Sales report export and pagination use the fixed bearer-only canonical GET", async () => {
  const request = mock.fn((url: string, config: RequestInit) => {
    assert.equal(new URL(url).pathname, "/api/agent/reports/sales");
    assert.equal(config.method, "GET");
    assert.equal(new Headers(config.headers).get("authorization"), "Bearer synthetic-access");
    const query = new URL(url).searchParams;
    assert.equal(query.get("api_version"), "v1");
    assert.equal(query.get("start_date"), dates.start_date);
    return Promise.resolve(Response.json({ data: cohort, meta: { ...meta, page_size: query.has("export") ? 1000 : 25 } }));
  });
  const getAccessToken = mock.fn(() => Promise.resolve("synthetic-access"));
  const client = createCanonicalCrmClient({ origin: "https://example.test", request, getAccessToken });
  assert.equal((await client.salesReport({ ...dates, export: true, page_size: 25 })).status, 400);
  assert.equal(getAccessToken.mock.callCount(), 0);
  assert.equal((await client.salesReport({ ...dates, export: true })).status, 200);
  assert.equal(new URL(request.mock.calls[0]?.arguments[0] ?? "https://invalid.test").searchParams.get("export"), "true");
  assert.equal((await client.salesReport(dates)).status, 200);
  assert.equal(request.mock.callCount(), 2);
  assert.equal(validSalesReportOptions({ mode: "activity", currency: "CAD" }), false);
  assert.equal(validSalesReportOptions({ start_date: "2026-02-30", end_date: "2026-03-01" }), false);
});
