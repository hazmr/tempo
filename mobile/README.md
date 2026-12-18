# Tempo mobile

Native employee time clock for Android and iOS using Expo SDK 58, React Native, Expo Router and TanStack Query. Start the Fastify API and initialize Supabase following the [root README](../README.md).

## Run locally

From this folder with Node 24 LTS and npm installed, run

```sh
npm ci
cp .env.example .env
npx expo start --go
```

Before starting Metro, point `EXPO_PUBLIC_API_URL` at the API. The iOS simulator can reach `http://localhost:3001`, and the Android emulator normally uses `http://10.0.2.2:3001`. For USB debugging, `adb reverse tcp:3001 tcp:3001` lets Android reach the development machine via localhost. A physical phone on Wi-Fi needs a reachable API host. Use HTTPS with a trusted certificate for real credentials. A Metro tunnel only exposes the bundle. Restart Metro after changing the environment.

Use a compatible Expo Go client for attendance, or the development client below. Sign in with a seeded employee, or create a new account and complete email verification if enabled. Forgot password sends a Supabase email that opens the dashboard reset page. Ensure the dashboard address is reachable by the device opening the link.

## Reminders on a physical device

1. Sign in to your Expo account with `npx eas-cli@latest login`. Choose unique app identifiers in app.json, then run `npx eas-cli@latest init` in this folder to link your project. Verify `expo.extra.eas.projectId` in app.json.
2. Configure APNs with Apple Developer credentials for iOS, or FCM v1 for Android via `npx eas-cli@latest credentials`. For Android, provide your Firebase project's google-services.json at build time and set `expo.android.googleServicesFile` to its path. Use an EAS file environment variable or an untracked local file for a local build. Keep the Firebase service account key out of the app.
3. Create a development build for your platform with `npx eas-cli@latest build --profile development --platform android` or use `--platform ios`. This step uploads the project to EAS. Install the build on the registered phone and run `npx expo start --dev-client`. Expo Go cannot test remote push.
4. Enable **Push reminders** in Profile. Grant system notification permission. The client stores the token in SecureStore and registers it via the authenticated API. **Connect this device** retries registration if needed. Explicit sign-out removes the current token when connected. Turning the preference off disables delivery across the account.
5. Run `npm run worker` from the backend with its private worker credentials. Plan a shift within the next 15 minutes for this employee and verify one upcoming reminder. Clock in and leave the entry open without a break. The approaching reminder is due 10 minutes before the break rule, followed by a due reminder at the threshold. A short rule in an isolated test database can accelerate this check. Keep the worker running and check delivery foreground and background.

## Behavior and verification

- UTC dates, Monday weeks and five workdays per weekly target match the API. Timers use server timestamps and the device clock. Keep automatic device time enabled. Pull down to refresh after a connectivity issue.
- Access token, expiry, email, notification token and theme are stored via Expo SecureStore. Access expiry or a rejected session signs the employee out. Signing in again restores attendance from the API.
- Avatar selection crops and converts the photo to JPEG before uploading. The avatar URL is public. Use a photo you are comfortable sharing. Local Supabase photo URLs use the API host on port 54321, so ensure the phone can also reach that port. If using USB port forwarding, add `adb reverse tcp:54321 tcp:54321`.
- Run the following checks. Export verifies JS bundles for Hermes. Device testing is still required for native interactions and delivery.

```sh
npm run typecheck
npm run lint
npm test
npm run check
npx expo-doctor
npx expo export -p android -p ios
```
