# BIZYEET-645: proposed service deposit command contract

Tracking: https://bizyeet.youtrack.cloud/issue/BIZYEET-645

Status: proposed for contract review. These commands are not implemented by this
document. Contract review is separate from implementation review, package release,
capability enablement and production acceptance. No live request or send is
authorized here.

## Scope and authority

Add one service-bound deposit-request lifecycle to the CLI. A successful execution
can send a customer deposit-request email and create its pending payment. This is
an externally visible send with a financial effect, not a read or reversible edit.
Payment receipt/finalization, refunds, arbitrary payment creation, service edits,
bulk sends and silent currency conversion remain outside this operation.

The exact required OAuth grants are **both `payments.write` and `mail.send`**.
Each must intersect with the human user's current tenant permissions and the
server's live grant policy. Existing read grants or `customers.write` alone do not
authorize this operation. The server derives tenant, principal and provider from
the authenticated resource-bound session; no command accepts a tenant ID,
provider selector, dashboard cookie or replacement credential.

The proposed approval class is **`externally_visible_send`** for capability
`services.deposit_request`. Only the trusted out-of-band approval boundary may
issue a receipt after a human reviews the exact preview. Model output or a chat
confirmation cannot substitute for that receipt.

## Proposed command and public API lifecycle

The following names are proposals, not runnable installation guidance.

| Proposed command | Canonical OAuth request | Effect |
| --- | --- | --- |
| `services deposit preview <service-id> --input-stdin` | `POST /api/agent/services/deposit-preview` | Prepare one bounded proposal; no customer send or payment creation |
| `services deposit execute <preview-id> --idempotency-key <uuid> [--receipt-stdin]` | `POST /api/agent/services/deposit-execute` | Execute only the exact human-approved proposal |
| `services deposit status <preview-id> --idempotency-key <uuid>` | `GET /api/agent/services/deposit-status` | Read the outcome associated with the original identifiers |

Use the existing selected OAuth profile and credential handling. The opaque
service ID comes from a canonical service read and is passed unchanged. Preview
reads bounded structured JSON from a private pipe: `deposit_amount`, `due_at`,
`due_text` and `memo` are strings. The adapter adds `resource_id` from the positional
target; the canonical server validates and normalizes financial terms. Neither
unrecognized keys nor caller-supplied template, recipient, provider or approval
fields may silently pass through.

Preview must display the service identity, amount and its authoritative currency
context, due terms, memo, customer-message effect, pending-payment effect,
warnings, expiry and server-issued approval path. If the server cannot supply
sufficient amount/currency context for a meaningful review, that is an
implementation gate; the CLI must not infer a currency. Preparing a proposal may
persist approval metadata, but must not send mail or create the payment.

Execution sends only `preview_id`, `approval_receipt` and `idempotency_key`.
The receipt is obtained through the existing private interactive/stdin boundary,
never a positional argument, environment variable or printed result. Do not
accept replacement business fields at execution. Before effects the server must
recheck live authority, proposal expiry, service/version, routing and prepared
message preconditions. A changed precondition requires a fresh reviewed preview;
it must not silently alter the approved request.

## Retry and reconciliation

Preserve the original preview ID and idempotency key before execution. Do not
automatically retry a preview or execution POST, including after authorization
refresh, timeouts or a lost connection. A deliberate same-key replay must return
the recorded result or pending/reconciliation state without sending again.

After an uncertain execution, query status with those original identifiers.
Status must distinguish pending, succeeded, failed and ambiguous/unknown outcomes,
preserve `retry_mutation: false` and report when reconciliation is required.
Elapsed time alone is not proof that a send failed. Never generate a replacement
key or preview to resolve uncertainty. Email acceptance and payment persistence
can have different outcomes: display the authoritative notification,
`payment_created` and reconciliation facts without converting missing or unknown
facts to false. A send accepted by a provider does not prove customer delivery.

The status request uses `preview_id` and `idempotency_key` query parameters and
the existing V1 selector convention. It carries no approval receipt or replacement
financial terms. Output retains safe request/audit references and excludes raw
provider responses, private customer metadata and credentials.

## Provider support and errors

Support comes from the canonical service and current server capability, never
from a provider name or configuration alone. This proposal establishes no live
support claim for any CRM, payment or mail provider. The later implementation
must record supported combinations and their tested preconditions before enablement.

Preserve existing public error normalization: `unsupported_operation` (including
the canonical `crm_operation_unsupported` alias) means the selected operation
cannot be supported; `provider_unavailable` means a temporary provider failure.
Neither becomes empty success or a fallback to another provider/storage source.
Retain authorization, invalid-input, approval-required, conflict, rate-limit,
delivery-failure and ambiguous-execution distinctions from the server. An
unrecognized error must fail safely, not imply that no send occurred. Exact safe
projection and CLI exit mapping require contract tests against the existing error
adapter before implementation is considered complete.

## Implementation evidence and rollout gate

Required synthetic evidence for a later implementation:

- Strict input bounds and allowlist, exact endpoint/method/body/query contracts,
  safe response/error projection and unchanged opaque IDs.
- Both grants and live role checks; missing/revoked grants, cross-tenant targets,
  expired/forged/replaced receipts, stale service/message/routing preconditions.
- Side-effect-free preview; explicit human approval; one canonical send/payment
  effect; concurrent execution and same-key replay; uncertain provider responses,
  failed outcome persistence and status recovery without a new mutation.
- Supported, unsupported and unavailable provider cases, with no fallback.
- Packed installed-command HTTPS tests using synthetic loopback fixtures for
  preview, execute, replay, status and rejected/ambiguous outcomes. These prove
  client behavior, not server atomicity or production delivery.
- Canonical server and isolated approval/API tests for server guarantees, with
  email/provider stubs and synthetic databases only.

First review this command-risk contract. Then implement and review the bounded
client adapter and its tests through normal signed PRs. Before release or
enablement, reconcile the deployed canonical contract, exact provider support,
required checks and release evidence. Any production registration, grant change,
canary, send or financial mutation needs its own explicit authorization. No
private MCP release is required to review this CLI contract. This document alone
does not complete BIZYEET-645 or approve rollout.
