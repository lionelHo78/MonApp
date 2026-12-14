import { Router } from "express";
import {
  conflict,
  forbidden,
  notFound,
  asyncHandler,
  badRequest,
} from "../errors.js";
import {
  ROLE_RANK,
  emitChange,
  householdSummaries,
  logActivity,
  membershipFor,
  requireMembership,
  serializeActivity,
  serializeInvitation,
  serializeMember,
} from "../access.js";
import { authRequired } from "../middleware/auth.js";
import { randomId, randomToken } from "../security.js";
import { email as parseEmail, role as parseRole, text } from "../validation.js";
import { addDays, limit, nowIso } from "../util.js";

const router = Router();

router.use(authRequired);

function invitationUrl(req, token) {
  const base =
    req.app.locals.config.publicAppUrl ||
    `${req.protocol}://${req.get("host")}`;
  return `${base.replace(/\/$/, "")}/#/invite/${token}`;
}

function membersFor(db, householdId) {
  return db
    .prepare(
      `SELECT m.user_id, m.role, m.created_at, u.email, u.display_name
       FROM memberships m
       JOIN users u ON u.id = m.user_id
       WHERE m.household_id = ?
       ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,
                u.display_name COLLATE NOCASE`,
    )
    .all(householdId)
    .map(serializeMember);
}

function invitationsFor(db, householdId) {
  return db
    .prepare(
      `SELECT i.*, u.display_name AS creator_name
       FROM invitations i
       JOIN users u ON u.id = i.created_by
       WHERE i.household_id = ?
       ORDER BY i.created_at DESC`,
    )
    .all(householdId)
    .map(serializeInvitation);
}

router.get("/", (req, res) => {
  res.json({
    households: householdSummaries(req.app.locals.db, req.user.id),
  });
});

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const name = text(req.body?.name, "nom du foyer", { min: 2, max: 80 });
    const now = nowIso();
    const id = randomId();

    const create = db.transaction(() => {
      db.prepare(
        `INSERT INTO households (id, name, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
      ).run(id, name, req.user.id, now, now);
      db.prepare(
        `INSERT INTO memberships (household_id, user_id, role, created_at)
         VALUES (?, ?, 'owner', ?)`,
      ).run(id, req.user.id, now);
      logActivity(db, {
        householdId: id,
        userId: req.user.id,
        type: "household.created",
        data: { name },
      });
    });
    create();

    const household = householdSummaries(db, req.user.id).find(
      (entry) => entry.id === id,
    );
    res.status(201).json({ household });
  }),
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const membership = requireMembership(req, req.params.id);
    const household = householdSummaries(db, req.user.id).find(
      (entry) => entry.id === membership.household_id,
    );
    res.json({
      household,
      members: membersFor(db, membership.household_id),
    });
  }),
);

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const membership = requireMembership(req, req.params.id, "admin");
    const name = text(req.body?.name, "nom du foyer", { min: 2, max: 80 });
    db.prepare(
      "UPDATE households SET name = ?, updated_at = ? WHERE id = ?",
    ).run(name, nowIso(), membership.household_id);
    logActivity(db, {
      householdId: membership.household_id,
      userId: req.user.id,
      type: "household.renamed",
      data: { name },
    });
    emitChange(req, {
      householdId: membership.household_id,
      type: "household.updated",
    });
    const household = householdSummaries(db, req.user.id).find(
      (entry) => entry.id === membership.household_id,
    );
    res.json({ household });
  }),
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const membership = requireMembership(req, req.params.id, "owner");
    db.prepare("DELETE FROM households WHERE id = ?").run(
      membership.household_id,
    );
    emitChange(req, {
      householdId: membership.household_id,
      type: "household.deleted",
    });
    res.status(204).end();
  }),
);

router.get(
  "/:id/members",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const membership = requireMembership(req, req.params.id);
    res.json({ members: membersFor(db, membership.household_id) });
  }),
);

router.patch(
  "/:id/members/:userId",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const membership = requireMembership(req, req.params.id);
    const target = membershipFor(
      db,
      membership.household_id,
      req.params.userId,
    );
    if (!target) throw notFound("Membre introuvable.");
    if (target.role === "owner") {
      throw forbidden("Le rôle du propriétaire ne peut pas être modifié.");
    }
    if (target.user_id === req.user.id) {
      throw badRequest("Vous ne pouvez pas modifier votre propre rôle.");
    }
    const nextRole = parseRole(req.body?.role);
    if (membership.role !== "owner") {
      if (target.role === "admin" || nextRole === "admin") {
        throw forbidden(
          "Seul le propriétaire peut nommer ou retirer un administrateur.",
        );
      }
    }
    db.prepare(
      "UPDATE memberships SET role = ? WHERE household_id = ? AND user_id = ?",
    ).run(nextRole, membership.household_id, target.user_id);
    logActivity(db, {
      householdId: membership.household_id,
      userId: req.user.id,
      type: "member.role_changed",
      data: { target: target.user_id, role: nextRole },
    });
    emitChange(req, {
      householdId: membership.household_id,
      type: "members.updated",
    });
    res.json({ members: membersFor(db, membership.household_id) });
  }),
);

router.delete(
  "/:id/members/:userId",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const membership = requireMembership(req, req.params.id);
    const target = membershipFor(
      db,
      membership.household_id,
      req.params.userId,
    );
    if (!target) throw notFound("Membre introuvable.");
    if (target.role === "owner") {
      throw conflict(
        "Le propriétaire ne peut pas quitter le foyer. Supprimez le foyer ou transférez la propriété.",
      );
    }
    const selfLeaving = target.user_id === req.user.id;
    if (!selfLeaving) {
      if (ROLE_RANK[membership.role] < ROLE_RANK.admin) {
        throw forbidden("Action réservée aux administrateurs.");
      }
      if (
        membership.role === "admin" &&
        target.role === "admin"
      ) {
        throw forbidden("Un administrateur ne peut pas retirer un autre administrateur.");
      }
    }
    db.prepare(
      "DELETE FROM memberships WHERE household_id = ? AND user_id = ?",
    ).run(membership.household_id, target.user_id);
    logActivity(db, {
      householdId: membership.household_id,
      userId: req.user.id,
      type: selfLeaving ? "member.left" : "member.removed",
      data: {
        target: target.user_id,
        targetName: target.display_name,
      },
    });
    emitChange(req, {
      householdId: membership.household_id,
      type: "members.updated",
    });
    res.json({ members: membersFor(db, membership.household_id) });
  }),
);

router.get(
  "/:id/invitations",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const membership = requireMembership(req, req.params.id, "admin");
    res.json({
      invitations: invitationsFor(db, membership.household_id),
    });
  }),
);

router.post(
  "/:id/invitations",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const membership = requireMembership(req, req.params.id, "admin");
    const body = req.body || {};
    const targetEmail = body.email ? parseEmail(body.email) : null;
    const inviteRole = parseRole(body.role || "member");
    const now = new Date();
    const invitation = {
      id: randomId(),
      household_id: membership.household_id,
      email: targetEmail,
      role: inviteRole,
      token: randomToken(24),
      created_by: req.user.id,
      created_at: now.toISOString(),
      expires_at: addDays(
        now,
        req.app.locals.config.invitationTtlDays,
      ).toISOString(),
    };
    if (targetEmail) {
      const existingMember = db
        .prepare(
          `SELECT 1 FROM memberships m JOIN users u ON u.id = m.user_id
           WHERE m.household_id = ? AND u.email = ? COLLATE NOCASE`,
        )
        .get(invitation.household_id, targetEmail);
      if (existingMember) {
        throw conflict("Cette personne fait déjà partie du foyer.");
      }
    }
    db.prepare(
      `INSERT INTO invitations (id, household_id, email, role, token, created_by, created_at, expires_at)
       VALUES (@id, @household_id, @email, @role, @token, @created_by, @created_at, @expires_at)`,
    ).run(invitation);
    logActivity(db, {
      householdId: invitation.household_id,
      userId: req.user.id,
      type: "invitation.created",
      data: { email: targetEmail, role: inviteRole },
    });
    res.status(201).json({
      invitation: {
        ...invitation,
        creatorName: req.user.display_name,
      },
      url: invitationUrl(req, invitation.token),
      token: invitation.token,
    });
  }),
);

router.delete(
  "/:id/invitations/:invitationId",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const membership = requireMembership(req, req.params.id, "admin");
    const result = db
      .prepare(
        "DELETE FROM invitations WHERE id = ? AND household_id = ?",
      )
      .run(req.params.invitationId, membership.household_id);
    if (!result.changes) throw notFound("Invitation introuvable.");
    res.status(204).end();
  }),
);

router.get("/:id/activity", (req, res) => {
  const db = req.app.locals.db;
  const membership = requireMembership(req, req.params.id);
  const rows = db
    .prepare(
      `SELECT a.*, u.display_name, l.name AS list_name
       FROM activity a
       LEFT JOIN users u ON u.id = a.user_id
       LEFT JOIN lists l ON l.id = a.list_id
       WHERE a.household_id = ?
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT ?`,
    )
    .all(membership.household_id, limit(req.query.limit, 100));
  res.json({ activity: rows.map(serializeActivity) });
});

router.get("/:id/stats", (req, res) => {
  const db = req.app.locals.db;
  const membership = requireMembership(req, req.params.id);
  const householdId = membership.household_id;

  const now = new Date();
  const since30 = new Date(now.getTime() - 30 * 86400000).toISOString();
  const sinceYear = new Date(now.getTime() - 365 * 86400000).toISOString();

  const lists = db
    .prepare(
      `SELECT
         SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
         SUM(CASE WHEN status = 'archived' THEN 1 ELSE 0 END) AS archived
       FROM lists WHERE household_id = ?`,
    )
    .get(householdId);

  const items = db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN i.done = 1 THEN 1 ELSE 0 END) AS done
       FROM items i JOIN lists l ON l.id = i.list_id
       WHERE l.household_id = ?`,
    )
    .get(householdId);

  const purchases = db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN purchased_at >= ? THEN 1 ELSE 0 END) AS last30
       FROM purchases WHERE household_id = ?`,
    )
    .get(since30, householdId);

  const topItems = db
    .prepare(
      `SELECT item_name AS name, COUNT(*) AS count, MAX(purchased_at) AS lastPurchased
       FROM purchases
       WHERE household_id = ?
       GROUP BY LOWER(item_name)
       ORDER BY count DESC, lastPurchased DESC
       LIMIT 10`,
    )
    .all(householdId);

  const monthly = db
    .prepare(
      `SELECT strftime('%Y-%m', purchased_at) AS month, COUNT(*) AS count
       FROM purchases
       WHERE household_id = ? AND purchased_at >= ?
       GROUP BY month
       ORDER BY month`,
    )
    .all(sinceYear, householdId);

  const members = db
    .prepare("SELECT COUNT(*) AS count FROM memberships WHERE household_id = ?")
    .get(householdId);

  res.json({
    stats: {
      activeLists: lists.active || 0,
      archivedLists: lists.archived || 0,
      totalItems: items.total || 0,
      doneItems: items.done || 0,
      purchasesTotal: purchases.total || 0,
      purchasesLast30Days: purchases.last30 || 0,
      members: members.count || 0,
      topItems,
      monthly,
    },
  });
});

export default router;
