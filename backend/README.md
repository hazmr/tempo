# Tempo API

Fastify serves the [REST API](../docs/API.md) for the mobile app and dashboard. A separate worker sends Expo push notifications. Use Node 22.12+ and npm. Apply the Supabase migration and seed as described in the [root guide](../README.md) first.

## Local setup

From this directory run

```sh
npm ci
cp -n .env.example .env
```

Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` to the same project as the dashboard. A local project's anon key also works. Set `CORS_ORIGINS` to the comma-separated list of dashboard origins. For password resets, allow the configured `RESET_REDIRECT_URL` in Supabase Auth. Use a dashboard address reachable by the device opening the email.

```sh
npm run dev
# In a separate shell
curl http://localhost:3001/health
```

The health endpoint checks process readiness only. The default bind address is 0.0.0.0 to allow physical devices on the development network. Set `HOST=127.0.0.1` for local access only. Use HTTPS outside local development.

## Request flow

- Auth routes exchange credentials through Supabase Auth. Protected routes verify the bearer token through Auth and forward it to PostgREST for row security. Management routes check the verified token's `app_metadata.tempo_role` against the current database profile. Sign in again after a role change.
- Zod validates query parameters, identifiers, request bodies and bearer headers. The PostgreSQL attendance function serializes employee actions and timestamps them on the database server. Invalid transitions return HTTP 409.
- All business dates use UTC and the clock-in date. Weekly buckets start Monday. Gross elapsed time triggers the highest applicable break requirement. Net and break minutes each truncate to whole minutes per entry. A positive delay counts as late, rounded up to the next minute. Daily overtime starts after one fifth of the weekly target, counting earlier entries for the same employee and date.
- Reports include open entries up to calculation time. Select at most 366 inclusive days. Exports are saved in the private reports bucket before download. Profile avatars must be base64 JPEGs up to 3 MiB and are publicly readable by URL.

## Optional notification worker

Use a separate server environment with `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and, when Expo push security is enabled, `EXPO_ACCESS_TOKEN`. Keep worker credentials out of clients. Run `npm run worker` in another terminal or `node dist/src/worker.js` after building. See the [mobile guide](../mobile/README.md) for device setup.

The worker polls every minute. PostgreSQL claims unique events per registered token for opted-in users. Shifts trigger a reminder within 15 minutes of starting. Break reminders trigger 10 minutes before and again once due. Delivery is best effort. A crash after claiming or a rejected Expo submission can lose a reminder. The worker checks immediate tickets and removes unregistered devices, but does not poll final receipts.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm start
```

HTTP tests use the actual Fastify app and Supabase client with a local Auth and PostgREST fixture. They check request validation, role enforcement and error translation. Metrics tests cover running breaks, split days, lateness, overtime, period boundaries and CSV escaping. These tests run offline and do not exercise PostgreSQL constraints or send notifications. See the root guide for database checks.
