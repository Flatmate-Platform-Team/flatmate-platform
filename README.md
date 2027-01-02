# flattik

India-first Gen Z flatmate and property discovery platform scaffold.

The logo sources are design/brand-mark.svg and design/wordmark.svg. Run
`node scripts/brand-assets.cjs` to regenerate the mobile and web icons.

## Included

- `apps/web`: Next.js + TypeScript responsive starter website
- `apps/mobile`: Expo + React Native + TypeScript starter
- `backend`: NestJS API starter and Prisma schema
- `packages/shared`: shared TypeScript types
- `docs`: overview, requirements, database, API, team roles and roadmap

## Windows 11 setup in VS Code

1. Install the current Node.js LTS release and VS Code.
2. Extract the ZIP. In VS Code, choose **File → Open Folder** and select the inner
   `flatmate-platform` folder that contains this README and the root `package.json`.
3. Open **Terminal → New Terminal** and run `npm install` once from this folder.
4. Start one part of the project with `npm run dev:web`, `npm run dev:mobile`, or `npm run dev:api`.
5. You can also press **Ctrl+Shift+P**, choose **Tasks: Run Task**, then choose **Start website**,
   **Start mobile app**, or **Start API**.

### Code formatting

Run `npm run verify:local` from the project root to check the backend tests, formatting, and web and
mobile TypeScript together. See the [release checklist](docs/RELEASE_QA.md) for device and database
checks.

Install the recommended **Prettier** VS Code extension when prompted. Supported source,
configuration, and Markdown files format on save. From the project root, run `npm run format` to
format them all or `npm run format:check` to check formatting. Local `.env` files, password/secret
folders, generated output, the npm lockfile, and applied database migration history are excluded.

The website opens at http://localhost:3000. The API uses port 4000. The API accepts local web and
Expo development origins by default; set `CORS_ORIGIN` to a comma-separated list when your
development URLs differ.

## Mobile sign-in (iOS and Android)

The Expo app signs in through the same NestJS authentication service as the website. It stores the
returned session token in the device Keychain (iOS) or Keystore (Android), and its **Sign out**
button revokes that session when the API is reachable.

1. From the project root, install dependencies with `npm install` (the Expo-compatible
   `expo-secure-store` dependency is included in the mobile workspace).
2. Configure your own PostgreSQL database as described above, then run `npm run db:generate` and
   `npm run db:migrate`. The migration adds persistent passes without resetting existing data.
3. Run `npm run seed:test-accounts` if you need the existing local discovery profiles. Use the test
   account email and temporary password printed by that command in your own terminal; the seed
   command only permits the local `flatmate_platform` database.
4. In a terminal, start the API with `npm run dev:api` and leave it running. It listens on port
   `4000`.
5. In a second terminal, set the API URL for your own development device, then start Expo:

   **Physical iOS or Android phone:** connect the phone and computer to the same network. Find the
   computer's current private IPv4 address and substitute it below; do not use the example
   placeholder literally.

   ```powershell
   $env:EXPO_PUBLIC_API_URL = "http://YOUR_COMPUTER_LAN_IP:4000"
   npm run dev:mobile
   ```

   **Android emulator:** use `http://10.0.2.2:4000` as `EXPO_PUBLIC_API_URL`.

   **iOS simulator on macOS:** use `http://localhost:4000` as `EXPO_PUBLIC_API_URL`.

6. Open the app in Expo Go or a development build, then sign in with an account already registered
   in this project. Use **Pass** or swipe left to save a pass, or **Like** or swipe right to like a
   profile. Saved passes stay out of discovery after restarting the app. A mutual like displays a
   match notice. If a physical phone cannot connect, confirm both devices are on the same network
   and that the computer firewall allows inbound TCP traffic on port `4000`.

Set `EXPO_PUBLIC_API_URL` in the same terminal session each time you start Expo. It is a local
development setting, not a committed project secret; each developer supplies their own reachable API
address. Development uses plain HTTP on the local network. Use HTTPS for any deployed API.

## Step 3: account sign-in and protection

The existing password sign-in and registration are available on the website and in the Expo app.
Google, Facebook, and Apple sign-in use authorization-code callbacks handled by the NestJS API;
provider credentials stay on the API and are never put in web or mobile bundles. OAuth identities
attach to a user only when that provider identity is already linked. The API does not silently link
a new provider to an existing email/password account; use the existing sign-in method for that
email.

### Local OAuth configuration

First create OAuth applications in the provider consoles for the website and mobile app, and
register the exact API callback URLs below. Then configure these variables in the API's private
local environment using values supplied by each provider. Do not commit the values or share them in
source control.

| Variable name                                                            | Purpose                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`                                                    | Optional website API origin when the API is not reachable at the website host on port `4000`. This is a public URL, not a secret.                                                                                                                                                                                                                                            |
| `OAUTH_API_BASE_URL`                                                     | Publicly reachable API origin; callback paths are `/auth/oauth/google/callback`, `/auth/oauth/facebook/callback`, and `/auth/oauth/apple/callback`. Use HTTPS except localhost HTTP for local browser development. A physical phone's OAuth provider callback needs an HTTPS-reachable API URL; the app itself can still use its own `EXPO_PUBLIC_API_URL` for API requests. |
| `WEB_OAUTH_SUCCESS_URL`                                                  | Fixed website URL to receive a successful browser sign-in.                                                                                                                                                                                                                                                                                                                   |
| `WEB_OAUTH_FAILURE_URL`                                                  | Fixed website URL to show a generic sign-in failure.                                                                                                                                                                                                                                                                                                                         |
| `MOBILE_OAUTH_CALLBACK_URL`                                              | Must be `flatmate://auth/callback` and match the Expo app scheme.                                                                                                                                                                                                                                                                                                            |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                               | Google OAuth web client credentials. Add the Google API callback URL as an authorized redirect URI.                                                                                                                                                                                                                                                                          |
| `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`                                 | Facebook app credentials. Add the Facebook API callback URL to the app's valid OAuth redirect URIs.                                                                                                                                                                                                                                                                          |
| `APPLE_SERVICE_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` | Apple Services ID, team/key identifiers, and private key for server-side client-secret signing. Configure Sign in with Apple and the API callback URL in the Apple developer console.                                                                                                                                                                                        |

Google authorization uses PKCE S256 and server-side token verification. All providers use
server-generated, one-time OAuth state and fixed configured callback URLs; Apple also uses a nonce.
Facebook and Apple use their confidential server-side code exchange. Mobile sign-in returns a
short-lived, one-time handoff bound to a verifier generated on the device; the session token is
stored in Expo SecureStore. Never place client secrets, Apple private keys, or provider access
tokens in `NEXT_PUBLIC_*`, Expo public variables, source code, or logs.

After setting the provider variables in your own private API environment:

1. Apply the additive OAuth migration to your own PostgreSQL database with `npm run db:migrate` from
   the project root. Generate the Prisma client with `npm run db:generate` if needed; stop the API
   first if it is running.
2. Set `EXPO_PUBLIC_API_URL` to the API URL reachable from your browser/device. For physical phones,
   use your computer's current LAN address; for Android emulator use `http://10.0.2.2:4000`; for iOS
   simulator use `http://localhost:4000`.
3. Start the API, website, and mobile app using the commands in the setup section. Mobile
   email/password sign-in works in Expo Go; provider sign-in uses the `flatmate://` callback and
   should be tested with an Expo development build that registers the scheme.

### Authentication limits and proxy configuration

The API returns HTTP 429 with a retry message when an authentication limit is exceeded. Current
PostgreSQL-backed fixed-window limits are 60 requests per IP and 12 per normalized account
identifier for password sign-in (shared by web, mobile, and admin); 20 per IP and 6 per identifier
per hour for registration; 24 OAuth starts per IP and 80 callbacks per IP per 15 minutes; 20 OAuth
completions per account and 100 per IP per 15 minutes; and 120 logout requests per IP per 15
minutes. Limits use hashed IP/account keys, do not permanently lock accounts, and reset after their
window. They reduce automated abuse but cannot stop every bot. They persist across restarts and are
shared by all API instances connected to the same database.

Forwarded IP headers are ignored by default. `TRUST_PROXY_HOPS` defaults to `0` and accepts only `0`
through `5`; configure it only to the exact number of trusted reverse-proxy hops, and prevent
clients from bypassing that proxy. Incorrect proxy trust can let clients spoof their IP and evade IP
limits. No CAPTCHA or paid anti-abuse service is required; one may be evaluated later as an optional
addition.

Apply the account security migration before starting this API. Follow the
[account security guide](docs/ACCOUNT_SECURITY.md) to enable recovery, deletion and verification.
Email and SMS delivery are off by default.

### Password handling

Passwords are never hard-coded in the web or mobile app, written to application logs, or returned by
the API. The API stores a salted scrypt hash (N=32768, r=8, p=1, with a fresh random salt per
password), and the apps clear the password input after each sign-in or registration request
finishes. Web inputs use `type="password"`; the mobile input uses `secureTextEntry`. A person with
access to their own browser's developer tools can still inspect values they enter and their own
sign-in request; a web app cannot hide a user's input from that same device owner. Local development
uses HTTP, so keep it on a trusted private network. Any hosted environment must use HTTPS;
production session cookies are marked Secure.

## Build the website

Run `npm run build:web` from the project root. This creates a production build locally; it does not
deploy the app.

## Local PostgreSQL setup

Each developer needs PostgreSQL running locally. Create a private `backend/.env` file and set
`DATABASE_URL` to that developer's own local database, for example:

```env
DATABASE_URL="postgresql://flatmate_user:YOUR_LOCAL_PASSWORD@localhost:5432/flatmate_platform?schema=public"
```

Do not commit or share `.env`; each developer must use their own database credentials. The API loads
`backend/.env` at startup without replacing variables already set in the shell. From the project
root, run `npm run db:generate` and `npm run db:migrate` before starting the API.

Room listings are shared through the API. Signed-in members can save and remove active listings;
saved homes are stored per account and available from the **Saved homes** filter on web and mobile.
After pulling a change that adds a database migration, run `npm run db:generate` and
`npm run db:migrate` from the project root before starting the API.

## Local swipe testing

After PostgreSQL is set up and migrations have run, execute `npm run seed:test-accounts` from the
project root to create 12 fake, clearly marked local test profiles and a sample mutual match. The
script only allows the local `flatmate_platform` database and prints a temporary shared password for
these fake accounts. Sign in to `/admin/login`, open the saved member profiles page, and use
**Remove test account** after testing. That action permanently deletes the selected test account and
its related profile, likes, and matches.

Flattik is in beta. The admin safety queue at `/admin/safety` combines open profile and Moment
reports with exact matches of normalized profile bios of at least 60 characters. Flags do not
establish fraud. Review evidence before taking action. Changing a report's status alone does not
suspend anyone. A separate suspension requires a reason, revokes sessions and removes the member
from discovery. Restoration returns their prior account status and requires a fresh sign-in. Apply
the member moderation migration before using the queue.

The website and app share draft [privacy](apps/web/src/app/privacy/page.tsx) and
[terms](apps/web/src/app/terms/page.tsx) screens. Confirm jurisdiction, retention periods and final
wording before launch. A static page check does not constitute policy approval.

Trust & verification reflects direct email codes, Google or Apple proof, and SMS codes. Facebook
sign-in alone does not verify an email. Identity and property checks are pending provider selection.
Do not collect documents or award verification based on listing approval.

The six lifestyle questionnaire answers are saved in each member profile and included with signed-in
flatmate discovery details. The home-style label is a conversation starter only; the app does not
calculate a compatibility score or rank people from these answers.

## Flatmate Moments (Expo mobile)

Moments are integrated into the existing Expo app, NestJS API, PostgreSQL database, session
authentication, and navigation. The home screen has an authenticated Stories-style rail and **My
Moment** opens the camera/gallery composer. Users can preview photos and short videos, add a
caption, text and sticker, choose a per-post audience, opt into saving, add a typed
city/neighbourhood label, and publish. The viewer supports timed stories, next/previous taps,
swipe-down close, private replies, emoji reactions, view counts, saving, reporting, blocking and
owner deletion. A user block also hides that member from flatmate discovery, matches, and
conversations; members can review and undo blocks from **Profile** on web and mobile. Notifications
include live Socket.IO updates. Profile → **Private Memories** shows saved Moments. The Household
tab manages friend requests, households, and household invitations. Discover profiles link to
Moments that the viewer is permitted to see.

### Database and API setup

1. Configure your own local PostgreSQL database and private `backend/.env` as described above. Do
   not copy another developer's database settings.
2. Stop the API process if it is already running, then from the project root run
   `npm run db:generate` and `npm run db:migrate`. These apply the additive `flatmate_moments`
   migration; they do not reset data or edit older migrations. If Prisma reports that a client file
   is locked, stop the API and rerun `npm run db:generate`.
3. Optional: after migrations, run the existing `npm run seed:test-accounts` command if you need
   local flatmate profiles and matches. Do not create another test account set.
4. In local development, when no S3 region or storage mode is set, new Moments use
   the API's Git-ignored storage/moments folder. Set MOMENTS_STORAGE=local to choose local
   development explicitly. Keep the directory private. Links expire after five minutes or an API
   restart. Refresh the feed to get fresh links. Files stay on the API machine and are not shared
   through Git. Production requires private S3-compatible storage. Set NODE_ENV=production on
   hosted servers. For S3, set MOMENTS_STORAGE=s3 and configure the following settings.
   Set these API-side variables in `backend/.env` or the API process environment:

   - `MOMENTS_S3_BUCKET`: your private bucket name.
   - `MOMENTS_S3_REGION`: its region.
   - `MOMENTS_S3_ENDPOINT`: optional S3-compatible endpoint for local development; omit for standard
     AWS S3.
   - `MOMENTS_S3_FORCE_PATH_STYLE`: set `true` only if your local S3-compatible service requires it.
   - `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`: credentials available only to the API. A host
     role/profile is preferred when available. Never set storage credentials in Expo variables,
     web/mobile bundles, or Git.

   Keep the bucket private and grant the API only the object put/get/delete access it needs. Hosted
   storage can incur provider charges; this repository does not create a bucket or start paid
   services. The API strips image metadata, re-encodes videos without metadata, stores media
   privately, and sends short-lived signed URLs only after audience checks. It deletes expired media
   about every ten minutes while running. Saved Moments remain private until unsaved, then expired
   media is cleaned up on the next expiry run. The upload route allows at most 20 attempts per
   signed-in account per hour in one API process; this in-memory limit resets on restart and is not
   a distributed production limiter.

### Run on a phone or emulator

1. In a VS Code terminal at the project root, start `npm run dev:api` and leave it running.
2. In another terminal, set `EXPO_PUBLIC_API_URL` to the computer address reachable by the device,
   then run `npm run dev:mobile`:

   ```powershell
   $env:EXPO_PUBLIC_API_URL = "http://YOUR_COMPUTER_LAN_IP:4000"
   npm run dev:mobile
   ```

   For Android Emulator use `http://10.0.2.2:4000`; for iOS Simulator use `http://localhost:4000`.
   Physical phones need the computer's current LAN IP and the same network. Each developer supplies
   their own local API address; none is hard-coded.

3. Sign in with an existing project account. From Home, tap **＋** by **My Moment**, grant
   camera/microphone/gallery permissions, capture or choose media, choose the audience, and publish.
   Native permission text changes require restarting Expo or rebuilding the development client.
4. **Friends** requires an accepted friend connection. Send requests from a user's shared Moments
   and accept them from the Household tab. **Household** requires creating a household, inviting an
   accepted friend, and having them accept. **Matches** uses existing mutual matches. **Everyone**
   requires turning on public Moments in Profile; each post still chooses its audience.

The database migration and media storage are local setup steps: no database was migrated and no
storage credentials or provider account are included in this repository.

## Matches and messaging

Apply the message read-state and photo migrations to your own local database before starting the
API. From the repository root, with your existing private local database configuration in place, run

```powershell
npm run db:migrate
npm run db:generate
npm run dev:api
```

In a second terminal run `npm run dev:web`. For mobile, run `npm run dev:mobile` with
`EXPO_PUBLIC_API_URL` set to the API address reachable by your device, as described above. Use two
existing local test accounts. Like each other in discovery, then choose **Send Message** on the
match screen. Open **Messages** on the other account and send a reply. The open conversation
refreshes about every three seconds and the inbox about every ten seconds. Open a conversation to
clear its unread count, and use **Load older messages** when available. If a send fails, retry the
draft. Restart the app and reopen the conversation to check history. No database reset is required.

In a conversation, use **+** to attach one JPEG, PNG or WebP up to 6 MB. Review the preview,
optionally add a caption and send. The recipient can select **View photo** to load the image. The
API resizes photos and stores JPEG bytes in PostgreSQL with the message. Include this data in
storage and backup estimates. Apply migrations before starting the updated messaging API.

After building the API with `npm run build:api`, run the automated tests with
`node --test backend/test/*.test.cjs`.

## Property listing details and management

Apply the additive listing-details migration to your own local database with `npm run db:migrate`,
then run `npm run db:generate` and restart the API. Existing listings remain available with empty
photo and amenity lists.

Start the web and mobile apps as described above. On web, open **Explore**, then **List a room** or
**My listings**. On mobile, open **Explore** for the same actions. Add up to eight HTTPS image
links, one per line, and comma-separated amenities. Use only photos you have permission to share.
Open a listing to browse its photos and details or save it. Owners can edit, mark a listing rented,
archive it, or reactivate it from **My listings**.

Photo links are displayed directly from their hosting service. Select **Map** in Explore to browse
loaded homes one at a time with the same filters and saved tab. An optional public area pin
(latitude, longitude) is rounded to two decimals. Use a nearby landmark. Map mode loads an
OpenStreetMap embed for pinned homes. Other homes offer an external area search. Test with a local
account and database after applying the migration.

### Listing photo uploads and review

Apply the next migration with `npm run db:migrate`, run `npm run db:generate`, and restart the API.
Web and mobile listing editors can upload JPEG, PNG, or WebP photos up to 6 MB each. Photos are
stored locally under the API working directory in `storage/listings`. Set `LISTING_MEDIA_DIR` to a
persistent directory if running the API elsewhere. Back up this directory alongside the database.
Uploaded photos remain on disk if a draft is abandoned.

New and edited listings enter the review queue. An administrator can open **Listing reviews** in the
admin dashboard, inspect photos and details, and approve or reject with a reason. Owners see the
result in **My listings**. Existing listings remain visible as previously published until reviewed.
Approval records a listing review and does not verify ownership of the property. Test with an
existing member and administrator account after migrating.

For automated and manual workflow checks, see [Listing workflow QA](docs/listing-workflow-qa.md).

## Checking migration files

Run `npm run db:check` from the repository root to check that each migration folder contains a
nonempty `migration.sql`. This check does not connect to PostgreSQL. Both migration commands run it
automatically before Prisma.

If a file is missing, restore the tracked migration from Git. If an extra folder is empty and
untracked, confirm it contains no work before removing it. Do not delete or edit migrations that
have already been applied to a database.

## Household repayments

From the repository root, apply the new additive migration to your own local database and regenerate
the Prisma client before restarting the API.

```powershell
npm run db:migrate
npm run db:generate
npm run dev:api
```

Start `npm run dev:web` or `npm run dev:mobile` in another terminal. Open **Household**, then
**Expenses**. A member who owes money can record an amount repaid to a member with a positive
balance. The recipient confirms it, and only then do the balances change. The sender can cancel an
unconfirmed record. Repayments are records of transfers made outside the app. flattik does not
collect or transfer money. If balances change before confirmation, refresh and check the amount.

## Property search filters

Open **Explore** on web or mobile. Enter a city or neighbourhood, optionally choose a rent range,
minimum bedrooms and furnishing, then select a sort order and search. **Load more homes** fetches
the next page. The saved-homes tab applies the last submitted filters to saved listings. Use
**Reset** on mobile or **Reset filters** on web to see all homes.

For cross-platform release checks, follow the [release verification checklist](docs/RELEASE_QA.md).

### Replay your Moments

Tap your profile icon or **My Moment** to replay your own active posts in chronological order.
Tap **＋** to add another. Each Moment expires 24 hours after posting. Replaying one does
not reset its clock or increase the audience count. Saved Memories remain separate.

### Web Moments

Open **Moments** from the website navigation or the dashboard rail. Share a photo or short video,
choose an audience and optionally add text, a sticker or a city label. Open a Moment to react, reply
privately, save when permitted, or manage your own post. **Private Memories** is available from the
Moments page. Friend requests and updates appear under **Notifications**.

The website uses the same API, database and private media storage described in the Moments setup
section above. Publishing requires that the API's existing storage configuration is available. No
additional migration is required for the web interface.

## Mobile device alerts

Apply migrations and regenerate Prisma before starting the API. Use a native build with an Expo
project ID and platform push credentials configured by the project owner. Expo Go keeps the in-app
feed. In Notifications, enable alerts for this sign-in on a physical phone. Messages and social
updates send generic alerts through Expo. Tap an alert to open the inbox or notifications. Turn
alerts off from the same screen. Delivery is best effort. Test foreground and background behavior on
each platform before release.
