import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ApiError, client, profileFields, unwrap } from "./supabase.js";
import type { Config } from "./config.js";
import { Expo } from "expo-server-sdk";
import { randomUUID } from "node:crypto";

const credentials = z.strictObject({
  email: z.email(),
  password: z.string().min(1).max(1024),
});
const registration = credentials.extend({
  name: z.string().trim().min(1).max(100),
  password: z.string().min(8).max(1024),
});
const recovery = credentials.pick({ email: true });
const device = z.strictObject({
  token: z
    .string()
    .max(256)
    .refine((value) => Expo.isExpoPushToken(value), "Invalid Expo token"),
});
const avatar = z.strictObject({ base64: z.base64().max(4194304) });

export function authRoutes(app: FastifyInstance, config: Config) {
  app.post("/auth/register", async (req, reply) => {
    const { email, password, name } = registration.parse(req.body);
    const { error } = await client(config).auth.signUp({
      email,
      password,
      options: { data: { name } },
    });
    if (error) throw new ApiError(error.status ?? 400, error.message);
    reply.code(201);
    return {
      message: "Check your inbox if confirmation is required, then sign in.",
    };
  });
  app.post("/auth/login", async (req, reply) => {
    const { data, error } = await client(config).auth.signInWithPassword(
      credentials.parse(req.body),
    );
    if (error || !data.session)
      throw new ApiError(
        error?.status === 429 ? 429 : 401,
        error?.message ?? "Sign in failed",
      );
    reply.header("Cache-Control", "no-store");
    return data.session;
  });
  app.post("/auth/forgot-password", async (req) => {
    const { email } = recovery.parse(req.body);
    const { error } = await client(config).auth.resetPasswordForEmail(email, {
      redirectTo: config.RESET_REDIRECT_URL,
    });
    if (error) throw new ApiError(error.status ?? 400, error.message);
    return {
      message: "If the account exists, check your inbox for a reset link.",
    };
  });
}

export function profileRoutes(app: FastifyInstance) {
  app.get("/auth/me", async (req) => req.profile);
  app.patch("/auth/me", async (req) => {
    const body = z.strictObject({ notifications: z.boolean() }).parse(req.body);
    return unwrap(
      await req.db
        .from("profiles")
        .update(body)
        .eq("id", req.profile.id)
        .select(profileFields)
        .single(),
    );
  });
  app.post("/devices", async (req) => {
    const { token } = device.parse(req.body);
    unwrap(
      await req.db
        .from("devices")
        .upsert({ token, user_id: req.profile.id }, { onConflict: "token" }),
    );
    return { message: "Device registered" };
  });
  app.delete("/devices", async (req) => {
    const { token } = device.parse(req.body);
    unwrap(
      await req.db
        .from("devices")
        .delete()
        .eq("user_id", req.profile.id)
        .eq("token", token),
    );
    return { message: "Device removed" };
  });
  app.post("/avatar", { bodyLimit: 4300000 }, async (req) => {
    const content = Buffer.from(avatar.parse(req.body).base64, "base64");
    if (
      content.length < 3 ||
      content.length > 3145728 ||
      content.readUIntBE(0, 3) !== 0xffd8ff
    )
      throw new ApiError(400, "Upload a JPEG of at most 3 MiB");
    const bucket = req.db.storage.from("avatars");
    const path = req.profile.id + "/" + randomUUID() + ".jpg";
    unwrap(await bucket.upload(path, content, { contentType: "image/jpeg" }));
    const avatar_url = bucket.getPublicUrl(path).data.publicUrl;
    return unwrap(
      await req.db
        .from("profiles")
        .update({ avatar_url })
        .eq("id", req.profile.id)
        .select(profileFields)
        .single(),
    );
  });
}
