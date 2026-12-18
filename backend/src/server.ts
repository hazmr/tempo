import "dotenv/config";
import { createApp } from "./app.js";
import { environment } from "./config.js";

const config = environment.parse(process.env);
const app = createApp(config);
for (const signal of ["SIGTERM", "SIGINT"])
  process.once(signal, () => void app.close());
await app.listen({ port: config.PORT, host: config.HOST });
