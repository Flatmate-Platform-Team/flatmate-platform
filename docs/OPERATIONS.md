# Flattik performance and recovery

## Release procedure

Stop local API watchers. From the workspace root run `npm run db:generate`, `npm run db:migrate` and
`npm run dev:api`. The read-performance migration adds four indexes. Schedule index creation during
a quiet window on an existing large database because writes can wait. Discovery excludes blocked and
passed members using database relations.

## Local benchmark

Use a disposable PostgreSQL database named flatmate_test_benchmark on loopback. Apply migrations
first. Set FLATMATE_TEST_DATABASE_URL to its connection string privately. In PowerShell run

```powershell
$env:FLATMATE_LOCAL_BENCHMARK = "1"
try { npm run test:integration:local } finally { Remove-Item Env:FLATMATE_LOCAL_BENCHMARK }
```

A Windows loopback run with PostgreSQL 18, 1,000 extra synthetic user rows and two signed-in
accounts produced these results. The fixture reads conversations, message history, profiles and
discovery. Each worker makes 12 sequential requests.

| Workers | Requests | Median ms | p95 ms | Max ms | Requests/s | Failures |
| ------- | -------- | --------- | ------ | ------ | ---------- | -------- |
| 1       | 12       | 12        | 191    | 191    | 31         | 0        |
| 8       | 96       | 68        | 118    | 133    | 110        | 0        |
| 24      | 288      | 175       | 225    | 296    | 137        | 0        |
| 48      | 576      | 437       | 745    | 865    | 103        | 0        |

Throughput fell at 48 workers. Before setting launch capacity, repeat on approved staging hardware
with representative profile data, distinct sessions, writes, uploads and sustained traffic. Inspect
database pool waits and query plans. These short local measurements cannot predict a maximum number
of users.

## Monitoring

Use GET /admin/operations with an admin session cookie for per-process uptime, RSS, response counts,
mean latency and render failure counts. Counters reset on restart. Collect structured api.request
events for 5xx responses, dropped connections and requests taking at least one second. Match
X-Request-Id to the API log. Investigate api.fatal immediately and check process restart health.
Forward these events through the approved log collector when available.

Next.js and Expo error boundaries submit a fixed category to POST /diagnostics/render, throttled
locally for 30 seconds and limited to 15 accepted reports per IP per minute. Treat client counts as
untrusted. Offline reports may be lost. These events exclude stack traces and messages. Native OS
crashes, external alerts and a hosted dashboard require separate setup.

## Media

By default persist LISTING_MEDIA_DIR (storage/listings under the backend working directory) across
restarts. For a private object store use LISTING_STORAGE=s3 with MOMENTS_S3_BUCKET and
MOMENTS_S3_REGION. Optional MOMENTS_S3_ENDPOINT and MOMENTS_S3_FORCE_PATH_STYLE support compatible
services. Grant the backend role read, write and delete on listing-photos/ in addition to existing
Moments permissions. Keep the bucket private. Listing photos remain accessible through the photo
route. The object adapter was tested with a simulated S3 client.

New uploads use the selected store. Local files take precedence. Before switching machines, copy
existing JPEGs to listing-photos/ preserving filenames and image/jpeg content type, then compare
counts and checksums. Keep the originals until verification. Back up storage separately, including
other local attachments. Test recovery with an isolated bucket. Align object versions and deletion
policies with approved retention.

Listing JPEGs use a per-process cache capped at 32 MiB and 256 entries. Concurrent reads share a
fetch. The browser and other replicas can retain cached photos for up to 60 seconds after removal.
Default API responses use private no-store.

## PostgreSQL snapshot drill

Use PostgreSQL tools on PATH or set FLATTIK_PG_BIN to their directory. Set PGHOST, PGPORT, PGUSER
and PGDATABASE using standard PostgreSQL settings with private noninteractive authentication. Use a
new directory on an encrypted, access-controlled volume outside the checkout.

```powershell
npm run db:backup -- D:\Snapshots\flattik-001
```

Copy the archive and SHA-256 file to protected off-host storage. The checksum detects accidental
changes. Restore only trusted archives. On an isolated local test server set PGHOST to 127.0.0.1 or
::1 and select its PGPORT and PGUSER with database creation privileges. Clear PGSERVICE and
PGHOSTADDR overrides. Run

```powershell
npm run db:verify-backup -- D:\Snapshots\flattik-001
```

Verification checks the digest, creates a random temporary database, restores with error checking,
reports User and Listing counts and drops only that temporary database. Compare counts with the
snapshot time. A drill restored 1,000 synthetic users and zero listings. Ownership, grants, cluster
roles and media need separate recovery. For an incident restore into a fresh target, reconcile roles
and media, validate sign-in and listings, then obtain operator approval before switching traffic.
Keep the original database available for rollback. Set backup frequency and retention with the
operator and schedule recurring drills. No automatic cloud jobs are enabled.
