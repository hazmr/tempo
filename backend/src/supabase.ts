import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Config } from "./config.js";
import type { FastifyRequest } from "fastify";
import { z } from "zod";

export class ApiError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

export function client(config: Config, token?: string) {
  return createClient(config.SUPABASE_URL, config.SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: { headers: token ? { Authorization: "Bearer " + token } : {} },
  });
}

type Result<T> = {
  data: T | null;
  error: { message: string; code?: string } | null;
};
export function unwrap<T>(response: Result<T>): T {
  const { error, data } = response;
  if (error) {
    switch (error.code) {
      case "P0001":
        throw new ApiError(409, error.message);
      case "PGRST103":
        throw new ApiError(416, "Page outside the available range");
      case "PGRST116":
        throw new ApiError(404, "Record not found");
      case "42501":
        throw new ApiError(403, "Access denied");
      case "PGRST301":
        throw new ApiError(401, "Session expired");
      case "23503":
        throw new ApiError(400, "Related record does not exist");
      case "23514":
        throw new ApiError(400, "Invalid values or time range");
      case "23505":
      case "23P01":
        throw new ApiError(409, "Duplicate or overlapping record");
      default:
        throw new Error(
          "Supabase request failed (" +
            (error.code || "network or storage") +
            ")",
        );
    }
  }
  // Void RPCs return null on success.
  return data as T;
}

export const profileFields =
  "id,name,role,weekly_target_hours,avatar_url,notifications";
export const profile = z.object({
  id: z.uuid(),
  name: z.string(),
  role: z.enum(["admin", "manager", "employee"]),
  weekly_target_hours: z.coerce.number(),
  avatar_url: z.string().nullable(),
  notifications: z.boolean(),
});
declare module "fastify" {
  interface FastifyRequest {
    db: SupabaseClient;
    profile: z.infer<typeof profile>;
    tokenRole: unknown;
  }
}

export function authenticate(config: Config) {
  return async (request: FastifyRequest) => {
    const header = z
      .string()
      .regex(/^Bearer [^\s]+$/i)
      .safeParse(request.headers.authorization);
    if (!header.success) throw new ApiError(401, "Bearer token required");
    const token = header.data.slice(7);
    const db = client(config, token);
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user)
      throw new ApiError(
        error?.status && error.status >= 500 ? 503 : 401,
        "Could not verify session",
      );
    request.db = db;
    // Use only claims validated by Auth and compare to the live profile to honor demotions.
    const claims = JSON.parse(
      Buffer.from(token.split(".")[1], "base64url").toString(),
    );
    request.tokenRole = claims.app_metadata?.tempo_role;
    request.profile = profile.parse(
      unwrap(
        await db
          .from("profiles")
          .select(profileFields)
          .eq("id", data.user.id)
          .single(),
      ),
    );
  };
}

export async function requireManager(request: FastifyRequest) {
  if (
    request.profile.role === "employee" ||
    request.tokenRole !== request.profile.role
  )
    throw new ApiError(403, "Manager or administrator access required");
}
