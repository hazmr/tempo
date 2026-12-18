import Scalar from "@scalar/fastify-api-reference";
import type { FastifyInstance } from "fastify";
import { STATUS_CODES } from "node:http";
import { z } from "zod";
import {
  createDocument,
  type ZodOpenApiOperationObject,
  type ZodOpenApiPathsObject,
  type ZodOpenApiResponsesObject,
} from "zod-openapi";
import { params } from "./schemas.js";

declare module "fastify" {
  interface FastifyContextConfig {
    openapi?: ZodOpenApiOperationObject;
  }
}

const error = z
  .object({ statusCode: z.int(), error: z.string(), message: z.string() })
  .meta({ id: "ApiError" });
const message = z.object({ message: z.string() }).meta({ id: "Message" });
const json = (schema: z.ZodType) => ({ "application/json": { schema } });

interface Options {
  access?: "public" | "manager";
  body?: z.ZodType;
  query?: z.ZodObject;
  result?: z.ZodType | "csv";
  created?: boolean;
  description?: string;
  errors?: number[];
}

export function describe(tag: string, summary: string, options: Options = {}) {
  const {
    access,
    body,
    query,
    result = message,
    created,
    description,
    errors = [],
  } = options;
  const manager = access === "manager";
  const responses: ZodOpenApiResponsesObject = {
    [created ? 201 : 200]:
      result === "csv"
        ? {
            description: "Download the report saved to private storage.",
            headers: { "Content-Disposition": { schema: z.string() } },
            content: { "text/csv": { schema: z.string() } },
          }
        : {
            description: created ? "Created" : "Success",
            content: json(result),
          },
  };
  const failures = new Set([500, ...errors]);
  if (body || query) failures.add(400);
  if (access !== "public") {
    failures.add(401);
    failures.add(503);
  }
  if (manager) failures.add(403);
  for (const status of failures) {
    Object.assign(responses, {
      [status]: { description: STATUS_CODES[status]!, content: json(error) },
    });
  }
  const openapi: ZodOpenApiOperationObject = {
    tags: [tag],
    summary,
    description:
      [manager ? "Requires an admin or manager account." : "", description]
        .filter(Boolean)
        .join(" ") || undefined,
    security: access === "public" ? [] : [{ bearerAuth: [] }],
    requestParams: query ? { query } : undefined,
    requestBody: body ? { required: true, content: json(body) } : undefined,
    responses,
  };
  return { config: { openapi } };
}

export function registerDocs(app: FastifyInstance) {
  const paths: ZodOpenApiPathsObject = {};
  // Collect routes from each Fastify scope, skipping implicit HEAD routes and Scalar's own assets.
  app.addHook("onRoute", ({ method, url, config }) => {
    const operation = config?.openapi;
    if (!operation || method === "HEAD") return;
    const path = url.replace(/:id\b/g, "{id}");
    if (path.includes("{id}")) {
      operation.requestParams = { ...operation.requestParams, path: params };
      operation.responses!["400"] = {
        description: "Invalid ID or request body",
        content: json(error),
      };
    }
    paths[path] = { ...paths[path], [String(method).toLowerCase()]: operation };
  });

  // All nested plugins have registered by the time the first request arrives.
  let document: ReturnType<typeof createDocument> | undefined;
  app.get(
    "/openapi.json",
    async () =>
      (document ??= createDocument({
        openapi: "3.1.0",
        info: {
          title: "Tempo API",
          version: "1.0.0",
          description:
            "Sign in with POST /auth/login. Copy access_token into Authentication as a bearer token, then try GET /auth/me. Requests use the current API and can change real data. Dates are UTC and weeks begin on Monday.",
        },
        servers: [{ url: "/" }],
        components: {
          securitySchemes: {
            bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
          },
        },
        paths,
      })),
  );
  app.register(Scalar, {
    routePrefix: "/docs",
    configuration: {
      url: "/openapi.json",
      pageTitle: "Tempo API Reference",
      persistAuth: false,
      withDefaultFonts: false,
      agent: { disabled: true },
    },
  });
}
