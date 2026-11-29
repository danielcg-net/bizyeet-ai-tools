import assert from "node:assert/strict";
import test from "node:test";
import { bookingCapabilitiesResponse } from "./booking-capabilities-response.js";

const origin = "https://tenant.example.test";

const response = (overrides: Readonly<Record<string, unknown>> = {}): Readonly<{
  data: Readonly<Record<string, unknown>>; meta: Readonly<{ contract_version: string; request_id: string }>; tenant_id: string;
}> => ({
  data: { booking_provider: "zoho", upcoming_summary: "supported", availability_slots: "unsupported",
    booking_detail: "unsupported", create: "external_link_only", reschedule: "unsupported", cancel: "unsupported",
    booking_links: { in_person: "configured", online: "unavailable" }, ...overrides },
  meta: { contract_version: "v1", request_id: "private-correlation" },
  tenant_id: "private-tenant",
});

void test("booking capability projection preserves supported/link-only truth without leaking URLs", () => {
  assert.deepEqual(bookingCapabilitiesResponse(response({ booking_url: "https://private.example.test", secret: "private" }), origin), {
    data: { booking_provider: "zoho", upcoming_summary: "supported", availability_slots: "unsupported",
      booking_detail: "unsupported", create: "external_link_only", reschedule: "unsupported", cancel: "unsupported",
      booking_links: { in_person: "configured", online: "unavailable" } }, meta: { contract_version: "v1" },
  });
});

void test("booking capabilities reject malformed provider and impossible booking claims", () => {
  [
    { booking_provider: "other-tenant-private-provider" }, { availability_slots: "supported" },
    { create: "supported" }, { booking_links: { in_person: "unavailable", online: "unavailable" } },
    { booking_links: { in_person: "configured", online: "javascript:alert(1)" } },
  ].forEach((data) => { assert.equal(bookingCapabilitiesResponse(response(data), origin), undefined); });
  assert.equal(bookingCapabilitiesResponse({ ...response(), meta: { contract_version: "v2" } }, origin), undefined);
});

void test("booking capabilities allow a disabled provider without advertising executable actions", () => {
  assert.deepEqual(bookingCapabilitiesResponse(response({ booking_provider: "none", upcoming_summary: "unavailable",
    availability_slots: "unavailable", booking_detail: "unavailable", create: "unavailable",
    reschedule: "unavailable", cancel: "unavailable", booking_links: { in_person: "unavailable", online: "unavailable" } }), origin)?.data,
  { booking_provider: "none", upcoming_summary: "unavailable", availability_slots: "unavailable", booking_detail: "unavailable",
    create: "unavailable", reschedule: "unavailable", cancel: "unavailable",
    booking_links: { in_person: "unavailable", online: "unavailable" } });
});

void test("constructs an absolute booking handoff from the authenticated origin only", () => {
  const body = response({ booking_destination: { state: "configured", path: "/booking", url: "https://untrusted.example.test/booking" } });
  assert.deepEqual(bookingCapabilitiesResponse(body, origin), {
    data: { ...response().data, booking_destination: { state: "configured", url: `${origin}/booking` } },
    meta: { contract_version: "v1" },
  });
});

void test("preserves absence and rejects unsafe, inconsistent or unsupported handoff shapes", () => {
  ["disabled", "unconfigured", "unsupported", "unavailable"].forEach((state) => {
    assert.deepEqual(bookingCapabilitiesResponse(response({ booking_destination: { state } }), origin)?.data,
      { ...response().data, booking_destination: { state } });
  });
  [
    { state: "configured", path: "https://other.example.test/booking" },
    { state: "configured", path: "//other.example.test/booking" },
    { state: "configured", path: "/booking?tenant=other" },
    { state: "configured", path: "/booking#contact" },
    { state: "configured", path: "/#contact" },
    { state: "unavailable", path: "/booking" },
    { state: "unknown" }, null,
  ].forEach((booking_destination) => {
    assert.equal(bookingCapabilitiesResponse(response({ booking_destination }), origin), undefined);
  });
  assert.equal(bookingCapabilitiesResponse(response({ create: "unavailable",
    booking_links: { in_person: "unavailable", online: "unavailable" },
    booking_destination: { state: "configured", path: "/booking" } }), origin), undefined);
});
