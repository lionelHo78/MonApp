import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const DEFAULT_ORIGINS = [
  "http://localhost:3000",
  "http://localhost:4173",
  "http://localhost:5173",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:4173",
  "http://127.0.0.1:5173",
  "https://lionelho78.github.io",
];

function readOrCreateSecret(dataDir) {
  const file = path.join(dataDir, ".jwt-secret");
  if (fs.existsSync(file)) {
    const value = fs.readFileSync(file, "utf8").trim();
    if (value) return value;
  }
  const value = crypto.randomBytes(48).toString("hex");
  fs.writeFileSync(file, value, { mode: 0o600 });
  return value;
}

/**
 * Charge la configuration depuis l'environnement.
 * Les valeurs par défaut permettent un démarrage immédiat en développement.
 */
export function loadConfig(env = process.env) {
  const dataDir = path.resolve(env.DATA_DIR || path.join(process.cwd(), "data"));
  fs.mkdirSync(dataDir, { recursive: true });

  const production = env.NODE_ENV === "production";
  let jwtSecret = env.JWT_SECRET?.trim();
  if (!jwtSecret) {
    if (production) {
      throw new Error(
        "JWT_SECRET est obligatoire en production (NODE_ENV=production).",
      );
    }
    jwtSecret = readOrCreateSecret(dataDir);
  }

  const origins = (env.CORS_ORIGINS || DEFAULT_ORIGINS.join(","))
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  return {
    production,
    dataDir,
    databaseFile: path.join(dataDir, "app.sqlite"),
    frontendDir: path.resolve(
      env.FRONTEND_DIR || path.join(process.cwd(), "..", "apps", "liste-courses"),
    ),
    jwtSecret,
    tokenTtlSeconds: Number(env.TOKEN_TTL_SECONDS || 60 * 60 * 24 * 30),
    port: Number(env.PORT || 3000),
    host: env.HOST || "0.0.0.0",
    corsOrigins: origins,
    publicAppUrl:
      env.PUBLIC_APP_URL ||
      "https://lionelho78.github.io/mesApplications/liste-courses",
    serveFrontend: env.SERVE_FRONTEND !== "false",
    invitationTtlDays: Number(env.INVITATION_TTL_DAYS || 7),
  };
}
