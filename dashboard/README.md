# Tempo dashboard

The admin and manager console uses React, Vite, Tailwind CSS, TypeScript and TanStack Query. It reads attendance data from Fastify. Supabase handles browser sessions, password recovery and Realtime updates.

## Local development

Use a supported Node.js release (22.13+ or 24+) with npm. Apply the database migration, seed a development project and start the backend as described in the [root setup](../README.md).

Run these commands in this directory.

```sh
npm ci
cp -n .env.example .env
# Fill in the public project URL and publishable key in .env
npm run dev
```

Open http://localhost:5173 and sign in with `admin@tempo.example` or `manager@tempo.example` and the password you chose when seeding. Employee accounts can complete password recovery here and use the mobile app to clock in.

| Variable | Purpose |
| --- | --- |
| VITE_API_URL | Fastify base URL without trailing slash, normally http://localhost:3001 |
| VITE_SUPABASE_URL | Same Supabase project URL as Fastify |
| VITE_SUPABASE_PUBLISHABLE_KEY | Public browser key for that project |

Vite exposes these values to browsers. Never add service credentials. Restart Vite after editing the environment.

Allow this origin in backend CORS. Add http://localhost:5173/reset-password to the Supabase Auth redirect allowlist and set the backend RESET_REDIRECT_URL to match. For hosting, use HTTPS and route /reset-password to index.html. Build with the actual hosting environment variables.

## Using the dashboard

- Overview shows this Monday–Sunday week in UTC. Its activity feed uses events from the 20 most recent clock-ins. The status board reads all open entries, including overnight shifts. The Live badge reflects a Supabase Realtime subscription to time_entries, breaks, shifts and profiles. During reconnects, foreground queries also refresh every minute.
- In Time Entries, filter by employee, clock-in date or status. Only completed entries can be corrected or approved. Corrections require a reason.
- In Shifts, use a blank cell to schedule someone, or select an existing shift to edit or cancel it. The highlighted column represents today in UTC.
- In Reports, select a range up to 366 inclusive days, select the grouping and use Export CSV. The backend also archives a private copy. Weekly and monthly labels show the period start even for partial periods.
- Settings saves the device theme preference locally.

## Checks

```sh
npm run typecheck
npm run lint
npm run build
```

For an integration check, open the overview while an employee clocks in, starts and ends a break and clocks out in the mobile app. Confirm the board changes, approve the new entry, then compare the weekly report to its CSV.
