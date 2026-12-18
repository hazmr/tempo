# Tempo database

The initial migration installs the schema, role and registration triggers, RLS, attendance and reminder functions, two storage buckets and Realtime publication entries. Use the [root setup](../README.md) for local or hosted commands.

The local configuration disables automatic seeding to keep demo credentials out of source. Run the seed wrapper once. It passes DEMO_PASSWORD through a psql variable inside a transaction. Supabase Auth stores bcrypt hashes. The seed assumes a fresh development project with the standard auth.users and auth.identities schemas.

Use check.sql only against the local demo database with the seeded accounts. It switches to the authenticated role, exercises the policies, counts reminder claims and rolls the entire test back.
