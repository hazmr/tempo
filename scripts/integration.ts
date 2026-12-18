import assert from "node:assert/strict";

const password = process.env.DEMO_PASSWORD;
assert(password, "Set DEMO_PASSWORD to your local seed password");
const base = "http://127.0.0.1:3001";
async function request(
  path: string,
  token = "",
  method = "GET",
  body?: unknown,
  status = 200,
) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  if (response.status !== status)
    throw Error(
      path +
        " returned " +
        response.status +
        " instead of " +
        status +
        " " +
        (await response.text()).slice(0, 250),
    );
  return path.startsWith("/reports/export") ? response.text() : response.json();
}
async function login(name: string): Promise<string> {
  const { access_token } = await request("/auth/login", "", "POST", {
    email: name + "@tempo.example",
    password,
  });
  assert(access_token);
  return access_token;
}

const employee = await login("maya");
const admin = await login("admin");
const me = await request("/auth/me", employee);
assert.equal(me.role, "employee");
await request("/time-entries", employee, "GET", undefined, 403);
await request("/auth/me", "", "GET", undefined, 401);
assert.equal((await request("/employees", admin)).length >= 5, true);
const active = async () =>
  (await request("/time-entries/my?active=true", employee)).items[0];
assert(!(await active()), "Finish Maya’s previous shift before testing");
await request("/time-entries/clock-out", employee, "POST", undefined, 409);
// Both requests must compete for the same open slot. Either one may win.
const race = await Promise.all(
  [1, 2].map(() =>
    fetch(base + "/time-entries/clock-in", {
      method: "POST",
      headers: { Authorization: "Bearer " + employee },
    }),
  ),
);
assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
const entry = await active();
assert(entry.shift_id);
const start = "/time-entries/" + entry.id + "/breaks";
await request(start, employee, "POST");
await request(start, employee, "POST", undefined, 409);
await request("/time-entries/clock-out", employee, "POST", undefined, 409);
const end = "/breaks/" + (await active()).breaks[0].id + "/end";
await request(end, employee, "PATCH");
await request(end, employee, "PATCH", undefined, 409);
await request("/time-entries/clock-out", employee, "POST");
const last = async () =>
  (await request("/time-entries?limit=1&user_id=" + me.id, admin)).items[0];
const { clock_in, clock_out } = await last();
const path = "/time-entries/" + entry.id;
await request(
  path,
  admin,
  "PATCH",
  { clock_in, clock_out, correction_note: " " },
  400,
);
await request(path, admin, "PATCH", {
  clock_in,
  clock_out,
  correction_note: "Verified times with employee",
});
assert.equal((await last()).status, "corrected");
await request(path + "/approve", employee, "PATCH", undefined, 403);
await request(path + "/approve", admin, "PATCH");
assert.equal((await last()).status, "approved");
const day = clock_in.slice(0, 10);
const range = "?from=" + day + "&to=" + day + "&period=weekly";
assert(
  (await request("/reports/summary" + range, admin)).some(
    (row: { user_id: string }) => row.user_id === me.id,
  ),
);
assert((await request("/reports/export" + range, admin)).includes(me.name));
console.log(
  "Attendance, authorization, approval, reports and private CSV upload passed.",
);
