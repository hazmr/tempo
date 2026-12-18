import { z } from "zod";

export const environment = z.object({
  SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  HOST: z.string().default("0.0.0.0"),
  CORS_ORIGINS: z
    .string()
    .default("http://localhost:5173,http://127.0.0.1:5173")
    .transform((value) =>
      value
        .split(",")
        .map((item) => z.url({ protocol: /^https?$/ }).parse(item.trim())),
    ),
  RESET_REDIRECT_URL: z
    .url({ protocol: /^https?$/ })
    .default("http://localhost:5173/reset-password"),
});
export type Config = z.infer<typeof environment>;
