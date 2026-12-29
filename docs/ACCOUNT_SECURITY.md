# Flattik account security

## Upgrade an existing checkout

Stop the API, then run these commands from the repository root against your own development database.

```powershell
npm run db:generate
npm run db:migrate
npm run dev:api
```

Migration `20270103000000_account_security` is required for authentication, messaging limits and TrustScore. It adds four tables. A missing migration causes API failures. Start the site and Expo separately with `npm run dev:web` and `npm run dev:mobile`.

## Delivery is opt-in

Configure secrets on the API only. Do not commit values or use public client configuration. No delivery is enabled by default. Obtain approval for provider costs, sending identities, destination restrictions and spending limits before activation.

- Set `ACCOUNT_CODE_SECRET` to a dedicated, randomly generated secret with at least 32 bytes of entropy, identical across API replicas. Keep it stable. Changing it invalidates pending codes and affects the uniqueness check for phone proofs.
- For Resend set `RESEND_API_KEY`, `AUTH_EMAIL_FROM` using an approved sender, and `AUTH_EMAIL_ENABLED=true`. Email is needed for recovery, direct verification and deletion.
- For Twilio set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` and `AUTH_SMS_ENABLED=true`. Use an approved sender. The phone flow confirms a number and stores a keyed digest. It does not enable SMS sign-in.
- Configure Google, Facebook and Apple as described in the README. Use the exact HTTPS API callback URLs. Apple posts a form to `/auth/oauth/apple/callback`. Keep the verification cookie intact through the proxy. The web sign-in return URL should point to the dashboard and failure to `/login?error=oauth_failed`. On mobile set `MOBILE_OAUTH_CALLBACK_URL` to `flatmate://auth/callback` and use a development or signed build that registers that scheme. Provider buttons depend on configuration presence, not a successful live handshake.
- Use TLS, explicit production origins, and site-compatible API and website domains. Set trusted proxy hops only for the actual infrastructure. Keep codes, session cookies, provider responses and request bodies out of logs.

## Member flows

Use **Forgot password** on sign-in for password accounts. Recovery returns a generic response even for an unknown address. Social-only accounts use their original provider. A successful reset revokes sessions, pending codes and mobile handoffs. Existing local notification sockets are disconnected. Multiple API replicas also need a shared socket adapter for immediate cross-instance disconnection.

Open **Profile** and **Account security** for email, phone and deletion. Codes are eight digits, single use and expire after ten minutes or five failed attempts. The request limit includes a 60-second cooldown per destination and five sends per destination per hour. Rate limits are shared via PostgreSQL. There is no development code bypass. Monitor provider failures. Recovery delivery currently runs in process, so a restart may require a new code.

Deletion requires an authenticated session, a separate email code and typing `DELETE`. Administrators must transfer responsibilities and be demoted before deletion. Personal account records are removed. The earliest remaining active member inherits a shared household. A household without another active member is removed. Shared expense and chore records can retain a suspended anonymous reference. Inspect member-entered free text, abandoned media, backups, moderation retention and provider-side records separately before approving a retention policy. The API retries queued deletion of associated Moment and unshared listing files. Verify storage permissions and monitor the cleanup queue.

## Release checks

Run `npm test` and `node --test apps/web/test/privacy.test.cjs`. Use only a dedicated local database named `flatmate_test_...` with migrations applied for `FLATMATE_TEST_DATABASE_URL` and run `npm run test:integration:local`. The tests use simulated delivery. Do not run integration tests against a shared member database.

Before release, exercise real delivery on approved email and SMS destinations, all configured OAuth callbacks and cancellation, invalid and replayed codes, old-session rejection, and disposable account removal on web and signed devices. Confirm cleanup, proxy limits, and notification invalidation across replicas. Keep test users and provider settings separate from production.
