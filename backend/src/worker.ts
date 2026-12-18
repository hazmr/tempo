import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { Expo } from "expo-server-sdk";
import { z } from "zod";
import { setTimeout as sleep } from "node:timers/promises";
import { unwrap } from "./supabase.js";

const config = z
  .object({
    SUPABASE_URL: z.url({ protocol: /^https?$/ }),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
    EXPO_ACCESS_TOKEN: z.string().optional(),
  })
  .parse(process.env);
const db = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const expo = new Expo({ accessToken: config.EXPO_ACCESS_TOKEN });
const reminders = z.array(
  z.object({ token: z.string(), title: z.string(), body: z.string() }),
);
async function deliver() {
  // Claim before sending so concurrent workers cannot send a second reminder.
  const rows = reminders.parse(unwrap(await db.rpc("claim_reminders")));
  const messages = rows
    .filter((row) => Expo.isExpoPushToken(row.token))
    .map(({ token, title, body }) => ({
      to: token,
      title,
      body,
      sound: "default" as const,
    }));
  for (const batch of expo.chunkPushNotifications(messages)) {
    const tickets = await expo.sendPushNotificationsAsync(batch);
    for (const [index, ticket] of tickets.entries()) {
      if (ticket.status === "error") {
        console.warn(
          JSON.stringify({
            event: "push_rejected",
            reason: ticket.details?.error,
          }),
        );
        if (ticket.details?.error === "DeviceNotRegistered") {
          unwrap(
            await db.from("devices").delete().eq("token", batch[index].to),
          );
        }
      }
    }
  }
}
for (;;) {
  try {
    await deliver();
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "delivery_failed",
        type: error instanceof Error ? error.name : "unknown",
      }),
    );
  }
  await sleep(60000);
}
