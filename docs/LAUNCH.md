# flattik release checklist

Run **npm run release:check** from the repository root. It checks static app configuration and local
public pages only. A nonzero exit means at least one item needs review. If a policy page is hosted
separately, record its public URL and adapt the local check before signing off.

See [mobile release preparation](MOBILE_RELEASE.md) for build settings and the device checklist.

## Decisions for the team

- Use flattik for the beta. Keep the existing flatmate scheme and project slug for sign-in
  compatibility.
- The beta uses flattik and flattik.app@gmail.com. Review the draft privacy and terms screens with
  the team, confirm jurisdiction and retention periods, and test support, appeals and deletion
  before approval. Identity and property checks are pending provider selection.
- Register app.flattik.mobile for iOS and Android. Confirm the icon, store assets, Expo project and
  signing accounts. Keep signing material outside Git.
- Approve the hosting plan, costs, region, domain and media storage before provisioning.

## Candidate verification

1. Record the exact commit and use a clean checkout. Install locked dependencies with npm ci.
   Generate Prisma, run npm run verify:local and follow RELEASE_QA.md on a dedicated database.
2. Configure the public HTTPS API address for both clients before building. Set the API's production
   origin list to the approved website. Configure the database and provider settings privately in
   the hosting platform. Check provider redirects on each target.
3. Build with npm run build:api and npm run build:web. The root start:api and start:web commands run
   the built services independently. Use separate ports. Check /health/live and /health/ready.
4. Exercise the full member walkthrough in Chrome, Safari and Edge, and on signed iOS and Android
   builds. Include notification opt-in and opt-out, map pins, photos, invitations, blocking,
   reports, account deletion, reconnects and accessibility. Record failures and retest after fixes.
5. Confirm persistent listing and Moments media, database backups, a tested restore, monitoring,
   incident contacts and a representative load test. Exclude test members from public data.

## Approved rollout only

Back up PostgreSQL and media before applying pending migrations. Verify compatibility with the
previous build. Roll out the API first, check readiness and run a two-account smoke test, then
release the web client and signed beta apps. Monitor failures and latency. Stop rollout if a core
journey fails. Revert to a compatible prior build and preserve user data. Never reset the production
database. Record release approval separately from permission to push to GitHub.
