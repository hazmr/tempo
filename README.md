# Tempo

Employees clock in, take breaks and review their hours on a phone. Managers plan shifts, monitor attendance, correct or approve entries and export reports from the web dashboard.

| Project | Stack | Guide |
| --- | --- | --- |
| Employee app | Expo Router, React Native, SecureStore, Notifications, TanStack Query | [Mobile](mobile/README.md) |
| REST API and reminder worker | Node.js, Fastify, Zod, Supabase JS | [Backend](backend/README.md) |
| Manager dashboard | React, Vite, Tailwind, TanStack Query, Supabase Realtime | [Dashboard](dashboard/README.md) |
| Data layer | PostgreSQL, Supabase Auth, RLS and Storage | [Architecture and business rules](docs/ARCHITECTURE.md) |

All three apps use strict TypeScript. Mobile and web support system, light and dark themes.

## Start a local demo

Use Node 24 LTS or newer, npm, Docker, Bash and PostgreSQL 16+ client tools. Allow time for the first Docker pull. From the repository root run

```sh
npm ci
for project in backend dashboard mobile; do npm --prefix "$project" ci; done
npx supabase start -x studio,edge-runtime,analytics,vector,imgproxy,postgres-meta,logflare
npm run local -- seed
```

The local stack runs the migration on first start. On an existing local development stack, run `npx supabase migration up --local` before seeding. The explicit seed command prompts for a new password of at least 12 characters. It creates seven confirmed demo users and relative dates in one transaction. Run once on an empty development project. Avoid seeding production. To resume a seeded stack, just start Supabase again. Stop it with `npx supabase stop`.

| Login | Email | Password |
| --- | --- | --- |
| Employee | maya@tempo.example | Password chosen at seed time |
| Administrator | admin@tempo.example | Same demo password |
| Manager | manager@tempo.example | Same demo password |

Other employees are omar, nour, yara and adam at the same domain. Share actual test credentials privately with the reviewer. Seeded shifts cover the last two weeks, today and the next week. The local email inbox is at http://127.0.0.1:54324.

Start each process in a separate terminal from the root. The local wrapper reads the CLI's public settings and leaves your hosted env files intact.

```sh
npm run local -- backend
npm run local -- dashboard
cd mobile && cp -n .env.example .env && npx expo start --go
```

Open http://localhost:5173. Explore the API in [Scalar](http://localhost:3001/docs) or download the [OpenAPI document](http://localhost:3001/openapi.json). For an Android emulator, set `EXPO_PUBLIC_API_URL=http://10.0.2.2:3001` in mobile/.env before starting Expo. On a phone use a reachable host. For local avatars, allow the phone to reach port 54321 as well. See the [device guide](mobile/README.md) for development builds and push credentials. Use test data on a trusted network.

## Hosted Supabase

Use a fresh project. Apply [the migration](supabase/migrations/20261218000100_tempo.sql) in the SQL editor or use the following commands with the intended project reference.

```sh
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```

For a hosted **demo** database only, configure libpq through PGHOST, PGPORT, PGDATABASE, PGUSER, PGSSLMODE and a private .pgpass file. Run `npm run seed`. The script uses the selected PostgreSQL connection. For regular users, sign up in the app and confirm the email if required. An operator can promote a specific UUID using `update public.profiles set role='admin' where id='USER_UUID';` in the SQL editor. Sign in again to receive the updated JWT.

Copy each application's .env.example to .env and enter the project URL and publishable key. Keep all environment files private.

- **backend** uses SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, CORS_ORIGINS and RESET_REDIRECT_URL. Allow the dashboard's /reset-password URL in Supabase Auth. The local default is http://localhost:5173/reset-password.
- **dashboard** uses VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY and VITE_API_URL. Serve the SPA entry point on /reset-password.
- **mobile** uses EXPO_PUBLIC_API_URL. No database key is needed.
- **Worker** uses SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and optionally EXPO_ACCESS_TOKEN. Only supply the privileged key to the isolated worker process. Run `npm --prefix backend run worker`. Configure EAS and APNs or FCM before testing. Push delivery is best effort.

For hosted data, start the apps in separate terminals with `npm --prefix backend run dev`, `npm --prefix dashboard run dev` and `cd mobile && npx expo start --go`.

## Verification

```sh
npm run typecheck && npm run lint && npm test && npm run build
cd mobile && npm run check && npx expo-doctor
```

On a freshly seeded **local** stack with the local API running, from the repository root run

```sh
npm run local -- sql
read -rsp 'Demo password: ' DEMO_PASSWORD
DEMO_PASSWORD="$DEMO_PASSWORD" npm run integration
unset DEMO_PASSWORD
```

The SQL checks roll back. The integration run creates a completed, approved entry for Maya and a private CSV. Start with Maya clocked out and a shift scheduled today.

## Scope and limitations

The [REST contract](docs/API.md) and [data flow](docs/ARCHITECTURE.md) explain the roles, UTC calculations, break rules and storage policies. Attendance is grouped by UTC clock-in day. Reports are intended for a single team and aggregate up to 366 days in memory. Older totals can change if the shift or weekly target changes. Avatar objects are publicly readable. Reminders can be lost after a failed delivery. Before production, use HTTPS, restrict origins, review data retention, monitor push receipts, and test on the target devices.

## Submission videos

- Product walkthrough (4–5 minutes) — link pending
- Backend Engineering showcase (2–3 minutes) — link pending
