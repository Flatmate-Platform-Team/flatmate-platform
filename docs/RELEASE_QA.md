# Release verification checklist

This checklist covers the core member journey across the website and mobile apps. Record the commit,
device or browser, operating system, result and reproduction steps for each check. Use a local
development database and existing test accounts. Do not reset a database.

## Automated checks

Run `npm run verify:local` from the repository root for the backend build and tests, formatting, and
web and mobile TypeScript checks. The command reports each result and exits unsuccessfully if any
check fails. It does not start the application, connect to PostgreSQL or build the website. Run the
production web build separately in your configured local checkout.

From the repository root, after installing dependencies and generating the Prisma client, run

```powershell
npm run db:generate
npm test
npm run format:check
npm run build:web
npx tsc --noEmit -p apps/mobile/tsconfig.json
```

The HTTP workflow tests use in-memory repositories and test identities. They exercise application
routes and response handling without connecting to PostgreSQL or performing real sign-in. They do
not verify PostgreSQL queries or native device behavior.

The Moments journey test processes a real generated PNG through the image pipeline and checks
publishing, viewing, reactions, replies, saving, expiry and cleanup with in-memory storage. A
separate short-video check uses the bundled video processor when available. Neither test uploads to
an object-storage provider.

For native bundling, run from `apps/mobile`

```powershell
npx expo export --platform ios
npx expo export --platform android
```

An export checks JavaScript bundling. Device testing is still needed for native features.

## API health checks

With the API running locally on port 4000, check it from PowerShell using

```powershell
Invoke-RestMethod http://localhost:4000/health/live
Invoke-RestMethod http://localhost:4000/health/ready
```

The first endpoint confirms the running API can respond. The second checks database connectivity and
returns HTTP 503 if the database cannot respond within two seconds. It does not check migrations or
external storage. The API also connects to the database during startup, so a startup connection
failure can prevent either endpoint from being available. Follow the local database setup in the
README if startup fails. These endpoints do not run migrations.

### One-command local check

With the API running, run `npm run check:api` from the repository root. The command checks the API
and database readiness and exits with a nonzero status if either check fails. To use a different API
address, pass its origin without credentials or a path, for example
`npm run check:api -- http://localhost:4001`. The check does not read environment files or change
the database. If the API cannot start, review its local terminal output first.

## Local integration setup

Follow the [local PostgreSQL and mobile setup](../README.md#local-postgresql-setup) in the README.
With your own local database configured, run `npm run db:migrate` and `npm run db:generate`. Start
the API with `npm run dev:api`, the web app with `npm run dev:web`, and Expo with
`npm run dev:mobile` in separate terminals. For a phone, set `EXPO_PUBLIC_API_URL` to the API
address reachable from that phone. Use two existing member accounts and a separate browser profile
or device for each member.

## Member journeys

| Check                       | Expected result                                                                                                                                        |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sign in on web and mobile   | Each member sees their own profile and can sign out.                                                                                                   |
| Edit profile preferences    | Saved changes appear after reopening the profile.                                                                                                      |
| Like each other             | One mutual match appears for both members. Repeating the action does not create another match.                                                         |
| Exchange messages           | The recipient sees an unread count, opens the conversation, replies, and the count clears.                                                             |
| Restart and reopen          | The match and both messages remain available. Load older messages when there are enough records.                                                       |
| Search homes                | Location, budget, bedrooms, furnishing, sorting and next-page results reflect the selected filters.                                                    |
| Save and reopen a home      | The saved listing remains visible on the other platform for the same account.                                                                          |
| Create and review a listing | Follow the [listing workflow checklist](listing-workflow-qa.md).                                                                                       |
| Post a Moment               | On a phone, capture or select media, choose an audience, publish and open it as an intended viewer. Check replies and expiry with a local test Moment. |
| Web Moments                 | Share a photo or short video, open it from the dashboard, react and reply as another member, then check Notifications and Private Memories.            |
| Record a repayment          | In a shared household, record an expense, submit a repayment and confirm it as the recipient. Balances change after confirmation.                      |

Repeat the mobile checks on iOS and Android. Check camera and gallery permission prompts, media
preview, upload progress, navigation and keyboard behavior on actual devices. Record any checks that
could not be run and the reason.
