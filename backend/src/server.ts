import Fastify from "fastify";
import "dotenv/config";
import { createApp } from "./create-app.js";
import { environment } from "./config.js";

const config = environment.parse(process.env);
const app = createApp(config, Fastify({ logger: true }));
for (const signal of ["SIGTERM", "SIGINT"])
  process.once(signal, () => void app.close());
void app.listen({ port: config.PORT, host: config.HOST });
