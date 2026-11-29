# BIZYEET-646: proposed payment mark-received contract

Tracking [BIZYEET-646](https://bizyeet.youtrack.cloud/issue/BIZYEET-646) and its authority decision [BIZYEET-1423](https://bizyeet.youtrack.cloud/issue/BIZYEET-1423).

Status for source review. The [approved V1 matrix](bizyeet-640-v1-contract.md#scope-and-capability-matrix)
includes payment mark-received as a financial mutation. This proposal specifies
the approved authority policy and a bounded public projection for that operation.
Server support, executable schemas, publication, grants, activation and live
acceptance remain delivery gates. The broader issue stays open.

## Intended operation and exclusions

Mark one existing, eligible payment received through its canonical completion
service, preserving financial finalization, immutable tax/history evidence and
conditional canonical communications. Preview, human approval, execution and
read-only outcome reconciliation are distinct operations. Preview cannot finalize
taxes, mark a payment received, send a message or schedule an effect.

This operation does not create a payment, edit its amount/currency, assign it to
a service, collect funds, settle a hosted collector transaction, refund, delete,
convert currencies or perform an arbitrary ledger adjustment. Service deposit
requests and their approvals remain a separate capability. A payment's commercial
source and original collector remain authoritative.

## Authority and conditional communications

Preview, trusted approval, execution and read-only outcome inspection require
`payments.write` and the human's current tenant `payments` action. This covers
payment status, eligible manual confirmation and the payment-local tax summary.
Existing dashboard payment detail and receipt/review workflows use the payments
action. The payment-local tax summary inherits that visibility. Tenant-wide
sales-tax reporting retains its separate tenant-admin gate.

When either automatic communication can send, require `mail.send` and the
human's current tenant `mail` action as well. The added OAuth authority applies
to the whole operation from preview through outcome inspection. Recheck it
before preparing an approval, executing and returning any recorded outcome for
that combined operation, including a failed or uncertain send. Missing
authority denies the combined operation before any financial or communication
effect and before revealing protected details. The client cannot request a
financial-only variant by suppressing a canonical send.

Use a financial mutation approval for every eligible transition. If either email
can send, the same trusted human approval must also authorize the externally
visible send effects. Bind the financial and send requirements to the receipt and
recorded operation. Later policy changes cannot remove the original authority
requirement for inspecting that outcome. Display the financial, tax and communication effects
together with the eligibility and disposition of each message. A recorded
payment or send outcome never creates a new approval.

The originating collection method, selected option, saved manual intent and
retained collector eligibility govern the transition. A checkout that requires
an active selected manual option must have one. A hosted attempt that requires
settlement by its original collector is ineligible for manual confirmation.
A caller-supplied confirmation cannot substitute for either condition.

## Bounded preview and outcome

The public projection distinguishes an executable preview, a non-executable
eligibility finding and a recorded execution outcome. Reject unknown fields.
Every variant carries `version: 1` and the canonical opaque `payment_id`.

| Group | Allowed information |
| --- | --- |
| Executable preview | `eligibility: eligible`, `preview_id`, opaque `source_version`, `expires_at`, `status_before: sent`, `status_after: received`, `received_at`, and IANA `time_zone` for display |
| Preview `money` | `currency`, `scale`, `subtotal_minor`, `tax_total_minor` and `total_minor` |
| Preview `tax` | `mode` (`off`, `manual`, `automatic`), `effective_date` (ISO calendar date), `snapshot_state` (`unfrozen`, `frozen`) and `effect: finalize`. The aggregate tax amount is in `money`. Freezing a snapshot is distinct from recording receipt and collecting tax. |
| Preview `communications` | Fixed `receipt` and `review_request` objects, each with a `disposition` and, for eligible sends only, opaque `recipient_binding` and `content_binding` |
| Non-executable finding | `eligibility` of `ineligible` or `already_received`. For `ineligible`, return one safe `reason` of `not_open`, `manual_confirmation_required`, `original_collector_required`, `canonical_evidence_unavailable` or `communication_unavailable`. No executable ID or approval receipt is issued. |
| Execution outcome | Original `preview_id` and `source_version`, opaque `operation_id`, `financial_state`, `tax_state`, and a fixed `communications` object with both `receipt` and `review_request` states. Return the committed `received_at` when established and optional opaque `audit_reference` for reconciliation. |

The currency is the authoritative uppercase three-letter currency code. The
initial contract requires scale `2` and agreement between the payment currency
and the canonical tax result. A currency that cannot be handled exactly at that
scale is ineligible. Each amount is a JSON integer from `0` through
`9007199254740991`, and subtotal plus tax total must equal total exactly.
The client displays authoritative minor units at that scale without
recalculation. A missing payment currency, a fallback currency, unsupported
scale, contradictory money or an invalid transition fails preparation. A
received historical payment with missing immutable tax evidence is ineligible
for repair through this operation.

Use canonical UTC timestamps with valid Gregorian dates, seconds and optional
three-digit milliseconds. Use the same resolved effective instant throughout
approval and execution. Bind the tax effective date separately where canonical
rules distinguish it from the received instant. Limit the display time zone to
a valid IANA identifier of at most 128 characters. The payment ID follows the
existing public payment read contract. Other opaque IDs and bindings are
server-issued URL-safe values of 16–128 ASCII letters, digits, underscores or
hyphens. Optional fields appear only where defined. Return a safe typed denial
or error before issuing a preview if required facts are unavailable.

For each communication in preview, the disposition is `eligible`, `suppressed`,
`already_completed` or `unavailable`. `suppressed` means canonical policy
definitively prevents that send for the proposed transition. `already_completed`
requires durable success evidence for the same canonical effect. Neither can
send during execution. `unavailable` means the effect cannot be established or
bound. In that case return the non-executable `communication_unavailable`
finding, with fixed `communications` objects containing dispositions only.
A missing delivery row, failed or uncertain attempt, or indeterminate eligibility
does not establish suppression or prior completion.

A recipient binding identifies the exact authorized destination. A content
binding covers the exact approved rendered message, including subject, body,
links and attachment bytes when present. Bind destination, purpose, language,
sender identity and relevant consent or contact preference in the same stored
proposal. Use opaque server-issued references or keyed commitments scoped to
the proposal, with no raw address, reversible encoding or plain digest of
guessable contact data. The trusted human approval surface presents enough
authorized recipient and message detail for informed approval. Keep that detail
out of the public agent payload.

The outcome carries independent financial states `received`, `already_received`,
`not_applied`, `pending`, or `ambiguous`, and tax states `finalized`,
`already_finalized`, `not_applied`, `pending`, or `ambiguous`.
Communication outcomes are `accepted`, `already_completed`, `suppressed`,
`not_attempted`, `failed`, `pending`, or `ambiguous`. `accepted` requires
confirmed send acceptance, without claiming inbox delivery. `failed` requires
evidence of definitive failure, while `ambiguous` represents an unresolved
effect. `not_attempted` requires evidence no send was initiated. Never infer
acceptance or non-delivery from payment success, a missing response or elapsed
time. A known rejection before effects returns a typed error without creating a
financial or send claim.

Exclude raw recipient/sender fields, content, customer addresses, source and
provider identifiers, payment references, credentials, tax registrations,
jurisdiction/location detail, tax line or ledger objects, private costs and
free-form error text. Keep the full canonical evidence subject to its existing
visibility rules.

## Exact preview and trusted human approval

Discovery supplies an opaque canonical payment ID. Resolve the tenant, provider,
user and live authority on the server. Accept the canonical handle as the target.
Endpoint names, request envelopes and capability discovery require separate
implementation review.

The stored proposal must bind tenant, human user, OAuth client, live grant family,
capability, provider/routing identity, payment ID, exact money, financial and
communication effects, effective instant, canonical source versions, expiry and
request hash. The aggregate source version covers the payment revision, commercial
source, collector/manual eligibility, original collection selection, tax
calculation or snapshot and settings, communication policy, recipient and
message inputs, and claims and outcomes for the proposed effects. Include related
records or configuration whenever they can change the proposal. Keep the
underlying versions and evidence server-owned.

Only a trusted human approval boundary can issue a single-use receipt after
showing that proposal and obtaining approval. The model cannot mint a receipt
or substitute conversational confirmation. Execution accepts the approved
preview, receipt and original idempotency identity, never replacement payment,
money, recipient or message fields. The receipt binds the exact proposal and
principal; forged, expired, substituted and reused approvals fail closed.

Recheck live authority and provider identity before effects. Enforce source
version and lifecycle preconditions atomically with the canonical financial
transition; a read followed by an unguarded write is insufficient. Changes to
money, tax treatment, collector/manual intent, related source or communication
policy must conflict or require a new preview and human approval. They cannot
silently change what the existing receipt authorizes.

## Provider, concurrency and recovery fences

Use the canonical payment domain's provider selection independently of CRM
routing. Unsupported providers/collectors must fail before effects; unavailable
providers must return explicit unavailable errors. Neither condition permits
fallback to an inactive ledger or provider-specific logic in the public adapter.
Provider support is unfinished until that provider satisfies these guarantees.

Claim execution durably before effects. Bind the idempotency identity to the
principal, capability, preview and request hash; conflicting reuse cannot replace
the approved intent. Concurrent requests and different keys for the same payment
must not duplicate the financial transition, tax finalization or canonical
communications. Canonical side-effect claims must survive process interruption.

Return a recorded result for an exact completed replay, or an explicit pending/
ambiguous outcome when completion is not yet known. A replay cannot consume a
new approval or initiate another transition. After a lost response, partial
completion or failed result persistence, do not retry the mutation automatically,
replace its key, infer failure from elapsed time or create a substitute payment.

Read-only status must reconcile the original preview and idempotency identity,
with the same live authorization and tenant/provider boundaries. Distinguish
financial completion from receipt and post-sale communication outcomes. A send
failure does not undo finalized financial state or authorize another payment
transition. Any permitted communication recovery needs its own reviewed exact
approval, deduplication and authorization policy; this proposal authorizes none.
Return bounded audit/correlation references and safe recovery evidence, excluding
secrets, raw provider details and unauthorized financial/contact payloads.

## Delivery prerequisites and evidence

Before runtime exposure, implement canonical side-effect-free preparation,
atomic application of the approved source version and durable effect
reconciliation. Preserve the existing canonical completion semantics across
trusted callers. The canonical service owns finalization, tax calculation and
send orchestration.

Future delivery needs canonical service, OAuth, trusted approval, CLI/MCP and
installed-package tests covering exact money/scale and mismatches, provider
variants, stale versions, manual/collector rejection, role/scope reduction and
denial before effects, tenant/grant substitution, approval of payment-only and
combined effects, redaction, suppressed and already-completed dispositions,
recipient/content changes, expired/replaced receipts, concurrent and conflicting
keys, financial/tax/send deduplication, lost responses and interrupted
persistence. Prove preview is side-effect-free and incomplete or uncertain sends
cannot trigger financial replay.

Merged green source checks establish only the proposed contract's source state.
They do not establish feature availability, financial-write acceptance, provider
parity or live success. Release and separately authorized canary evidence remain
required before broader delivery can be called complete.
