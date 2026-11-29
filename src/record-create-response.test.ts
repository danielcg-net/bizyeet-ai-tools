import assert from "node:assert/strict";
import { test } from "node:test";
import { recordCreateExecutionResponse, recordCreatePreviewResponse, recordCreateStatusResponse, validRecordCreateInput } from "./record-create-response.js";

const id = "11111111-1111-4111-8111-111111111111";
const handle = `crm1.${"a".repeat(64)}.customers.123`;
const meta = { contract_version: "v1", request_id: "synthetic", private_hint: "never-return" };
const preview = { preview_id: id, request_hash: "h".repeat(43), expires_at: "2099-01-01T00:00:00.000Z",
  confirmation_class: "reversible_write", operation: "customers.create", resource_id: id,
  resource_label: "New customer", proposed_changes: { business: "New customer", email: "New@Example.Invalid", birthday: null },
  side_effects: ["Create one customer"], warnings: [], idempotency_key_format: "uuid",
  approval_path: `/dashboard/#/agent-approvals/${id}` };
const proposal = { business: "New customer", email: "new@example.invalid" };
const resource = { id: handle, business: "New customer", company: "New customer", contact_name: null,
  updated_at: "2026-09-28T00:00:00.000Z" };
const outcome = { resource, audit_reference: id };

await test("create email input supports a bounded subset without claiming complete RFC validation", () => {
  (["customers", "leads"] as const).forEach((kind) => {
    ["person@example.invalid", "用户@例子.测试", '"quoted"@example.invalid', `${"x".repeat(308)}@example.com`].forEach((email) => {
      assert.equal(validRecordCreateInput({business: "New record", email}, kind), true);
    });
    ["", '"quoted local"@example.invalid', "person\n@example.invalid", "person\u00a0@example.invalid", "person\u0000@example.invalid", "person@example.invalid\u007f", "a@b.", "person@@example.invalid", "person@example", `${"x".repeat(309)}@example.com`].forEach((email) => {
      assert.equal(validRecordCreateInput({business: "New record", email}, kind), false);
    });
  });
});

await test("create response projections reject email control characters", () => {
  const email = "new\u0000@example.invalid";
  assert.equal(recordCreatePreviewResponse({ data: { ...preview, proposed_changes: { ...preview.proposed_changes, email } }, meta }, "customers", proposal), undefined);
});

await test("projects a bounded customer-create preview without upstream metadata or private fields", () => {
  const projected = recordCreatePreviewResponse({ data: { ...preview, internal_secret: "never-return" }, meta }, "customers", proposal);
  assert.deepEqual(projected, { data: preview, meta: { contract_version: "v1", request_id: "synthetic" } });
  assert.equal(recordCreatePreviewResponse({ data: { ...preview, proposed_changes: { ...preview.proposed_changes,
    provider_payload: "private" } }, meta }, "customers", proposal), undefined);
  assert.equal(recordCreatePreviewResponse({ data: { ...preview, resource_id: "other@example.invalid" }, meta }, "customers", proposal), undefined);
});

await test("binds all submitted create changes and allows documented normalization only", () => {
  const submitted = { ...proposal, business: "  New customer ", birthday: "", notes: " Keep this note ",
    billingCountry: "ca", preferredLocale: "fr" };
  const changes = { ...preview.proposed_changes, notes: "Keep this note", billingCountry: "CA",
    company: "New customer", preferredLocale: "fr-CA", communicationLocaleSource: "explicit" };
  assert.ok(recordCreatePreviewResponse({ data: { ...preview, proposed_changes: changes }, meta }, "customers", submitted));
  [
    { ...preview, resource_id: "22222222-2222-4222-8222-222222222222", proposed_changes: changes },
    { ...preview, resource_label: "Other customer", proposed_changes: changes },
    { ...preview, proposed_changes: { ...changes, business: "Other customer" } },
    { ...preview, proposed_changes: { ...changes, email: "other@example.invalid" } },
    { ...preview, proposed_changes: { ...changes, notes: "Changed note" } },
    { ...preview, proposed_changes: { ...changes, company: "Injected company" } },
    { ...preview, proposed_changes: { ...changes, preferredLocale: "en" } },
    { ...preview, proposed_changes: Object.fromEntries(Object.entries(changes).filter(([name]) => name !== "preferredLocale")) },
    { ...preview, proposed_changes: { ...changes, service: "Injected service" } },
    { ...preview, proposed_changes: { ...preview.proposed_changes } },
  ].forEach((data) => {
    assert.equal(recordCreatePreviewResponse({ data, meta }, "customers", submitted), undefined);
  });
});

await test("a supported requested locale binds its normalized value and provenance together", () => {
  const choices = { ...preview.proposed_changes, preferredLocale: "fr-CA", communicationLocaleSource: "explicit" };
  const data = { ...preview, proposed_changes: choices };
  assert.ok(recordCreatePreviewResponse({ data, meta }, "customers", { ...proposal, preferredLocale: " fR-cA " }));
  assert.equal(recordCreatePreviewResponse({ data, meta }, "customers", { ...proposal, preferredLocale: "fr_CA" }), undefined);
  assert.equal(recordCreatePreviewResponse({ data, meta }, "customers", proposal), undefined);
  assert.equal(recordCreatePreviewResponse({ data, meta }, "customers", { ...proposal, communicationLocaleSource: "explicit" }), undefined);
  assert.equal(recordCreatePreviewResponse({ data, meta }, "customers",
    { ...proposal, preferredLocale: "fr", communicationLocaleSource: "default" }), undefined);
  const missingSource = Object.fromEntries(Object.entries(choices).filter(([field]) => field !== "communicationLocaleSource"));
  assert.equal(recordCreatePreviewResponse({ data: { ...data, proposed_changes: missingSource }, meta },
    "customers", { ...proposal, preferredLocale: "fr" }), undefined);
});

await test("validates the lead-create identity and never exposes hidden resource fields", () => {
  const leadPreview = { ...preview, operation: "leads.create", resource_label: "New lead",
    proposed_changes: { business: "New lead", email: "new@example.invalid", pipelineStage: "New Lead", leadSource: "Unknown" } };
  const leadProposal = { business: "New lead", email: "New@Example.Invalid" };
  assert.ok(recordCreatePreviewResponse({ data: leadPreview, meta }, "leads", leadProposal));
  assert.equal(recordCreatePreviewResponse({ data: leadPreview, meta }, "customers", leadProposal), undefined);
  assert.equal(recordCreatePreviewResponse({ data: { ...leadPreview,
    proposed_changes: { ...leadPreview.proposed_changes, pipelineStage: "Won" } }, meta }, "leads", leadProposal), undefined);
  const leadResource = { ...resource, id: `crm1.${"a".repeat(64)}.leads.123`, pipeline_stage: "New Lead" };
  assert.deepEqual(recordCreateExecutionResponse({ data: { resource: leadResource, audit_reference: id }, meta }, "leads")?.data,
    { resource: leadResource, audit_reference: id });
  assert.equal(recordCreateExecutionResponse({ data: { resource: { ...leadResource, notes: "private" }, audit_reference: id }, meta }, "leads"), undefined);
});

await test("requires a 201 success and projects the original durable outcome", () => {
  const body = { data: { preview_id: id, state: "succeeded", retry_mutation: false,
    reconciliation_required: false, outcome: { status: 201, data: outcome } }, meta };
  assert.deepEqual(recordCreateStatusResponse(body, "customers", id), { data: body.data,
    meta: { contract_version: "v1", request_id: "synthetic" } });
  assert.equal(recordCreateStatusResponse({ ...body, data: { ...body.data,
    outcome: { status: 200, data: outcome } } }, "customers", id), undefined);
  assert.equal(recordCreateStatusResponse({ ...body, data: { ...body.data,
    outcome: { status: 201, data: { ...outcome, resource: { ...resource, notes: "private" } } } } }, "customers", id), undefined);
  assert.deepEqual(recordCreateStatusResponse({ data: { preview_id: id, state: "unknown", retry_mutation: false,
    reconciliation_required: true, outcome: null }, meta }, "customers", id)?.data,
  { preview_id: id, state: "unknown", retry_mutation: false, reconciliation_required: true, outcome: null });
});
