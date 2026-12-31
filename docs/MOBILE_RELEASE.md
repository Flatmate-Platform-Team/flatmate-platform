# Flattik mobile release checklist

## Current local configuration

Both native IDs are `app.flattik.mobile`. Keep the `flatmate` URL scheme and `flatmate-platform`
slug for existing sign-in links. Identifiers still require registration with the platform owners.
The preview profile targets an internal APK and physical iOS devices. Production targets store
distribution, Android App Bundle and remote build numbering.

From the root run `npm run release:check`. It intentionally exits nonzero when external settings are
missing. It does not test signing or contact a provider. Local Metro development needs no Expo
project ID.

For an offline bundle check in PowerShell, from apps/mobile with dependencies installed, run

```powershell
$env:EXPO_NO_DOTENV="1"
$env:EXPO_OFFLINE="1"
$env:EXPO_NO_TELEMETRY="1"
node ../../node_modules/expo/bin/cli export --platform ios --platform android --max-workers 2 --output-dir dist/milestone4
```

This creates JavaScript bundles only. Close this shell before resuming normal development.

## After separate approval for external services

1. Verify ownership of the identifiers. The mobile app is linked to
   [@khalifausaid/flatmate-platform](https://expo.dev/accounts/khalifausaid/projects/flatmate-platform).
   Verify the team has appropriate access before releasing. Leave FLATTIK_EXPO_OWNER and
   FLATTIK_EXPO_PROJECT_ID unset to use the checked-in link.
2. Set EXPO_PUBLIC_API_URL to the HTTPS API origin for each environment. Client configuration is
   public. Keep all signing keys, push provider keys and server secrets outside the checkout.
3. Register the Android application with Firebase. Set GOOGLE_SERVICES_JSON to the Android client
   configuration file path using a build file variable. Keep the separate FCM service account key in
   the credential manager. Configure Apple push credentials and signing profiles. Register internal
   iOS testers before building.
4. Run the release check again with local copies of the public settings. Review the selected
   project, quota and cost before approving builds. From apps/mobile use the EAS CLI with the
   preview profile for each platform first. Do not submit to stores during testing.
5. Record commit, build number, device, OS version and results below. Re-test production-signed
   candidates before release.

## Device acceptance

| Check                                                                         | iOS     | Android |
| ----------------------------------------------------------------------------- | ------- | ------- |
| Install and launch, sign in, background and resume                            | Pending | Pending |
| Reject permission and retry after enabling in settings                        | Pending | Pending |
| Preview Notifications screen, Test a local alert, tap after five seconds      | Pending | Pending |
| Enable device alerts and send a message from a second account                 | Pending | Pending |
| Verify generic lock screen content and tap through to Messages                | Pending | Pending |
| Trigger activity, check foreground banner and cold-start navigation           | Pending | Pending |
| Disable alerts, sign out and switch accounts, check no cross-account delivery | Pending | Pending |

A local notification bypasses Expo delivery. A simulated ticket only exercises server logic. Confirm
actual remote delivery separately on both platforms.

[Expo build profiles](https://docs.expo.dev/build/eas-json/) ·
[Android push setup](https://docs.expo.dev/push-notifications/fcm-credentials/) ·
[Receiving notifications](https://docs.expo.dev/push-notifications/receiving-notifications/)
