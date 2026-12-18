import { describe, registerDocs } from "./openapi.js";
import { z } from "zod";
import Fastify from "fastify";
import cors from "@fastify/cors";
import { STATUS_CODES } from "node:http";
import { ZodError } from "zod";
import { authRoutes, profileRoutes } from "./auth.js";
import { adminRoutes, employeeRoutes } from "./routes.js";
import { ApiError, authenticate, requireManager } from "./supabase.js";
import type { Config } from "./config.js";

export function createApp(config: Config, app = Fastify()) {
  app.register(cors, {
    origin: config.CORS_ORIGINS,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    exposedHeaders: ["Content-Disposition"],
  });
  app.setErrorHandler((error, req, reply) => {
    let statusCode = 500;
    let message = "Unexpected error";
    if (error instanceof ZodError) {
      statusCode = 400;
      const issue = error.issues[0];
      message = [issue.path.join("."), issue.message]
        .filter(Boolean)
        .join(": ");
    } else if (error instanceof ApiError) {
      statusCode = error.statusCode;
      message = error.message;
    } else if (
      error instanceof Error &&
      "statusCode" in error &&
      typeof error.statusCode === "number" &&
      error.statusCode >= 400 &&
      error.statusCode < 500
    ) {
      statusCode = error.statusCode;
      message = STATUS_CODES[statusCode] ?? "Invalid request";
    }
    if (statusCode >= 500) req.log.error({ err: error }, "Request failed");
    reply.code(statusCode).send({
      statusCode,
      error: STATUS_CODES[statusCode] ?? "Error",
      message,
    });
  });
  registerDocs(app);
  app.get(
    "/health",
    describe("System", "Check API health", {
      access: "public",
      result: z.object({ status: z.literal("ok") }),
    }),
    async () => ({ status: "ok" }),
  );
  authRoutes(app, config);
  app.register(async (authenticated) => {
    authenticated.decorateRequest("db");
    authenticated.decorateRequest("profile");
    authenticated.decorateRequest("tokenRole");
    authenticated.addHook("preHandler", authenticate(config));
    authenticated.addHook("onSend", async (_req, reply, payload) => {
      reply.header("Cache-Control", "no-store");
      return payload;
    });
    profileRoutes(authenticated);
    employeeRoutes(authenticated);
    authenticated.register(async (managers) => {
      managers.addHook("preHandler", requireManager);
      adminRoutes(managers);
    });
  });
  return app;
}
