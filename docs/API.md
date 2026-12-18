# Tempo HTTP API

Open [Scalar](http://localhost:3001/docs) to try requests or import the [OpenAPI 3.1 document](http://localhost:3001/openapi.json) into your API client. Both endpoints are public. Run `POST /auth/login`, paste the returned `access_token` into Scalar’s bearer authentication field, then try `GET /auth/me`. Requests affect the configured environment. Use a test account.

Use http://localhost:3001 locally. Send JSON and an `Authorization: Bearer <access_token>` header except on public routes. Identifiers are UUIDs. Dates use YYYY-MM-DD in UTC. Timestamps require an ISO 8601 offset. Successful actions return a message unless a result is listed. Errors contain statusCode, error and message. Invalid input returns 400, invalid sessions 401, denied access 403, missing single rows 404 and conflicting attendance states 409.

## Public

| Method and path | Body | Result |
| --- | --- | --- |
| GET /health | — | Process status |
| POST /auth/register | name, email, password (8+ characters) | 201 and confirmation instructions |
| POST /auth/login | email, password | Supabase session with access_token and expiry |
| POST /auth/forgot-password | email | Reset email requested |

## Signed-in user

| Method and path | Input | Result |
| --- | --- | --- |
| GET /auth/me | — | Profile including role, target hours, avatar URL and notifications |
| PATCH /auth/me | notifications boolean | Updated profile |
| POST /avatar | base64 encoded JPEG without URI prefix, up to 3 MiB decoded | Updated profile |
| POST or DELETE /devices | token | Register or remove an Expo token |
| GET /shifts/my | List filters | Own planned shifts including cancellation flag |
| GET /time-entries/my | List filters | Own time entries |
| GET /break-rules | — | Threshold and required minutes per rule |
| POST /time-entries/clock-in | — | Start using server time |
| POST /time-entries/clock-out | — | End after closing any active break |
| POST /time-entries/:id/breaks | Entry ID | Start a break |
| PATCH /breaks/:id/end | Break ID | End that break |

## Managers and administrators

| Method and path | Input | Result |
| --- | --- | --- |
| GET /employees | — | Employee profiles |
| GET /shifts | List filters | Team shifts |
| POST /shifts | user_id, planned_start, planned_end, location | 201 and created shift |
| PATCH /shifts/:id | Any shift fields or cancelled boolean | Updated shift |
| GET /time-entries | List filters | Team attendance |
| PATCH /time-entries/:id | clock_in, clock_out, correction_note | Correct a completed entry |
| PATCH /time-entries/:id/approve | Entry ID | Approve a completed entry |
| GET /reports/summary | Report filters | Totals per employee and period |
| GET /reports/export | Report filters | CSV attachment saved to private Storage |

Shift and entry lists return items and total. Page defaults to 1 and limit to 20 with a maximum of 500. Use inclusive from and to dates and optional user_id on team lists. Entry lists also support active=true or false and status=pending, approved or corrected. Shifts sort by ascending start. Entries sort newest first and include breaks, worked_minutes, break_minutes, overtime_minutes, late_minutes, required_break_minutes, compliant and correction metadata.

Reports require from and to dates covering at most 366 inclusive days. Use period=daily, weekly or monthly and optionally user_id. Weeks start Monday. Rows include date, user_id, name, worked_minutes, break_minutes, overtime_minutes and late_arrivals.

## Example

```sh
curl -H "Authorization: Bearer $TOKEN" \
  'http://localhost:3001/time-entries/my?active=true&limit=1'
```

See [the integration script](../scripts/integration.ts) for a full employee and administrator request sequence.
