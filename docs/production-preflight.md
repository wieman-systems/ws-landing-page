# Read-only production preflight

`POST /api/commerce/preflight` is an operator-only diagnostic for the pinned
2026.09.22.1-rc3 launch. It cannot enable sales, create orders or sessions, process
payments, send mail, run tax calculations, or invoke AI. It makes at most 13
allowlisted provider GETs with bounded response sizes and a 30-second total budget.

It returns 404 unless all three temporary production settings are present:

- `OS_PREFLIGHT_TOKEN_HASH`: SHA-256 of a separately generated 32-byte random token
  encoded as 64 lowercase hexadecimal characters. Never use a provider key.
- `OS_PREFLIGHT_STARTED_AT`: ISO timestamp for the lease start.
- `OS_PREFLIGHT_EXPIRES_AT`: ISO timestamp at most two hours after the start.

Send the token only in the `Authorization: Bearer …` header. No URL tokens or
purchase cookies are accepted. The POST body must be empty. An optional
`x-wieman-webhook-hash` header is the SHA-256 of the independently verified live
Stripe endpoint's signing secret. An absent hash leaves that comparison unverified;
a present-but-wrong hash fails it. Never substitute the encrypted environment
value, a guessed value, or another endpoint's secret.

The output contains bounded booleans/counts, deployment revision, and evidence
time—not credentials, provider response bodies, customer rows, or signed URLs.
Results are cached only inside an instance for one minute; this is not a global
rate limiter. The operator caller must bound its invocation count as well.

Keep both new-sales flags at `0` during this check. The diagnostic validates the
actual runtime account/catalog, database columns/permissions, private release
bytes/hash, and sending-domain configuration. Remove the three temporary settings
after use. A running deployment may retain its snapshot, but the lease expires
inside the handler even if it is not redeployed; later deployments have no access
without a new explicit lease.

This does not replace ordinary browser save/open, Stripe-hosted live checkout
inspection, a real customer workflow, or legal/tax review. A zero registration
count is reported as evidence, not a conclusion about tax obligations. Send-only
email credentials may lack read access to domains; do not call that verified.
