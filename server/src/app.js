import { EventEmitter } from "node:events";
import fs from "node:fs";
import express from "express";
import cors from "cors";
import { HttpError } from "./errors.js";
import { originAllowed } from "./cors.js";
import authRoutes from "./routes/auth.js";
import householdRoutes from "./routes/households.js";
import invitationRoutes from "./routes/invitations.js";
import listRoutes from "./routes/lists.js";
import itemRoutes from "./routes/items.js";

export function createApp({ config, db }) {
  const app = express();
  app.locals.config = config;
  app.locals.db = db;
  app.locals.bus = new EventEmitter();

  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  app.use(
    cors({
      origin(origin, callback) {
        callback(null, originAllowed(origin, config));
      },
      methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
      maxAge: 86400,
    }),
  );

  app.use(express.json({ limit: "200kb" }));
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    if (req.path.startsWith("/api")) {
      res.setHeader("Cache-Control", "no-store");
    }
    next();
  });

  app.get("/api/health", (req, res) => {
    let database = "ok";
    try {
      db.prepare("SELECT 1").get();
    } catch {
      database = "error";
    }
    res.json({ ok: database === "ok", database, uptime: process.uptime() });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/households", householdRoutes);
  app.use("/api/invitations", invitationRoutes);
  app.use("/api", listRoutes);
  app.use("/api", itemRoutes);

  app.use("/api", (req, res) => {
    res.status(404).json({
      error: { code: "not_found", message: "Ressource introuvable." },
    });
  });

  if (config.serveFrontend && fs.existsSync(config.frontendDir)) {
    app.use(
      express.static(config.frontendDir, {
        index: "index.html",
        maxAge: 0,
      }),
    );
  }

  app.use((err, req, res, _next) => {
    if (err instanceof HttpError) {
      return res.status(err.status).json({
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      });
    }
    if (err?.type === "entity.parse.failed") {
      return res.status(400).json({
        error: { code: "bad_request", message: "Corps de requête JSON invalide." },
      });
    }
    if (err?.type === "entity.too.large") {
      return res.status(413).json({
        error: { code: "too_large", message: "Requête trop volumineuse." },
      });
    }
    console.error("[api] erreur inattendue:", err);
    res.status(500).json({
      error: { code: "internal", message: "Erreur interne du serveur." },
    });
  });

  return app;
}
