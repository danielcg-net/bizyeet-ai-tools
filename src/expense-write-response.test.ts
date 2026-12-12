import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { createCanonicalCrmClient } from "./canonical-crm-client.js";
import { expenseWriteExecutionResponse, expenseWritePreviewResponse, expenseWriteStatusResponse,
  validExpenseWriteFields, validExpenseWriteInvocation, type ExpenseWriteInvocation } from "./expense-write-response.js";

const fields = { name: "Hosting", category: "hosting", vendor: null, amount: "8.01",
  currency: "CAD", incurred_on: "2026-11-29", paid_on: null, status: "due" };
const report = { incurred_on: fields.incurred_on, currency: fields.currency, category: fields.category, amount: fields.amount };
const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const idempotency_key = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const meta = { contract_version: "v1", request_id: "expense-test" };
const data = { preview_id: id, operation: "expenses.create", request_hash: "h".repeat(43),
  expires_at: "2026-11-29T20:00:00.000Z", confirmation_class: "financial_mutation",
  resource_id: null, idempotency_key_format: "uuid", approval_path: `/dashboard/#/agent-approvals/${id}` };
const preview = { ...data, expense_effect: { before: null, after: fields, report: { before: null, after: report } } };

void test("expense write invocation validation safely rejects non-record and unknown phases", () => {
  [null, [], "status", { operation: "create", phase: "future", input: {} }]
    .forEach((value) => { assert.equal(validExpenseWriteInvocation(value), false); });
});

void test("expense previews reject mismatched identity and report contributions", () => {
  assert.deepEqual(expenseWritePreviewResponse({ data: preview, meta }, "create", null)?.data, preview);
  assert.equal(expenseWritePreviewResponse({ data: { ...preview, resource_id: "fabricated" }, meta }, "create", null), undefined);
  assert.equal(expenseWritePreviewResponse({ data: { ...preview, expiry: "2026-11-29" }, meta }, "update", "expense-id"), undefined);
  const inconsistent = { ...preview, expense_effect: { ...preview.expense_effect, report: { before: null, after: { ...report, amount: "9.01" } } } };
  assert.equal(expenseWritePreviewResponse({ data: inconsistent, meta }, "create", null), undefined);
});

void test("expense status stays bounded and never authorizes automatic retry", () => {
  const status = { preview_id: id, state: "ambiguous", retry_mutation: false, reconciliation_required: true };
  const error = { status: 503, error: { code: "execution_ambiguous", private: "hidden" } };
  assert.deepEqual(expenseWriteStatusResponse({ data: { ...status, outcome: error }, meta }, "create", id)?.data,
    { ...status, outcome: { status: 503, error: { code: "execution_ambiguous" } } });
  assert.equal(expenseWriteStatusResponse({ data: { ...status, retry_mutation: true, outcome: error }, meta }, "create", id), undefined);
});

void test("expense inputs require exact money, dates and standalone fields", () => {
  assert.equal(validExpenseWriteFields(fields, "create"), true);
  assert.equal(validExpenseWriteFields({ amount: "90071992547409.91" }, "update"), true);
  assert.equal(validExpenseWriteFields({ amount: "0001.0" }, "update"), true);
  assert.ok([{ amount: 8.01 }, { amount: "90071992547409.92" }, { incurred_on: "2026-02-30" },
    { currency: "c-a-d" }, { notes: "hidden" }, { schedule_id: "not-allowed" }].every((input) => !validExpenseWriteFields(input, "update")));
});

void test("expense results match the canonical audit reference for an uppercase preview argument", () => {
  const resource = { ...fields, id: "expense-id", scheduled: false, period_start: null,
    created_at: "2026-11-29T20:00:00.000Z", updated_at: "2026-11-29T20:00:00.000Z" };
  const response = { data: { resource, audit_reference: id }, meta };
  const projected = expenseWriteExecutionResponse({ ...response, meta: { ...meta, request_id: "private-reference" } }, id.toUpperCase());
  assert.deepEqual(projected?.data, response.data);
  assert.doesNotMatch(JSON.stringify(projected), /private-reference/u);
  assert.equal(expenseWriteExecutionResponse({ ...response, data: { ...response.data, audit_reference: idempotency_key } }, id), undefined);
  assert.equal(validExpenseWriteFields({ paid_on: "" }, "update"), true);
  assert.equal(expenseWriteExecutionResponse({ ...response, data: {
    ...response.data, resource: { ...resource, paid_on: "" },
  } }, id), undefined);
});

void test("expense execute preserves canonical rejections and reconciles an unexpected success status", async () => {
  const receiptFragment = "r".repeat(20);
  const request = mock.fn(() => Promise.resolve(Response.json({ error: { code: "conflict", request_id: receiptFragment } }, { status: 409 })));
  const client = createCanonicalCrmClient({ origin: "https://expense.example", getAccessToken: () => Promise.resolve("test-token"), request });
  const command: ExpenseWriteInvocation = { operation: "create", phase: "execute",
    input: { preview_id: id, idempotency_key, approval_receipt: "r".repeat(43) } };
  const conflict = await client.writeExpense(command);
  assert.equal(conflict.status, 409);
  assert.match(JSON.stringify(conflict.body), /"code":"conflict"/u);
  assert.ok(!JSON.stringify(conflict.body).includes(receiptFragment));
  request.mock.mockImplementationOnce(() => Promise.resolve(Response.json({ error: { code: "unsupported_operation" } }, { status: 422 })));
  const unsupported = await client.writeExpense(command);
  assert.equal(unsupported.status, 422);
  assert.match(JSON.stringify(unsupported.body), /"code":"unsupported_operation"/u);
  request.mock.mockImplementationOnce(() => Promise.resolve(Response.json({}, { status: 202 })));
  assert.deepEqual(await client.writeExpense(command), { status: 502, body: { error: { code: "execution_ambiguous" } } });
  assert.equal(request.mock.callCount(), 3);
});

void test("invalid expense fields fail before obtaining a token", async () => {
  const getAccessToken = mock.fn(() => Promise.resolve("test-token"));
  const request = mock.fn(() => Promise.resolve(new Response("unused")));
  const client = createCanonicalCrmClient({ origin: "https://expense.example", getAccessToken, request });
  const invalid = { operation: "create", phase: "preview", input: { record: { ...fields, schedule_id: "not-allowed" } } } as const;
  assert.deepEqual(await client.writeExpense(invalid), { status: 400, body: { error: { code: "invalid_request" } } });
  assert.equal(getAccessToken.mock.callCount(), 0);
  assert.equal(request.mock.callCount(), 0);
});

void test("an uncertain expense execute uses one POST and never retries a mutation", async () => {
  const request = mock.fn((url: string, init: RequestInit) =>
    Promise.reject(new Error(`Synthetic lost ${init.method ?? "request"} response at ${new URL(url).pathname}.`)));
  const client = createCanonicalCrmClient({ origin: "https://expense.example", getAccessToken: () => Promise.resolve("test-token"), request });
  const command: ExpenseWriteInvocation = { operation: "create", phase: "execute",
    input: { preview_id: id, idempotency_key, approval_receipt: "r".repeat(43) } };
  assert.deepEqual(await client.writeExpense(command), { status: 503, body: { error: { code: "execution_ambiguous" } } });
  assert.equal(request.mock.callCount(), 1);
  const [url, init] = request.mock.calls[0]?.arguments ?? [];
  assert.equal(url, "https://expense.example/api/agent/expenses/create-execute?api_version=v1");
  assert.equal(init?.method, "POST");
  assert.equal(typeof init.body, "string");
  assert.deepEqual(JSON.parse(init.body as string), command.input);
});
