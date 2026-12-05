import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createCanonicalCrmClient } from "./canonical-crm-client.js";
import { run } from "./cli.js";
import { operatingExpenseReportResponse } from "./operating-expense-report.js";
import type { readOperatingExpenseReport } from "./agent-client.js";

const row = {
  currency: "USD", revenue: "0.00", direct_cost: "0.00", gross_margin: "0.00",
  gross_margin_percent: null, operating_expenses: "12.25", net_margin: "-12.25", net_margin_percent: null,
  expense_count: 1, missing_cost_count: 0, cost_data_complete: true,
  categories: [{ category: "software", amount: "12.25", percent_of_revenue: null, private_note: "private" }],
};
const options = { range: "custom" as const, start_date: "2026-01-01", end_date: "2026-01-31", currency: "USD" };
const body = { data: { items: [{ ...row, private_note: "private" }], total: 1 }, meta: {
  contract_version: "v1", request_id: "report-test", page: 1, page_size: 25, total_pages: 1, returned: 1,
  period: { range: "custom", timeZone: "America/Edmonton", start: "2026-01-01T07:00:00.000Z",
    end: "2026-02-01T07:00:00.000Z", startDate: "2026-01-01", endDate: "2026-01-31",
    endDateExclusive: "2026-02-01", todayDate: "2026-02-01", startInclusive: true, endInclusive: false },
  source: { provider: "d1", view: "recorded_expenses_and_delivered_services", checked_at: "2026-02-01T15:00:00.000Z",
    schedule_coverage: "pending", schedule_coverage_through: "2026-01-31", private_note: "private" },
} };

void test("reads the fixed OAuth report and projects only public evidence", async () => {
  const request = mock.fn((url: string, init: RequestInit) => {
    const parsed = new URL(url);
    assert.equal(parsed.pathname, "/api/agent/reports/operating-expenses");
    assert.deepEqual(Object.fromEntries(parsed.searchParams), { api_version: "v1", ...options });
    assert.equal(init.method, "GET");
    assert.equal(init.redirect, "error");
    assert.equal(new Headers(init.headers).get("Authorization"), "Bearer synthetic");
    return Promise.resolve(Response.json(body));
  });
  const client = createCanonicalCrmClient({ origin: "https://tenant.example", getAccessToken: () => Promise.resolve("synthetic"), request });
  const result = await client.operatingExpenseReport(options);
  assert.equal(result.status, 200);
  assert.doesNotMatch(JSON.stringify(result.body), /private|synthetic/u);
  assert.match(JSON.stringify(result.body), /-12\.25|pending/u);
  assert.equal(request.mock.callCount(), 1);
});

void test("rejects wrong-currency and stale coverage metadata", () => {
  assert.equal(operatingExpenseReportResponse({ ...body, data: { ...body.data, items: [{ ...row, currency: "CAD" }] } }, options), undefined);
  assert.equal(operatingExpenseReportResponse({ ...body, meta: { ...body.meta, source: {
    ...body.meta.source, schedule_coverage_through: "2026-01-30",
  } } }, options), undefined);
});

void test("rejects an invalid time zone in the returned period", () => {
  assert.equal(operatingExpenseReportResponse({ ...body, meta: { ...body.meta, period: {
    ...body.meta.period, timeZone: "America/Invalid",
  } } }, options), undefined);
});

void test("rejects period boundaries that disagree with the tenant calendar", () => {
  const invalidPeriods = [
    { ...body.meta.period, start: "2026-01-01T08:00:00.000Z" },
    { ...body.meta.period, end: "2026-02-01T06:00:00.000Z" },
    { ...body.meta.period, endDateExclusive: "2026-02-02", end: "2026-02-02T07:00:00.000Z" },
  ];
  invalidPeriods.forEach(period => {
    assert.equal(operatingExpenseReportResponse({ ...body, meta: { ...body.meta, period } }, options), undefined);
  });
});

void test("uses UTC schedule coverage when the checked instant falls on the prior tenant day", () => {
  const earlyUtc = { ...body, meta: { ...body.meta,
    period: { ...body.meta.period, todayDate: "2026-01-31" },
    source: { ...body.meta.source, checked_at: "2026-02-01T02:00:00.000Z" },
  } };
  const extendsPastToday = { ...options, end_date: "2026-02-02" };
  const report = { ...earlyUtc, meta: { ...earlyUtc.meta,
    period: { ...earlyUtc.meta.period, end: "2026-02-03T07:00:00.000Z", endDate: "2026-02-02", endDateExclusive: "2026-02-03" },
    source: { ...earlyUtc.meta.source, schedule_coverage_through: "2026-02-01" },
  } };
  assert.ok(operatingExpenseReportResponse(report, extendsPastToday));
  assert.equal(operatingExpenseReportResponse({ ...report, meta: { ...report.meta, source: {
    ...report.meta.source, schedule_coverage_through: "2026-01-31",
  } } }, extendsPastToday), undefined);
});

void test("requires the selected view and strips financial fields from expense-only output", () => {
  const redactedOptions = { ...options, view: "expenses_only" as const };
  const redactedBody = { ...body, meta: { ...body.meta, source: { ...body.meta.source, view: "recorded_expenses" } } };
  assert.equal(operatingExpenseReportResponse(body, redactedOptions), undefined);
  assert.equal(operatingExpenseReportResponse(redactedBody, options), undefined);
  assert.deepEqual(operatingExpenseReportResponse(redactedBody, redactedOptions)?.data,
    { total: 1, items: [{ currency: "USD", operating_expenses: "12.25", expense_count: 1,
      categories: [{ category: "software", amount: "12.25" }] }] });
});

void test("CLI validates options and exports only the selected page", async () => {
  const credentials = { profile: { issuer: "https://tenant.example", clientId: "client" }, accessToken: "synthetic",
    refreshToken: "synthetic-refresh", expiresAt: "2099-01-01", scope: "reports.read expenses.read" };
  const forbidden = (): never => { throw new Error("unexpected"); };
  const readCredentials = mock.fn(() => Promise.resolve({ default: credentials }));
  const storage = { readCredentials, saveCredentials: forbidden, removeCredentials: forbidden };
  const response = operatingExpenseReportResponse(body, options);
  type ReadInput = Omit<Parameters<typeof readOperatingExpenseReport>[0], "fetcher" | "metadata" | "now">;
  const read = mock.fn((input: ReadInput) => {
    assert.deepEqual(input.options, options);
    return Promise.resolve({ credentials, response });
  });
  const runtime = { loginBrowser: forbidden, loginDevice: forbidden, listCustomers: forbidden, getCustomer: forbidden,
    revoke: forbidden, readOperatingExpenseReport: read,
    exportReadResponse: (serialized: string): Promise<{ path: string; bytes: number }> => {
      assert.deepEqual(JSON.parse(serialized), response);
      return Promise.resolve({ path: "/isolated/report.json", bytes: Buffer.byteLength(serialized) });
    } };
  assert.equal((await run(["reports", "operating-expenses", "--tenant=foreign"], storage, runtime)).exitCode, 2);
  assert.equal(readCredentials.mock.callCount(), 0);
  const result = await run(["reports", "operating-expenses", "--range=custom", "--start-date=2026-01-01",
    "--end-date=2026-01-31", "--currency=USD", "--export"], storage, runtime);
  assert.equal(result.exitCode, 0);
  assert.deepEqual((JSON.parse(result.message) as { data: unknown }).data,
    { exported: true, path: "/isolated/report.json", bytes: Buffer.byteLength(JSON.stringify(response)) });
  assert.equal(read.mock.callCount(), 1);
});
