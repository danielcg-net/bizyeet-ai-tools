# BizYeet CLI

Public CLI, shared API contracts, schemas, and Codex guidance for tenant-authorized BizYeet AI agents.

`@bizyeet/cli@0.1.0-beta.2` is published on npm’s `beta` channel. See the
[signed GitHub prerelease](https://github.com/danielcg-net/bizyeet-ai-tools/releases/tag/cli-v0.1.0-beta.2),
[exact-version installation and upgrade](https://github.com/danielcg-net/bizyeet-ai-tools/blob/main/docs/installation.md), and the
[changelog](CHANGELOG.md) for commands and scopes. The `latest` and `bootstrap`
tags still point to `0.0.0`. Current server capabilities and live tenant
permissions govern business operations. The hosted MCP runtime is deployed
independently.
The official source repository hosts the companion guidance in `docs/` and
`skills/`, which users install separately from the CLI.

The shared `createCanonicalCrmClient` transport is available for CLI/MCP adapters
after their OAuth flow obtains a resource-bound access token. It calls only the
canonical agent API and preserves server counts, opaque IDs, cursors and errors.
It does not implement login or add user-facing CLI commands. See the
[canonical read contract](docs/canonical-crm-contract.md).

## Security model

The CLI authenticates a human tenant user through OAuth. It never uses API
keys, personal access tokens, shared dashboard passwords, or embedded client
secrets. The server derives tenant identity and intersects OAuth scopes with
the user's current BizYeet permissions on every request.

This repository intentionally excludes BizYeet backend source, tenant data,
production configuration, Terraform state, deployment credentials, and OAuth
signing material.

## Development

Requires Node.js 24 or newer.

The `typescript-build` npm alias supplies the stable TypeScript 7 `tsc`
executable. The `typescript` alias supplies the TypeScript 6 compatibility API
for ESLint and the routing checker. Keep both aliases. TypeScript ESLint uses
the `@typescript/native` alias for its experimental TypeScript 7.1 parser.
See Microsoft's
[side-by-side setup](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/#running-side-by-side-with-typescript-6.0).

```sh
npm ci
npm run check
```

## CLI authentication

Install from a released package, then use the approved OAuth issuer for the
tenant origin you are accessing. Do not substitute an API key, password,
tenant ID, or copied bearer token.

Use `bizyeet --version` to report the installed package version without making
a network request or reading stored credentials.

`bizyeet diagnostics` reports the package/runtime version, OS/architecture and
runtime requirement, with the official releases link for manual updates. It
does not access credentials, call the network, claim that this is the latest
release, or install updates. Use `bizyeet auth check` separately to verify
server authorization. Source metadata does not establish package publication.

```sh
# Browser Authorization Code + PKCE S256 flow.
bizyeet auth login --issuer https://your-bizyeet-origin

# Headless Device Authorization flow.
bizyeet auth login --device --issuer https://your-bizyeet-origin

bizyeet auth status
bizyeet auth check
bizyeet auth logout
```

`auth status` inspects the selected profile's local credential expiry and reports
`verification: "local_only"`; it does not prove current server authorization.
`auth check` verifies the existing OAuth session with the server, refreshing and
safely persisting credentials when necessary, and reports the server-resolved
tenant and granted scopes without reading customer data. Individual commands
still enforce current permissions. Use `--profile <name>` to select a stored
connection; profiles never override the server's tenant decision.

`auth logout` revokes a bound profile's grant before deleting local credentials.
Repeating `auth login` retires that profile's previous refresh grant before starting
replacement authorization, including when changing issuer or requesting write access.
If revocation fails, credentials are retained and no replacement login starts.
After successful revocation, cancelling the new authorization requires signing in
again; the retained old record does not restore the retired grant. Unbound legacy
profiles require dashboard revocation and explicit local logout before replacement.
Scope syntax is checked before touching the current grant. If saving a newly
issued credential fails, login attempts to revoke that new grant; if revocation
also fails, it explicitly directs you to revoke the connection in dashboard
settings. Neither failure is reported as a successful login.
Commands for the same profile use a separate cross-process operation lock,
including authorization, refresh and logout. A concurrent command fails after
bounded contention rather than overwriting another login. An abandoned
`.profile-<name>.lock` directory requires operator recovery after confirming no
command still owns it; it contains no credentials. Different profiles remain independent.
If discovery or revocation fails, it exits unsuccessfully and retains credentials
so you can retry. `revocation: "local_only"` applies only when the stored record
has no usable server binding, such as an unbound legacy record.

Issuer, public client ID and tokens are saved together in one protected credential
record. Legacy `profiles.json` metadata is not used to route authenticated requests
or reuse a client registration. If you have credentials created by an earlier CLI
without this identity binding, revoke the old connection in dashboard settings,
run `bizyeet auth logout` for that profile, then complete `bizyeet auth login`.
They are never silently migrated using public metadata. Logout can clear an
unbound legacy record locally but cannot safely revoke it remotely; revoke that
old connection from the dashboard if needed. Refresh preserves the binding.

The browser flow uses an ephemeral `127.0.0.1` callback with a fresh PKCE
challenge and state. Waiting for the browser callback expires after five minutes
and closes the listener; start a new login if authorization was abandoned.
Device polling rejects advertised intervals below one second or beyond supported
timer bounds, defaults an omitted interval to five seconds, and honors slowdown.
Device authorization lifetimes are limited to fifteen minutes; longer advertised
lifetimes are rejected before polling. Token exchanges reject empty or
whitespace-bearing access tokens before reporting a successful login.
Device registration explicitly requests the device-code and refresh grants.
Both login flows register only their requested scopes (default `customers.read`)
and require the server to return exactly that scope set before authorization.
Deploy the scope-aware server before this client; older servers without an
explicit scope assignment fail closed with administrator guidance.
Registration must explicitly assign the selected login flow and refresh-token
grant with secretless authentication. A missing or insufficient assignment stops
login with an administrator-facing diagnostic; requested grants are not assumed
to have been granted. Browser login also requires the code response type (the
default when omitted).
Switching from a browser or legacy profile registers a device-capable client;
later device logins reuse it only after a successful device exchange has been
recorded in that same issuer's protected profile with registration version 2 and
an exact matching registered scope set. Legacy or differently scoped clients
register again rather than reusing broader eligibility.
Verification links must use HTTPS on the selected issuer origin, without
credentials or fragments; unsafe links are rejected before being displayed.
The device flow prints its verification URI and user code
to stderr. Successful token values are never printed. Where the platform has a
native credential service, the CLI stores credentials there. On POSIX systems,
an unavailable service permits the owner-only file fallback. It requires an
owner-owned mode-0700 configuration directory and an owner-owned mode-0600
regular credential file; symbolic links and multiply linked files are rejected.
Permissions and ownership are checked on the same open file that is read.
Do not place the configuration directory inside an untrusted/shared writable
parent. An explicitly configured `XDG_CONFIG_HOME` must be nonempty and absolute;
empty or relative paths fail instead of writing credentials into the workspace.
Fallback saves/removals hold an exclusive `.credentials.lock` directory across
the collection read and atomic replacement so other profiles are not overwritten.
Contention retries at most 50 times with a 100 ms delay, then fails without
removing another process's lock. A killed owner can leave an abandoned lock:
stop all BizYeet commands and verify there is no live owner before an operator
removes only that empty lock directory. Never delete credential files to recover
the lock. This serializes local file updates, not overlapping OAuth refresh
requests for the same profile; do not run those refreshes concurrently.
If an operation completes but its outer profile lock cannot be removed, the CLI
preserves that operation's response and exit code. It emits a separate JSON
warning on stderr with code `profile_lock_cleanup_failed`. Do not repeat a
completed mutation: stop commands and recover only the abandoned lock after
checking that no live process owns it.
In POSIX auto mode, protected `credential-authority.json` metadata records which
store owns the current credential generation; it contains no OAuth tokens.
An exclusive `.credential-authority.lock` serializes ownership and store updates.
The new generation is recorded before a secret write. Recovery accepts only that
generation, so a returning native service cannot revive an old fallback-era token,
and failed fallback cleanup cannot override a newer native save. Incomplete saves
without a matching record require re-login. Conflicting legacy stores without an
ownership record also require re-login; auto mode does not guess which is newer.
Do not delete or roll back ownership metadata independently of credentials.
If immediate recovery cannot verify a failed save, the CLI retires its generation
before revoking the grant, preventing later reads from reviving revoked tokens.
If retirement cannot be confirmed either, the command stops with an uncertain
storage outcome instead of claiming success or automatic revocation. Stop using
that profile, revoke the connection in dashboard settings, and repair credential
storage before signing in again.
Logout reports failure if native deletion cannot be confirmed. Restore native
service access and retry; an unavailable service is not proof that it is empty.
Windows requires its native credential
manager: POSIX mode bits do not prove owner-only Windows access, so plaintext
fallback is refused. A locked credential service fails closed rather than
copying a token to a fallback file.

Headless POSIX harnesses whose native service denies access can explicitly set
`BIZYEET_CREDENTIAL_STORE=file` in their trusted launch environment. This selects
the same permission-checked file store for login, refresh, reads and logout; it
does not probe, copy or delete native credentials. Use a dedicated profile and
a trusted private `XDG_CONFIG_HOME`, keep this setting consistent for that
profile, and perform OAuth login normally. These files are plaintext: protect
them from backups, artifacts, shared volumes and other workspace processes.
They are not a defense against a process already running as the same OS user.
The default `auto` mode still never interprets locked/denied access
as permission to downgrade. File mode remains forbidden on Windows. An unknown
setting fails closed without echoing its value. Switching modes is not a
credential migration; logout only revokes/removes the selected store's grant
in file mode, so manage any separate native profile independently.

## Bounded read commands

Canonical list/detail response bodies are streamed with a 1 MiB byte limit,
including error responses. Oversized responses fail explicitly without parsing
or retrying them; they are never reported as an empty result. Write responses
retain their separate 32 KiB limit. OAuth discovery, registration, token/device
responses and the identity probe have a 64 KiB limit, including error bodies.
The reader consumes chunks iteratively and cancels/releases its reader on failure;
response content is never included in parser errors.

The V1 client intentionally exposes explicit business commands only. It has no
raw HTTP, SQL, tenant-selection, bulk-export, or caller-supplied output-path command.

Use `--export` on customer or lead `list`/`get` commands to save the complete bounded
canonical JSON response in a generated private local file. Responses above 32 KiB
use the same mechanism automatically. Stdout contains only a versioned path,
byte-count and continuation-cursor summary. Export does not follow the cursor or
fetch another page; use the normal list options to select the next bounded page.
Existing fields and provider/tenant permissions still apply. OAuth credentials,
auth output, errors and mutation responses are not exported by this mechanism.

Exports use an owner-only temporary directory and exclusive generated filename.
POSIX exports require 0700 directory/0600 file protection; Windows verifies a native
current-user-only ACL before writing data. Unsupported protection fails closed;
the CLI does not print the response as a fallback. Files remain until you remove
them: inspect the returned path and delete its export directory when finished.
Do not commit or upload customer exports into logs, telemetry or build artifacts.
On failure, inspect private export directories for incomplete files before retrying.

```sh
bizyeet customers list --limit 25 --search "acme"
bizyeet customers get customer_opaque_id --fields id,name
bizyeet leads list --limit 25 --search "acme" --fields id,name
bizyeet leads get lead_opaque_id --fields id,name
```

Customer and lead reads use `customers.read` and the same canonical provider
routing as the dashboard. Both list and exact reads support `--fields` (at most
20 field names); the server applies the authorized projection. Draft lead
write source commands are described below; they are not released.

Service reads use the same OAuth `customers.read` scope and canonical routing:

```sh
bizyeet services list --limit 25 --fields id,name,pricing_revision
bizyeet services get service_opaque_id --fields id,items,pricing_revision
bizyeet services history service_opaque_id --limit 25
bizyeet services payments service_opaque_id --limit 25 --fields id,amount,status,currency
```

Line handles and revision tokens are opaque server facts, not native database IDs.
List projections cannot include items; use detail reads. Private costs are excluded.
Service history returns only status transitions and timestamps; its cursor is
bound to that service. These source commands and MCP declarations require a
compatible deployment and do not imply package publication or live-tenant
validation. Service-linked payments require both `customers.read` and
`payments.read`; private relationship fields and provider metadata are excluded.
Service create/update commands have separate trusted approval requirements;
these read commands grant no write authority.

Quote reads also use `customers.read` and canonical routing:

```sh
bizyeet quotes list --limit 25 --fields id,title,pricing_revision
bizyeet quotes get quote_opaque_id --fields id,items,pricing_revision
```

Quote line handles are returned by compatible server versions and must remain
opaque. Costs and private contact metadata are excluded. Quote editing, sending,
acceptance, and decline are not yet exposed by this CLI; these read commands and
matching MCP declarations do not imply those actions are deployed or authorized.

Catalog reads require `customers.read` and a server deploying the canonical
catalog OAuth endpoints (deployment is still pending):

```sh
bizyeet catalog list --limit 25 --search transfer --fields id,name,unit_price
bizyeet catalog get catalog_opaque_id --fields id,name,unit_price
```

The server composes the permitted catalog sources; the CLI does not select a
CRM/provider or expose private costs. Optional fields may be absent. Preserve
opaque IDs and cursors unchanged. If catalog changes invalidate a cursor, restart
discovery explicitly; the CLI never silently restarts. Catalog writes are not
exposed by these commands.

Catalog, quote and service search accepts at most 120 Unicode code points.
Oversized or malformed Unicode is rejected, never truncated.

List pages are capped at 100 records. Resource IDs and cursors are opaque;
never replace them with URLs, database IDs, or tenant identifiers. All command
results use the versioned BizYeet JSON envelope on stdout. Diagnostics and
errors use stderr with deterministic exit codes.

For an ID beginning with an option-like prefix, put options before `--` and the
single literal ID after it: `bizyeet customers get --profile default -- --opaque-id`.
The same separator works for update previews; put `--input-stdin` before `--`.
Anything after the separator is an ID, not a help, JSON, or profile option.
For an opaque cursor beginning with `--`, use `--cursor=<value>`, for example
`bizyeet customers list --cursor=--next-page`. The equals form preserves the
entire value, including additional equals signs, without treating it as a flag.
These option and separator rules apply to lead reads too. Reuse a cursor only
with the same resource, search, fields and profile; start a fresh list when the
server reports an expired or incompatible cursor. The CLI never switches
providers or follows pages automatically.

## Read payments

Payment reads require a server with the payment-read contract deployed, an OAuth
grant containing `payments.read`, and the user's current payment permission.
They use the canonical payment provider independently of the CRM provider.

```sh
bizyeet payments list --limit 25 --status sent --sort amount --dir asc --fields id,amount,currency
bizyeet payments list --date-field received_at --start 2026-09-01T00:00:00Z --end 2026-10-01T00:00:00Z
bizyeet payments get payment_opaque_id --fields id,amount,currency --export
```

Status filters are `sent` or `received`. Date fields are `created_at`, `sent_at`,
`received_at`, or `due_at`; boundaries use UTC timestamps with inclusive start
and exclusive end. Sort fields are `created_at`, `sent_at`, `received_at`,
`status`, and `amount`, with `asc` or `desc` direction. Search is capped at 120
characters and searches public payment facts, not private customer information.

`--fields customer,service` opts into canonical relationship references and
additionally requires `customers.read`. Unavailable or missing relationships
are explicit, not replaced by inactive-provider data. Payment IDs and cursors
remain opaque; continue with identical filters, projection, ordering and profile.
Amounts retain their currency: these commands do not aggregate or convert them.
The same read contract is exposed by `bizyeet_payments_list` and
`bizyeet_payments_get` MCP tools for payment-only fields. Use
`bizyeet_payments_list_with_relationships` or `bizyeet_payments_get_with_relationships`
with an explicit `customer` or `service` field for relationships; these tools
advertise both `payments.read` and `customers.read`.

## Mark a payment received

Use these commands with an OAuth profile and a BizYeet server that has enabled
the payment-received API. The operation requires `payments.write` and current
payment permission. When the preview includes an automatic customer message,
the operation also requires `mail.send` and current mail permission. The server
operator must enable `AGENT_PAYMENT_RECEIVED_ENABLED` before using these commands
in that environment. The published beta.2 CLI provides these commands when the
server advertises the capability.

```sh
bizyeet payments mark-received preview "$PAYMENT_ID"
bizyeet payments mark-received execute "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
bizyeet payments mark-received status "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
```

Use a payment ID returned by `payments list` or `payments get`. An eligible
preview shows the status change, exact minor-unit amounts, tax effective date
and disposition of each automatic message. Open
`<issuer>/dashboard/#/agent-approvals/<preview-id>` in the signed-in dashboard.
Review the amounts and messages, then approve the exact proposal to obtain its
single-use receipt. Enter the receipt at the execution prompt or pipe it through
`--receipt-stdin` in a trusted shell.

Execution waits up to 30 seconds for the server response. Keep the original
preview ID and idempotency UUID. Use `status` with both after a missing or
uncertain execution response. Status reports the financial, tax and individual
message outcomes. An `accepted` message has provider acceptance.
The recovery command only reads evidence for the original execution.

## Read bookings

Servers with the canonical upcoming-booking contract deployed support a bounded,
provider-aware count of upcoming bookings. It is not a list of appointments,
availability, booking detail, or a create/reschedule/cancel operation.

Request the exact `bookings.read` scope during OAuth login; the default
`customers.read` login is intentionally insufficient:

```sh
bizyeet auth login --issuer https://your-bizyeet-origin --scope bookings.read
bizyeet auth check
bizyeet bookings upcoming --hours 168
bizyeet bookings capabilities
```

`--hours` is an integer from 1 through 720 and defaults to 168. The server owns
provider routing and current booking permission checks; unavailable, disabled,
and unsupported providers remain explicit errors. Do not infer a bookable slot,
provider action, or tenant from a successful count. The matching MCP tool is
`bizyeet_bookings_upcoming` and advertises the same `bookings.read` OAuth scope.

`bookings capabilities` reports configured support for upcoming summaries, slots,
detail, creation, rescheduling, cancellation and booking links. Servers that
include `booking_destination` can provide a same-tenant `/booking` URL for a
human to use. The CLI displays the URL without opening it and omits provider
URLs and customer data. Disabled, unconfigured, unsupported and unavailable
destinations have no URL. Older servers omit the destination field.
`external_link_only` describes a link handoff. The CLI cannot create a booking.
Use the bounded upcoming read to verify provider-read health. The read-only MCP
tool `bizyeet_bookings_capabilities` (`bookings.read`) reports the capability
matrix without the destination.

## Communication history contract (not yet released)

This source contract requires the matching canonical backend deployment, which
is still pending. It is not evidence of a published or production-ready feature.

```sh
bizyeet customers communications <opaque-id> --page 1 --limit 10
bizyeet leads communications <opaque-id> --profile <name>
bizyeet quotes communications <opaque-id>
bizyeet services communications <opaque-id>
bizyeet payments communications <opaque-id>
```

Each command requests one page of immutable BizYeet delivery metadata, not a
provider inbox. Use server-issued opaque IDs without interpreting their format.
Pages range from 1 to 10000; limits are 10, 20 or 50 (default 10). The server can
clamp a page beyond the end; the response includes the actual page and total.
There is no automatic traversal, provider selection or fallback. Unsupported
provider operations remain errors rather than an invented empty result.

Only delivery identity, kind, status, source type, role, trigger, status-event and
timestamp metadata are permitted. Bodies, subjects, addresses, parent IDs,
provider identifiers/errors and tenant internals are excluded. Payment history
requires `payments.read`; the other families require `customers.read`, in
addition to current server-side permissions. `--export` uses the protected read
export path; neither history nor export sends a message or modifies a record.

## Read expenses

Servers with the canonical expense-read contract deployed support OAuth `expenses.read`:

```sh
bizyeet expenses list --limit 25 --currency CAD --start 2026-09-01 --end 2026-09-30
bizyeet expenses get <opaque-id> --fields amount,currency,status --export
```

Expense dates are inclusive calendar days, not UTC timestamp intervals. Read output is a
persisted view: it does not generate recurring expenses, and an empty page does not prove
that no scheduled costs are due. Amount strings and currencies are preserved without
conversion. Notes and native tenant or schedule identifiers are never readable through this
interface. Use the returned opaque IDs and cursor; do not substitute native database IDs.
Live OAuth scope and dashboard expense permission are enforced by the canonical API.
`--profile` and secure `--export` use the shared read flow.

Recurring expense schedules have separate read-only list and exact-get commands:

```sh
bizyeet expenses schedules list --limit 25 --frequency monthly --active 1
bizyeet expenses schedules get <opaque-schedule-id> --fields name,amount,frequency
```

The matching MCP tools are `bizyeet_expense_schedules_list` and
`bizyeet_expense_schedules_get`, also using `expenses.read`. A schedule ID is
opaque and distinct from an expense ID. Internal notes and tenant identifiers
are excluded. These reads never create or materialize expense occurrences.

### Approved standalone expense changes

Servers with standalone expense writes enabled require a separate `expenses.write`
grant and the live expense permission. Preview shows the exact amount, currency,
incurred and paid dates, status, and how the record contributes to operating-expense
reports. Review it in the dashboard and collect the human approval receipt before
execution. Standalone entries cover bookkeeping. Recurring schedules have their own authority.

```bash
bizyeet expenses create preview --input-stdin < expense.json
bizyeet expenses update preview <expense-id> --input-stdin < changes.json
bizyeet expenses create execute <preview-id> --idempotency-key <uuid>
bizyeet expenses create status <preview-id> --idempotency-key <uuid>
```

For creation, pass a single object with `name`, `category`, exact decimal-string
`amount`, `currency`, and `incurred_on`. Optional fields are `vendor`,
`paid_on`, and `status` (`due`, `paid`, or `skipped`). The update input
contains only changed fields. Set `vendor` or `paid_on` to `null` to clear it.
Use the granted profile and the canonical expense ID from a prior read.

For edits, use `expenses update execute` and `expenses update status`.
Enter the receipt using hidden terminal input or a pipe with `--receipt-stdin`.
Use status with the original preview ID and idempotency key after uncertain
execution.

## Tax collection reports

Servers with the canonical tax-report contract deployed support:

```sh
bizyeet reports taxes --range 30d --currency CAD --limit 25
bizyeet reports taxes --range custom --start-date 2026-03-01 --end-date 2026-03-31 --fields amount_minor,currency --export
```

Tax reads require `reports.read` and the user's live tenant-admin role. They
return immutable ledger entries and separate currency totals in integer minor
units, not a filing-ready tax return. `month` means month-to-date; `7d` and `30d`
include today and the preceding calendar days. Custom date labels are inclusive
in the tenant timezone; returned UTC instants are inclusive-start/exclusive-end.
The caller cannot override the tenant, provider or timezone.

Use `--page` and `--limit` for bounded pagination. Private `reason` and
`registration_number` require explicit `--fields` selection. The CLI strips
unknown output fields and does not calculate tax or combine currencies.
`source.readCompletedAt` indicates read completion, not a snapshot guarantee.
For rolling ranges, the calendar anchor must match that timestamp in the tenant
timezone, allowing the request's 15-second timeout window to cross midnight.
The CLI command does not imply that a server has deployed the corresponding
endpoint; unsupported or unauthorized requests fail explicitly.

## Margin reports

Servers with the canonical margin-report contract deployed support:

```sh
bizyeet reports margin --kind completed_services --range month --limit 25
bizyeet reports margin --kind active_services --range custom --start-date 2026-03-01 --end-date 2026-03-31 --fields revenue,actual_cost,margin_amount --export
```

Margin reads require `reports.read` and the user's live tenant-admin role. The
canonical server selects the tenant, provider, timezone and source; unsupported
providers fail explicitly. The report separates currency totals and distinguishes
missing costs from zero costs. `sent_quotes` is forecast, `active_services` is
exposure, and `completed_services` is realized activity; the CLI does not merge
those views or recalculate margins. Custom date labels are inclusive in the
tenant timezone, while returned UTC instants are inclusive-start/exclusive-end.
`source.readCompletedAt` is freshness evidence, not a snapshot guarantee.
`--page` and `--limit` bound pagination to 50 rows per request; private cost
fields require explicit `--fields`. The client strips unrequested row fields and
never treats a provider error as an empty report. This source command is not a
package release or evidence of a live tenant read.

## Operational Sales reports

Read Service commitments or event-dated payment activity with a report-admin
profile that has `reports.read` and `customers.read`. Payment details and
financial totals also require `payments.read` and the live payments action.

```bash
bizyeet reports sales --mode cohort --start-date 2026-10-01 --end-date 2026-10-31 --currency CAD
bizyeet reports sales --mode activity --start-date 2026-10-01 --end-date 2026-10-31 --limit 25
bizyeet reports sales --mode cohort --start-date 2026-10-01 --end-date 2026-10-31 --export
```

The cohort selects Services by their tenant-local commitment date and groups
accepted subtotals by original currency. Authorized financial totals in a
cohort cover the lifetime of those selected commitments. Activity uses each
event's own date and groups amounts by event currency. Both modes return the
server's exact UTC range boundaries and the tenant timezone.

Pass `--cursor` with the same filters and page size to continue a report.
`--export` requests the complete bounded report and saves a private JSON file.
It supports up to 1,000 rows and 1 MiB and cannot be combined with `--cursor`
or `--limit`. The output identifies Services and events with opaque IDs.

## Operating-expense and net-margin reports

```sh
bizyeet reports operating-expenses --range month --currency USD --category software --export
```

Both views require `reports.read` and `expenses.read` with the corresponding
live dashboard permissions. The default margin view also requires the current
tenant-admin role. Use `--view expenses_only` to read recorded expense totals,
counts and categories. The server groups the results by recorded currency.

Pending recurring entries are excluded from the amounts. The source metadata
reports schedule freshness through the stated date as caught up, pending, or
unknown. The report does not generate expenses. `--limit` and `--export`
cover one page of up to 100 currency groups. Custom dates use the tenant calendar.

## Received-payment summaries

Servers with the received-summary contract deployed support:

```sh
bizyeet payments received-summary --range month
bizyeet payments received-summary --range custom --start-date 2026-03-01 --end-date 2026-03-31 --export
```

This requires `payments.read` and the user's live payment permission. The result
is **gross collected incoming receipts**, not net revenue or profit. Currency
groups remain separate; legacy missing-currency rows retain their labelled
tenant-default group. The CLI never computes currency conversions or totals.

Ranges are `today`, `month` (month to date), `last_month`, `ytd`, and `custom`.
Custom start/end dates are inclusive in the server-resolved tenant timezone;
the response reports inclusive-start/exclusive-end UTC boundaries. Neither
timezone nor fallback currency can be supplied by the caller.

`source.readCompletedAt` is the time the read completed, not a synchronization
or snapshot guarantee. `period.requestedStartDate` and `requestedEndDate` echo
the validated custom dates (null for named ranges); the CLI rejects responses
whose requested range or dates differ from the command.
Unsupported providers return an error rather
than inactive-provider data. The matching MCP tool is
`bizyeet_payments_received_summary`; it advertises the same `payments.read` scope.
`--export` uses the existing private local export mechanism.

## Preview and approve a customer update

This draft CLI includes customer update commands; the matching server endpoints
must be available on the selected issuer. They require `customers.write` and
the server's current provider/role policy. Unsupported provider operations fail
explicitly; the CLI never selects a different database.

The default login requests only `customers.read`. Before using update commands,
authorize a profile with both read and write scopes (add `--device` for a headless
login):

```sh
bizyeet auth login --issuer https://your-bizyeet-origin --scope "customers.read customers.write"
bizyeet auth check
```

For an existing read-only profile, repeat login with that scope request and the
same `--profile` selection used by your update commands. The server can grant
less than requested; `auth check` reports current permissions, and human approval
is still required for each mutation. The CLI never silently upgrades a grant.

Supply a JSON object of proposed changed fields through stdin, not argument values:

```sh
bizyeet customers update preview "$CUSTOMER_ID" --input-stdin < changes.json
```

Open the returned `approval_path` on the selected issuer in your signed-in
dashboard. Review the proposed change and approve or deny it there. Opening
the page or approving does not itself update the customer.

Generate and retain one UUID execution key. Then run:

```sh
bizyeet customers update execute "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
bizyeet customers update status "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
```

Paste the dashboard receipt into the hidden terminal prompt. It is not echoed,
stored by the CLI or accepted as an argument. Headless harnesses may use
`--receipt-stdin` with a private pipe; never construct an inline shell command,
environment variable or chat message containing the receipt. Keep harness input
logging disabled for this secret channel. Preview JSON is capped at 16 KiB;
receipt input is one 43-character value with an optional line ending.

Execution does not automatically retry, even after a token denial. Refreshing
expired credentials happens before dispatch. If the result is uncertain, verify
the existing execution; do not create a new preview or idempotency key to repeat
the change. An exact same-key request can only replay the server's recorded
outcome or report an in-progress/uncertain state.

`customers update status` is a read-only lookup using that original preview ID
and execution key. It requires no receipt. A successful command means the lookup
succeeded, not that the mutation did: inspect `data.state` and `data.outcome`.
`pending` becomes `unknown` after five minutes without a recorded outcome;
elapsed time is not proof of failure. Unknown or ambiguous outcomes require
operator reconciliation. Status never releases a claim or retries a mutation.

## Draft quote creation (source command, not yet released)

The canonical quote-create API accepts a draft quote through the same
`customers.write`, human approval and idempotency boundary. The CLI source now
supports preview, execute and status; this does not send a quote, accept it or
publish a package release. Use only an authorized tenant profile and the
matching deployed backend.

Supply the quote proposal as bounded JSON through a private pipe. Use the
canonical request's `customerId` or `leadId` and camelCase line-item fields;
read the opaque parent ID first. For example, a synthetic `quote.json` is:

```json
{"customerId":"opaque-customer-id","title":"Transfer","items":[{"description":"Transfer","quantity":"1","unitPrice":"25.00"}]}
```

Preview makes no business change and returns an `approval_path` for dashboard
review:

```sh
bizyeet quotes create preview --input-stdin < quote.json
```

After approval, retain one UUID execution key and pass the receipt only through
the hidden prompt or a private `--receipt-stdin` pipe:

```sh
bizyeet quotes create execute "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
bizyeet quotes create status "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
```

The status command reads the original outcome without a receipt or mutation.
For uncertain or ambiguous outcomes, reconcile that original execution; never
retry with a new key. The CLI neither retries a quote-create POST nor selects a
provider-specific route.

## Draft quote updates (source command, not yet released)

The source CLI supports an approved revision of one existing draft quote through
`customers.write`. First read the quote with `--fields id,pricing_revision,items`.
Use its opaque quote ID as the preview target and its returned, quote-bound
line-item IDs for lines you want to keep. Do not use dashboard-native IDs or
include private cost fields. A bounded JSON proposal uses the current pricing
revision, for example:

```json
{"title":"Revised transfer","expectedPricingRevision":2,"items":[{"id":"opaque-quote-bound-line-id","description":"Transfer","quantity":"2","unitPrice":"25.00"}]}
```

```sh
bizyeet quotes update preview "$QUOTE_ID" --input-stdin < quote-update.json
bizyeet quotes update execute "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
bizyeet quotes update status "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
```

Preview is side-effect free. Execute requires a dashboard-approved receipt
entered in the hidden prompt or a private `--receipt-stdin` pipe. Status reads
the original outcome with the same key; never use a new key to repeat an
uncertain update. The update command does not send, accept, or decline a quote,
and must not be treated as usable until its matching backend is deployed and a
package release is explicitly authorized.

## Quote acceptance (source command, not yet released)

The source CLI can prepare acceptance of one exact quote through the canonical
OAuth lifecycle endpoint. The server requires `customers.write`; when automatic
service-status email is configured, it also requires `mail.send`. Preview does
not accept the quote or send mail. It shows that acceptance can create a service,
promote a lead, and send the configured email. A signed-in human must inspect
the returned `approval_path` and approve that exact preview before execution.

```sh
bizyeet quotes accept preview "$QUOTE_ID"
bizyeet quotes accept execute "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
bizyeet quotes accept status "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
```

Pass the receipt only through the hidden prompt or a private `--receipt-stdin`
pipe. Keep the original UUID execution key. If execution is uncertain, use
`status` to reconcile it; do not repeat acceptance with a new key. This source
command is not a package release or a production canary.

The source CLI can also decline one open quote through the canonical OAuth
lifecycle endpoint with `customers.write`. Preview makes no change. Decline
requires a signed-in human to approve the exact `approval_path`, creates no
service or payment, and sends no customer communication.

```sh
bizyeet quotes decline preview "$QUOTE_ID"
bizyeet quotes decline execute "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
bizyeet quotes decline status "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
```

Pass the approval receipt through the hidden prompt or private
`--receipt-stdin` pipe. Retain the original UUID execution key and reconcile
uncertainty with `status`; never repeat decline with a new key. This remains
source-only, without a package release or production canary.

The source CLI can prepare a customer-bound backlog service through the
canonical OAuth endpoint. Provide one bounded service JSON proposal through
`--input-stdin`. Preview shows priced line items, discounts, customer-document
requirements, and any configured email or calendar effect. The server requires
`customers.write`, plus `mail.send` when those external effects are configured.
A signed-in human must approve the exact dashboard preview before creation.

```sh
bizyeet services create preview --input-stdin
bizyeet services create execute "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
bizyeet services create status "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
```

Use the hidden receipt prompt or private `--receipt-stdin` pipe. Retain the
original UUID execution key and reconcile uncertain results with read-only
`status`; never create a replacement service. This remains source-only, not a
package release or production canary.

The source CLI can also revise one existing service through the canonical
OAuth service-update endpoint. Obtain the opaque service ID and current
`pricing_revision` with `services get`, then pipe the complete update JSON
(including `expectedPricingRevision` and line-item IDs) to preview. The
server checks the current revision, scopes and role; it may require
`mail.send` and an externally-visible-send approval class if configured
calendar invitations could be sent. Preview never applies the edit.

```sh
bizyeet services update preview "$SERVICE_ID" --input-stdin
bizyeet services update execute "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
bizyeet services update status "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
```

Have a signed-in human approve the exact dashboard preview and supply its
receipt through the hidden prompt or private `--receipt-stdin` pipe. Keep the
original execution UUID; on an uncertain result, query read-only `status`
instead of sending another update. This is source-only and not a package
release or production canary.

The source CLI can preview a non-delivery service lifecycle change through the
canonical OAuth transition endpoint. Use an opaque service ID from `services
get`; `delivered` is intentionally excluded and has a separate delivery
action. The server requires `customers.write` and also `mail.send` if tenant
configuration could send status email or a calendar invitation. Preview has no
effect; a signed-in human must approve the exact dashboard preview before
execution.

```sh
bizyeet services transition preview "$SERVICE_ID" --status in_progress
bizyeet services transition execute "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
bizyeet services transition status "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
```

Use the hidden receipt prompt or private `--receipt-stdin` pipe. Retain the
original execution UUID; reconcile uncertainty with read-only `status`, never
another mutation. The command is source-only until a package release and is
not an authenticated tenant canary.

Service delivery is a separate irreversible lifecycle action, not a value of
`services transition --status`. The source CLI previews one opaque service ID
through the canonical OAuth delivery endpoint. The server requires
`customers.write`, plus `mail.send` if automatic status email is configured,
and checks live role, service version, document requirements and human approval.
Preview does not mark the service delivered or send mail.

```sh
bizyeet services deliver preview "$SERVICE_ID"
bizyeet services deliver execute "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
bizyeet services deliver status "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
```

Approve the exact preview in the dashboard and provide its receipt through the
hidden prompt or private `--receipt-stdin` pipe. Never repeat the execute POST
with a new key after uncertainty; query read-only `status` with the original
key. This source command is not a package release or a live tenant canary.

## Request a Service deposit

Use `services deposit preview`, `execute`, and `status` with an authorized
profile that has both `payments.write` and `mail.send`. The server also checks
live permissions and capability. Send the amount, due terms and memo to preview
as JSON through `--input-stdin`. A signed-in human reviews the exact amount
and currency, email and pending-payment effect in the dashboard approval.

```sh
bizyeet services deposit preview "$SERVICE_ID" --input-stdin < deposit.json
bizyeet services deposit execute "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
bizyeet services deposit status "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
```

Preview creates no payment and sends no email. Provide the human-approved
receipt through the hidden prompt or a private `--receipt-stdin` pipe. Query
read-only status with the original preview ID and execution key after an
uncertain result. Use the reported mail and payment facts for reconciliation.

## Lead update contract (not yet released)

The draft CLI also includes `leads update preview`, `leads update execute`, and
`leads update status`, with the same input, receipt, OAuth `customers.write`,
profile-locking and original-idempotency-key rules described above. These commands
require the matching backend's explicit lead-write rollout. Source availability
does not mean the capability is deployed or enabled; stop on unavailable or
unsupported responses. Never fall back to a customer or provider-specific route.

Preview uses `--input-stdin`; execution requires the human-approved preview UUID
and `--idempotency-key`, with receipt input through the protected prompt or
`--receipt-stdin`. Status uses only the original preview UUID and key. Review all
server-proposed saved values, including preserved defaults and null values,
before approving. Lead edits cannot convert a lead to a customer or send a
message. Conversion remains outside this implemented surface.

## Approved customer and lead creation

The CLI includes create-only `customers create` and `leads create`
preview, execute, and status commands. Use them only with the enabled native CRM
capability, live permissions and an explicit `customers.write` grant.
Execution requires signed-in human dashboard approval and the original UUID
idempotency key.

Supply a bounded JSON object with `business` and `email` through a private pipe.
For example, `record.json` might contain
`{"business":"Example business","email":"person@example.invalid"}`. Preview
checks create-only preconditions and returns a dashboard `approval_path` for
the proposal. The response uses the same opaque UUID as `preview_id` and
`resource_id`. The CLI checks the proposed values against the submitted record
before showing the approval path.

The CLI supports a bounded email input subset: at most 320 characters,
one `@`, a dotted domain and no whitespace. Unicode local/domain text and quoted
local text without whitespace are accepted by this local shape check;
whitespace-bearing quoted addresses are outside this subset. This is not a
complete RFC email validator or a claim about another implementation's policy.
The remote preview remains authoritative for business validation.

```sh
bizyeet customers create preview --input-stdin < record.json
bizyeet customers create execute "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
bizyeet customers create status "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
```

Use `leads` instead of `customers` for a lead. Pass the receipt only through
the hidden prompt or a private `--receipt-stdin` pipe. Status reads the
original outcome without a receipt or mutation. An uncertain execution must be
reconciled using that same preview ID and key; do not submit a new key or a
replacement create. No conversion, quote, message, or outbound send is implied.

## Approved lead promotion

The CLI includes `leads promote preview`, `execute`, and `status`.
It requires a separate `leads.promote` OAuth grant, an enabled server capability,
and exact dashboard human approval. Deployment, enablement and live acceptance
must be verified independently before use. The
create-only effect atomically creates and links one new customer, then marks the
lead Won; a matching existing customer is a conflict, never an update or reuse.
No message is sent.

```sh
bizyeet leads promote preview "$LEAD_ID"
bizyeet leads promote execute "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
bizyeet leads promote status "$PREVIEW_ID" --idempotency-key "$EXECUTION_KEY"
```

Review the exact lifecycle effects at the returned dashboard approval path.
Enter the receipt at the hidden prompt or through a private `--receipt-stdin`
pipe. Retain the original UUID key; uncertain outcomes require status
reconciliation, never a replacement execution.

## Codex and compatible harnesses

The repository includes a companion [BizYeet Codex skill](skills/bizyeet/SKILL.md)
and a concise [Codex and AI-harness guide](docs/codex-harness.md). They cover
OAuth-only MCP/CLI setup, capability discovery, bounded read workflows, private
exports, recovery, and the explicit preview/approval boundary for effects.
They do not add a provider bypass, a token-copy setup path, or authority to run
unadvertised operations. The guide includes the required explicit installation
step for the companion skill and the project-scoped MCP configuration; reviewing
this repository alone does not activate either on a host.

See [SECURITY.md](SECURITY.md), [CONTRIBUTING.md](CONTRIBUTING.md), and the
public roadmap documentation for current scope.

The proposed V1 CLI/MCP authorization and safety contract is in
[docs/plans/bizyeet-640-v1-contract.md](docs/plans/bizyeet-640-v1-contract.md).
