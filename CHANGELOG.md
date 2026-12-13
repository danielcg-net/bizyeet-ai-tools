# Changelog

## [0.1.0-beta.2] - 2026-12-12

- Add `bizyeet reports sales --mode cohort` and `--mode activity` for Service
  commitments and event-dated payment activity. The server requires
  `reports.read`, `customers.read`, and live report-admin and Service permissions.
  Payment details and financial totals also require `payments.read` and live
  payments permission. Reports preserve tenant-local dates and separate currencies.
  Exports are limited to 1,000 rows and 1 MiB. Catalog sales and subscription
  agreements remain outside this report's OAuth surface.
- Add `bizyeet services deposit preview`, `execute`, and `status` for a Service
  deposit request. The server requires both `payments.write` and `mail.send`
  with live permissions. Execution requires human approval of the exact
  proposal, including amount and currency, and can send a deposit-request email
  and create a pending payment. Status reads the original outcome using the
  original preview ID and idempotency key. It reports mail acceptance and
  payment creation separately so uncertain outcomes can be reconciled.
- Add create-only `bizyeet customers create` and `bizyeet leads create`
  `preview`, `execute`, and `status` commands under `customers.write`.
  Add `bizyeet leads promote preview`, `execute`, and `status` under
  `leads.promote`. Promotion creates and links one new customer and marks
  the lead Won. These commands require the enabled native CRM capability,
  live permissions and exact human approval before execution. The approval
  flows bind to opaque preview IDs and retain the original idempotency key.
  Alternate CRM provider write parity and live tenant acceptance remain open.
- Return a same-tenant `/booking` handoff from `bizyeet bookings capabilities`
  when the authenticated server provides one. This command and
  `bizyeet bookings upcoming` use `bookings.read` and require live booking
  permission. The handoff returns the tenant booking URL for human use.
- Preserve disabled CRM as an explicit error and keep customer and lead reads
  bounded under `customers.read`. Use an advertised server capability and the
  tenant's live authorization before business use.
- Add `bizyeet payments mark-received`, `bizyeet expenses create`, and
  `bizyeet expenses update`, each with `preview`, `execute`, and `status`.
  The server must advertise and permit the action. Payment writes require
  `payments.write` and live payment permission. A payment receipt or review
  email also requires `mail.send` and live mail permission. Standalone expense
  writes require `expenses.write` and live expense permission. Each execution
  requires human approval of the exact proposal.
- General communication preview and send remain outside this beta. Hosted MCP
  has an independent release and acceptance process.
- Published on npm’s `beta` channel. The `latest` and `bootstrap` tags remain
  at `0.0.0`. See the [signed GitHub prerelease](https://github.com/danielcg-net/bizyeet-ai-tools/releases/tag/cli-v0.1.0-beta.2)
  and [installation and compatibility guide](docs/installation.md). The six
  release matrix jobs and a fresh public-registry installation passed.
  Authenticated live acceptance remains separate.

## [0.1.0-beta.1] - 2026-10-27

- Prepare the first CLI beta candidate, `@bizyeet/cli@0.1.0-beta.1`, with
  command `bizyeet` and proposed GitHub prerelease `cli-v0.1.0-beta.1`. At candidate preparation on 2026-10-27, publication was pending; verify the
  matching npm version and GitHub prerelease before installation. Reviewed
  metadata and local tarball tests are not publication evidence.
- Define the beta subset as installation, version/help/diagnostics, OAuth setup,
  and bounded customer/lead list and exact reads when the authenticated server
  advertises the required capability and `customers.read` is granted. Live
  OAuth/read and hosted MCP acceptance are not established by this changelog;
  consult the exact release acceptance evidence.
- Retain OAuth Authorization Code with PKCE S256 and headless Device
  Authorization, protected credential storage, refresh rotation and revocation.
  Local auth status does not prove server authorization; `auth check` contacts
  the server and can refresh/persist credentials.
- Preserve API `v1` envelopes, server-resolved tenant/provider routing, live
  roles/scopes, opaque IDs/cursors, explicit denied/unavailable errors and bounded
  projections/pages. No raw HTTP, SQL, provider bypass or automatic page traversal.
- Package additional business commands and MCP descriptors as capability-dependent
  previews. Their presence in help/source is not live acceptance or write authority;
  existing preview, trusted approval and idempotency requirements still apply.
- Clarify that the hosted OAuth MCP endpoint is deployed independently by BizYeet.
  This package has one CLI executable and no standalone MCP server executable;
  installation does not deploy a server, enable a tenant or grant scopes.
- Require Node.js 24 or newer. Release verification targets hosted Ubuntu, macOS
  and Windows on Node 24/26; actual matrix results and protected release evidence
  must pass before claiming release support. Windows requires native credential
  storage; plaintext fallback is POSIX-only and subject to ownership protections.
- Add exact-version install/upgrade/uninstall and manual diagnostics guidance.
  Review release notes and provenance before upgrading. Existing identity-bound
  profiles are retained; legacy unbound profiles require explicit revocation and
  login. Package upgrades do not upgrade the hosted server or migrate OAuth grants.
- Keep the first beta on npm's `beta` channel, with no automatic stable promotion.
  Protected publication, namespace ownership/trusted publisher configuration,
  live acceptance and public install/provenance checks are required release gates.

See [installation and compatibility](docs/installation.md),
[MCP setup](docs/mcp.md), and [release verification](docs/release-verification.md).
