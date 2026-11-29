# BIZYEET-646: proposed payment mark-received contract

Tracking: https://bizyeet.youtrack.cloud/issue/BIZYEET-646

Status: proposal for source review. The [approved V1 matrix](bizyeet-640-v1-contract.md#scope-and-capability-matrix)
includes payment mark-received preview/execute under `payments.write` as a
financial mutation. This proposal develops that boundary; it does not approve
unresolved policy, advertise a command, define an executable schema, or establish
server support. Publication, grants, activation and live acceptance remain
separate gates. The broader issue stays open.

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

## Money and financial meaning

A proposal must identify the exact payment and the financial effect the human
will approve:

- Explicit authoritative currency and exact integer minor-unit subtotal, tax
  total and total, with a documented currency scale. Use a serialization that
  preserves integers exactly; a future schema must choose and test its bounds.
- Canonical tax treatment and any resulting tax-finalization effect, including
  whether values are already finalized. Display amounts according to that
  currency's scale without recomputation by CLI/MCP adapters.
- Existing status, intended received state, effective received instant and its
  timezone presentation. Resolve and bind any default instant before approval;
  do not silently replace it with execution time.
- Any authoritative manual-confirmation evidence or collector eligibility needed
  for that payment. A caller's assertion is not proof of hosted settlement.

Never infer a missing currency from tenant defaults, reinterpret an amount in
another currency, round a floating-point value into an approved amount, or
silently repair inconsistent legacy money. If the canonical source cannot
establish the exact amount, scale, currency and eligible transition, preparation
must fail explicitly. No payment may be marked received as a way to resolve that
ambiguity. Existing received payments require explicit canonical replay/already-
completed semantics; they cannot authorize another financial or send effect.

## Authority and conditional communications

The approved baseline requires `payments.write` intersected with the human's
current tenant permission for the payment operation. It does not establish that
this scope alone authorizes every tax view, manual confirmation or outbound
message. No generic admin authority or new scope is granted by this document.

Canonical completion can conditionally generate a receipt and post-sale/review
communication. A future preview must describe each potential external effect,
its permitted recipient/purpose, the exact content or approved content binding,
and whether it is eligible, suppressed by canonical policy, already completed,
or unavailable. Display only information the current human may access. Do not
suppress a required canonical effect to fit a weaker approval class, fabricate
an always-no-send mode, or claim a send succeeded merely because financial
finalization succeeded.

The following decisions are unresolved and block runtime exposure:

- Which live role/action authorizes each financial, tax, manual-confirmation and
  communication effect, including permission to inspect its preview and outcome?
- Does a conditional canonical send require `mail.send` and its existing live
  permission in addition to `payments.write`, or another explicitly approved
  policy? What approval class represents the combined effect?
- What exact public payload binds tax evidence, message content, recipients,
  communication eligibility and versions without exposing private financial or
  contact information? How is a no-send or previously-sent outcome represented?

Until reviewed decisions cover all possible effects, the operation must remain
unavailable. A source proposal or existing generic financial approval is not a
substitute for those decisions.

## Exact preview and trusted human approval

Discovery supplies an opaque canonical payment ID. The server resolves tenant,
provider, user and current authority; inputs cannot select a tenant/provider or
substitute a raw provider ID. Exact endpoint names, payload fields and capability
discovery remain future reviewed contracts, not paths to infer from this plan.

The stored proposal must bind tenant, human user, OAuth client, live grant family,
capability, provider/routing identity, payment ID, exact money, financial and
communication effects, effective instant, canonical source versions, expiry and
request hash. Include all record/configuration/eligibility versions whose change
could invalidate the approved intent. Private source data stays server-owned;
public output uses an explicit bounded projection.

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

Before runtime implementation, resolve the open authority/effect/schema choices
above and reconcile the canonical preparation, atomic transition and durable
recovery boundary. Reuse the same completion semantics as other trusted callers;
no CLI/MCP-local finalization, tax calculation or send orchestration.

Future delivery needs canonical service, OAuth, trusted approval, CLI/MCP and
installed-package tests covering exact money/scale, provider variants, stale
versions, manual/collector rejection, role/scope reduction, tenant/grant
substitution, expired/replaced receipts, concurrent and conflicting keys,
financial/tax/send deduplication, lost responses, interrupted persistence and
separate notification recovery. Preview must be proven side-effect-free.

Merged green source checks establish only the proposed contract's source state.
They do not establish feature availability, financial-write acceptance, provider
parity or live success. Release and separately authorized canary evidence remain
required before broader delivery can be called complete.
