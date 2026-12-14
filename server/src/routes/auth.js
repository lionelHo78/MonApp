import { Router } from "express";
import {
  conflict,
  unauthorized,
  asyncHandler,
  badRequest,
} from "../errors.js";
import { householdSummaries, publicUser } from "../access.js";
import { authRequired, rateLimit } from "../middleware/auth.js";
import {
  hashPassword,
  randomId,
  signToken,
  verifyPassword,
} from "../security.js";
import { email, password, text } from "../validation.js";
import { nowIso } from "../util.js";

const router = Router();

let dummyHashPromise;
function dummyHash() {
  dummyHashPromise ||= hashPassword("mot-de-passe-factice-pour-timing");
  return dummyHashPromise;
}

function issueToken(req, user) {
  const { jwtSecret, tokenTtlSeconds } = req.app.locals.config;
  return signToken({ sub: user.id, email: user.email }, jwtSecret, tokenTtlSeconds);
}

function authPayload(req, user) {
  const db = req.app.locals.db;
  return {
    token: issueToken(req, user),
    user: publicUser(user),
    households: householdSummaries(db, user.id),
  };
}

router.post(
  "/register",
  rateLimit({ max: 10 }),
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const body = req.body || {};
    const displayName = text(body.displayName, "nom", { min: 2, max: 60 });
    const address = email(body.email);
    const secret = password(body.password);

    const existing = db
      .prepare("SELECT id FROM users WHERE email = ? COLLATE NOCASE")
      .get(address);
    if (existing) {
      throw conflict("Un compte existe déjà avec cette adresse e-mail.");
    }

    const now = nowIso();
    const user = {
      id: randomId(),
      email: address,
      display_name: displayName,
      password_hash: await hashPassword(secret),
      created_at: now,
      updated_at: now,
    };
    db.prepare(
      `INSERT INTO users (id, email, display_name, password_hash, created_at, updated_at)
       VALUES (@id, @email, @display_name, @password_hash, @created_at, @updated_at)`,
    ).run(user);

    res.status(201).json(authPayload(req, user));
  }),
);

router.post(
  "/login",
  rateLimit({ max: 15 }),
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const body = req.body || {};
    const address =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const secret = typeof body.password === "string" ? body.password : "";
    if (!address || !secret) {
      throw badRequest("E-mail et mot de passe sont obligatoires.");
    }

    const user = db
      .prepare("SELECT * FROM users WHERE email = ? COLLATE NOCASE")
      .get(address);

    if (!user) {
      await verifyPassword(secret, await dummyHash());
      throw unauthorized("E-mail ou mot de passe incorrect.");
    }
    const valid = await verifyPassword(secret, user.password_hash);
    if (!valid) {
      throw unauthorized("E-mail ou mot de passe incorrect.");
    }

    res.json(authPayload(req, user));
  }),
);

router.get("/me", authRequired, (req, res) => {
  res.json({
    user: publicUser(req.user),
    households: householdSummaries(req.app.locals.db, req.user.id),
  });
});

router.patch(
  "/me",
  authRequired,
  asyncHandler(async (req, res) => {
    const displayName = text(req.body?.displayName, "nom", { min: 2, max: 60 });
    req.app.locals.db
      .prepare("UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?")
      .run(displayName, nowIso(), req.user.id);
    const user = req.app.locals.db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(req.user.id);
    res.json({ user: publicUser(user) });
  }),
);

router.post(
  "/me/password",
  authRequired,
  rateLimit({ max: 10 }),
  asyncHandler(async (req, res) => {
    const current = req.body?.currentPassword;
    const next = password(req.body?.newPassword);
    const valid = await verifyPassword(current, req.user.password_hash);
    if (!valid) throw unauthorized("Mot de passe actuel incorrect.");
    req.app.locals.db
      .prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?")
      .run(await hashPassword(next), nowIso(), req.user.id);
    res.json({ ok: true });
  }),
);

export default router;
