# How a shift moves through Tempo

1. Expo Router restores a minimal SecureStore session. The dashboard restores a Supabase browser session. Both send bearer tokens to Fastify.
2. Fastify validates the request, checks the user with Supabase Auth and scopes PostgREST to the caller. Management routes compare the signed app metadata with the live profile. The registration trigger only accepts the user's display name. An operator assigns roles through SQL. Employees cannot write those columns.
3. The attendance function locks the employee profile, then loads the open entry. Waiting requests recheck its state after the lock is released. The function reads the database clock after locking. PostgreSQL also rejects overlapping ranges and multiple open rows. Corrections lock the completed row and must contain every recorded break.
4. The API reads entries together with breaks, shift start and the employee target. The same calculations feed list rows and grouped reports. Earlier entries on a split day count toward the threshold even on later pages. A private object is created before the CSV response is sent.
5. Realtime broadcasts authorized changes. The dashboard invalidates cached queries so counts, names and server calculations stay together. It refreshes after reconnection and polls as a fallback.
6. A standalone worker polls for reminders. Only the service role can claim them. Each token and event pair is inserted once, so concurrent worker runs cannot claim the same delivery. A failed send after claiming can lose a notification.

## Trust boundaries

The mobile app only needs an API address. The dashboard uses the publishable key. RLS is active even when a user bypasses Fastify and calls Supabase directly. Avatars are public and restricted to the caller's path for writes. Reports require a management role and the creator's path. Keep the worker key, database credentials and seed password out of builds.

## Assumptions

This is one organization. UTC dates are assigned at clock-in. Weeks start on Monday. An active planned shift wins, otherwise the closest non-cancelled start on the same date wins. Unscheduled work is allowed. A shift spanning midnight stays on the start day. An open break must end before clock-out. A short break produces a warning and the worker can still leave. The highest applicable rule uses gross elapsed time. Time totals use whole net minutes per entry. Any delay counts as late, rounded up. Daily overtime starts after one fifth of the weekly target. Reports count all statuses and active entries up to the time of calculation. Editing the referenced shift or target may change historical calculations.
