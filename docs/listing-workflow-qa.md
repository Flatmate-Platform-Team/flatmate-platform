# Listing workflow QA

## Automated checks

After running `npm run db:generate`, run `npm test` from the repository root. The HTTP workflow test
starts a temporary Nest application on a local port. It uses an in-memory listing repository, a test
identity and a temporary photo directory that is removed afterward. It does not connect to
PostgreSQL or exercise real sign-in. The test covers upload and photo retrieval, pending and
approved visibility, saving, editing, review feedback and stale review handling.

Run `npm run format:check`, `npm run build:web`, and `npx tsc --noEmit -p apps/mobile/tsconfig.json`
for the remaining checks. The web build uses the developer's local configuration, so run it only in
your own configured checkout.

To check native JavaScript bundling, run `npx expo export --platform ios` and
`npx expo export --platform android` from `apps/mobile`. A successful export checks bundling, not
native device behavior. The Metro configuration resolves React and React Native consistently to the
mobile workspace versions.

## Manual device and database checks

Use a local development database and existing test accounts. Apply migrations with
`npm run db:migrate`, generate the client with `npm run db:generate`, and start the API with
`npm run dev:api`. Start the web app with `npm run dev:web` in another terminal. Start Expo with
`npm run dev:mobile` after setting `EXPO_PUBLIC_API_URL` to the address reachable by your device.

1. On web, sign in as a member and create a listing with a photo. Confirm it appears as pending in
   **My listings** and is absent from public discovery.
2. In a separate browser session, sign in as an administrator. Open **Listing reviews**, inspect the
   photo and details, and approve the listing.
3. As another member, find the listing in **Explore**, open its gallery and save it. Reload and
   confirm it remains saved.
4. Edit the listing as its owner. Confirm it returns to pending. Reject it as an administrator with
   a reason and check the owner's feedback.
5. Repeat creation and photo selection on iOS and Android. Check permission prompts, upload
   progress, gallery navigation and saved listings. Restart the app and confirm the listing state
   persists.
6. Check a previously published listing remains visible without a reviewed badge until an
   administrator reviews it.

Record device, operating system, result and any reproduction steps for failures. The automated
in-memory test does not replace these database and device checks.
