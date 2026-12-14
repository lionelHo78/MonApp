import http from "node:http";
import { loadConfig } from "./config.js";
import { createDatabase } from "./db.js";
import { createApp } from "./app.js";
import { attachRealtime } from "./realtime.js";

let config;
try {
  config = loadConfig();
} catch (error) {
  console.error(`[config] ${error.message}`);
  process.exit(1);
}

const db = createDatabase(config);
const app = createApp({ config, db });
const server = http.createServer(app);
const realtime = attachRealtime({
  server,
  db,
  config,
  bus: app.locals.bus,
});

server.listen(config.port, config.host, () => {
  console.log(
    `[api] à l'écoute sur http://${config.host}:${config.port} (${config.production ? "production" : "développement"})`,
  );
  console.log(`[api] base de données : ${config.databaseFile}`);
  if (config.serveFrontend) {
    console.log(`[api] frontend servi depuis : ${config.frontendDir}`);
  }
  if (!config.production) {
    console.log(
      "[api] CORS : " +
        config.corsOrigins.join(", ") +
        " (+ localhost en développement)",
    );
  }
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[api] arrêt (${signal})…`);
  realtime.close();
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
