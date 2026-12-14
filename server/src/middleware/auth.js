import { tooManyRequests, unauthorized } from "../errors.js";
import { verifyToken } from "../security.js";

export function authRequired(req, _res, next) {
  const header = req.get("authorization") || "";
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) {
    return next(unauthorized());
  }
  const payload = verifyToken(token, req.app.locals.config.jwtSecret);
  if (!payload?.sub) {
    return next(
      unauthorized("Session expirée, veuillez vous reconnecter."),
    );
  }
  const user = req.app.locals.db
    .prepare("SELECT * FROM users WHERE id = ?")
    .get(payload.sub);
  if (!user) return next(unauthorized());
  req.user = user;
  next();
}

export function rateLimit({ windowMs = 15 * 60 * 1000, max = 10, message }) {
  const hits = new Map();
  const cleanup = () => {
    const cutoff = Date.now() - windowMs;
    for (const [key, entry] of hits) {
      if (entry.start < cutoff) hits.delete(key);
    }
  };
  return (req, _res, next) => {
    if (hits.size > 5000) cleanup();
    const key = `${req.ip}|${req.baseUrl}${req.path}`;
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.start < now - windowMs) {
      hits.set(key, { start: now, count: 1 });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      return next(
        tooManyRequests(
          message || "Trop de tentatives, réessayez plus tard.",
        ),
      );
    }
    next();
  };
}
