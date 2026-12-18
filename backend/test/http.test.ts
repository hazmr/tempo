import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { createApp } from "../src/create-app.js";
import { environment } from "../src/config.js";

function jwt(role: string) {
  return (
    "stub." +
    Buffer.from(
      JSON.stringify({ app_metadata: { tempo_role: role } }),
    ).toString("base64url") +
    ".stub"
  );
}
const employee = { authorization: "Bearer " + jwt("employee") };
const admin = { authorization: "Bearer " + jwt("admin") };
const id = randomUUID();

test("Fastify authorization, validation and Supabase request contract", async (t) => {
  // Run the actual Supabase client against isolated Auth and PostgREST fixtures.
  let role = "employee";
  let lastQuery = "";
  let rpcBody: unknown;
  let conflict = "";
  const service = createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    const url = new URL(req.url!, "http://localhost");
    const send = (data: unknown) => res.end(JSON.stringify(data));
    switch (url.pathname) {
      case "/auth/v1/user":
        if (req.headers.authorization === "Bearer stale") {
          res.statusCode = 401;
          return send({ message: "Expired" });
        }
        return send({ id, app_metadata: { tempo_role: role } });
      case "/rest/v1/profiles":
        return send({
          id,
          name: "Mona",
          role,
          avatar_url: null,
          weekly_target_hours: 40,
          notifications: false,
        });
      case "/rest/v1/time_entries":
        lastQuery = url.searchParams.get("user_id") ?? "";
        res.setHeader("Content-Range", "*/0");
        return send([]);
      case "/rest/v1/break_rules":
        return send([]);
      case "/rest/v1/rpc/attendance": {
        let body = "";
        for await (const chunk of req) body += chunk;
        rpcBody = JSON.parse(body);
        if (conflict) {
          res.statusCode = 400;
          return send({ code: "P0001", message: conflict });
        }
        res.statusCode = 204;
        return res.end();
      }
      default:
        res.statusCode = 404;
        return send({});
    }
  });
  service.listen(0, "127.0.0.1");
  await once(service, "listening");
  t.after(() => service.close());
  const address = service.address();
  assert.ok(address && typeof address === "object");
  const app = createApp(
    environment.parse({
      SUPABASE_URL: "http://127.0.0.1:" + address.port,
      SUPABASE_PUBLISHABLE_KEY: "test",
    }),
  );
  t.after(() => app.close());
  await t.test("missing and invalid bearer tokens are rejected", async () => {
    for (const authorization of ["", "Bearer stale"]) {
      const result = await app.inject({
        url: "/auth/me",
        headers: { authorization },
      });
      assert.equal(result.statusCode, 401);
      assert.equal(result.json().error, "Unauthorized");
    }
  });
  await t.test(
    "employees cannot access admin endpoints or self-promote",
    async () => {
      for (const url of [
        "/shifts",
        "/time-entries",
        "/reports/summary",
        "/reports/export",
        "/employees",
      ]) {
        assert.equal(
          (await app.inject({ url, headers: employee })).statusCode,
          403,
        );
      }
      assert.equal(
        (
          await app.inject({
            url: "/auth/me",
            method: "PATCH",
            headers: employee,
            payload: { role: "admin" },
          })
        ).statusCode,
        400,
      );
      assert.equal(
        (await app.inject({ url: "/shifts", headers: admin })).statusCode,
        403,
      );
    },
  );
  await t.test(
    "personal history overrides another user id with verified identity",
    async () => {
      const res = await app.inject({
        url: "/time-entries/my?user_id=" + randomUUID(),
        headers: employee,
      });
      assert.equal(res.statusCode, 200, res.body);
      assert.equal(lastQuery, "eq." + id);
    },
  );
  await t.test(
    "attendance routes forward only actions and identifiers, reject caller timestamps",
    async () => {
      const routes = [
        ["POST", "/time-entries/clock-in", "clock-in", null],
        ["POST", "/time-entries/clock-out", "clock-out", null],
        ["POST", "/time-entries/" + id + "/breaks", "start-break", id],
        ["PATCH", "/breaks/" + id + "/end", "end-break", id],
      ] as const;
      for (const [method, url, action, target] of routes) {
        const result = await app.inject({ method, url, headers: employee });
        assert.equal(result.statusCode, 200, result.body);
        assert.deepEqual(rpcBody, { action, target });
      }
      assert.equal(
        (
          await app.inject({
            method: "POST",
            url: "/time-entries/clock-in",
            headers: employee,
            payload: { clock_in: new Date().toISOString() },
          })
        ).statusCode,
        400,
      );
    },
  );
  await t.test(
    "duplicate clock-in, invalid clock-out and break conflicts map to 409",
    async () => {
      for (const [url, message] of [
        ["/time-entries/clock-in", "Already clocked in"],
        ["/time-entries/clock-out", "No active time entry"],
        ["/time-entries/" + id + "/breaks", "Break already active"],
      ]) {
        conflict = message;
        const result = await app.inject({
          method: "POST",
          url,
          headers: employee,
        });
        assert.deepEqual(result.json(), {
          statusCode: 409,
          error: "Conflict",
          message,
        });
      }
      conflict = "";
    },
  );
  await t.test(
    "manager permissions need a matching token role and corrections require notes",
    async () => {
      role = "admin";
      const options = {
        method: "PATCH" as const,
        url: "/time-entries/" + id,
        payload: {
          clock_in: "2026-01-01T08:00:00Z",
          clock_out: "2026-01-01T16:00:00Z",
          correction_note: "  ",
        },
      };
      assert.equal(
        (await app.inject({ ...options, headers: employee })).statusCode,
        403,
      );
      assert.equal(
        (await app.inject({ ...options, headers: admin })).statusCode,
        400,
      );
      options.payload.correction_note = "Forgot clock-in";
      assert.equal(
        (await app.inject({ ...options, headers: admin })).statusCode,
        200,
      );
      assert.deepEqual(rpcBody, {
        action: "correct",
        target: id,
        started: options.payload.clock_in,
        ended: options.payload.clock_out,
        note: options.payload.correction_note,
      });
    },
  );
});

test("Scalar serves the public OpenAPI contract for all Tempo operations", async (t) => {
  const app = createApp(
    environment.parse({
      SUPABASE_URL: "http://127.0.0.1",
      SUPABASE_PUBLISHABLE_KEY: "test",
    }),
  );
  t.after(() => app.close());
  const redirect = await app.inject("/docs");
  assert.equal(redirect.headers.location, "/docs/");
  const page = await app.inject("/docs/");
  assert.equal(page.statusCode, 200);
  assert.match(page.body, /Tempo API Reference/);
  assert.match(page.body, /\/openapi\.json/);

  const response = await app.inject("/openapi.json");
  assert.equal(response.statusCode, 200);
  const { openapi, paths, components } = response.json();
  assert.equal(openapi, "3.1.0");
  assert.equal(components.securitySchemes.bearerAuth.scheme, "bearer");
  assert.equal(
    Object.values(paths as Record<string, object>).flatMap(Object.keys).length,
    25,
  );
  assert.deepEqual(paths["/auth/login"].post.security, []);
  assert.equal(paths["/auth/login"].post.requestBody.required, true);
  assert.deepEqual(paths["/auth/me"].get.security, [{ bearerAuth: [] }]);
  const edit = paths["/shifts/{id}"].patch;
  assert.ok(edit.responses[403]);
  assert.equal(edit.parameters[0].in, "path");
  assert.equal(edit.parameters[0].schema.format, "uuid");
  const report = paths["/reports/export"].get;
  assert.ok(report.responses[200].content["text/csv"]);
  assert.deepEqual(
    report.parameters
      .filter((p: { required?: boolean }) => p.required)
      .map((p: { name: string }) => p.name)
      .sort(),
    ["from", "to"],
  );
});
