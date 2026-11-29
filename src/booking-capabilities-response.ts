const record = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
/** Closed V1 booking capability values shared by response validation and MCP advertisement. */
export const bookingCapabilityProviders = Object.freeze(["none", "setmore", "zoho", "calendly", "custom", "unknown"]);
export const bookingCapabilityStates = Object.freeze({
  upcoming_summary: Object.freeze(["supported", "unsupported", "unavailable"]),
  availability_slots: Object.freeze(["unsupported", "unavailable"]),
  booking_detail: Object.freeze(["unsupported", "unavailable"]),
  create: Object.freeze(["external_link_only", "unsupported", "unavailable"]),
  reschedule: Object.freeze(["unsupported", "unavailable"]),
  cancel: Object.freeze(["unsupported", "unavailable"]),
});
export const bookingCapabilityLinkStates = Object.freeze(["configured", "unavailable"]);
const bookingDestinationStates = Object.freeze(["disabled", "unconfigured", "unsupported", "unavailable"]);

const projectDestination = (value: unknown, create: unknown, origin: string): Readonly<Record<string, unknown>> | undefined => {
  if (!record(value)) return undefined;
  if (value.state === "configured" && value.path === "/booking" && create === "external_link_only") {
    return Object.freeze({ state: "configured", url: new URL("/booking", origin).href });
  }
  if (typeof value.state === "string" && bookingDestinationStates.includes(value.state) && value.path === undefined) {
    return Object.freeze({ state: value.state });
  }
  return undefined;
};

/** Validate a canonical booking capability matrix and omit unrequested backend metadata. */
export const bookingCapabilitiesResponse = (body: unknown, origin: string): Readonly<Record<string, unknown>> | undefined => {
  if (!record(body) || !record(body.data) || !record(body.meta) || body.meta.contract_version !== "v1") return undefined;
  const { data } = body;
  const links = data.booking_links;
  if (!record(links)) return undefined;
  if (!bookingCapabilityProviders.includes(data.booking_provider as string)
    || Object.entries(bookingCapabilityStates).some(([key, allowed]) => !allowed.includes(data[key] as string))
    || !["in_person", "online"].every((key) => bookingCapabilityLinkStates.includes(links[key] as string))
    || (data.create === "external_link_only") !== ["in_person", "online"].some((key) => links[key] === "configured")) return undefined;
  const destination = data.booking_destination === undefined ? undefined : projectDestination(data.booking_destination, data.create, origin);
  if (data.booking_destination !== undefined && destination === undefined) return undefined;
  return Object.freeze({ data: Object.freeze({ booking_provider: data.booking_provider,
    ...Object.fromEntries(Object.keys(bookingCapabilityStates).map((key) => [key, data[key]])),
    booking_links: Object.freeze({ in_person: links.in_person, online: links.online }),
    ...(destination === undefined ? {} : { booking_destination: destination }) }),
  meta: Object.freeze({ contract_version: "v1" }) });
};
