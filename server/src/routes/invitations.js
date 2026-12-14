import { Router } from "express";
import {
  conflict,
  forbidden,
  notFound,
  asyncHandler,
} from "../errors.js";
import {
  emitChange,
  householdSummaries,
  logActivity,
} from "../access.js";
import { authRequired } from "../middleware/auth.js";
import { nowIso } from "../util.js";

const router = Router();

function findInvitation(db, token) {
  return db
    .prepare(
      `SELECT i.*, h.name AS household_name, u.display_name AS creator_name
       FROM invitations i
       JOIN households h ON h.id = i.household_id
       JOIN users u ON u.id = i.created_by
       WHERE i.token = ?`,
    )
    .get(token);
}

router.get("/:token", (req, res) => {
  const invitation = findInvitation(req.app.locals.db, req.params.token);
  if (!invitation) throw notFound("Invitation introuvable.");
  const expired = new Date(invitation.expires_at).getTime() < Date.now();
  res.json({
    invitation: {
      householdName: invitation.household_name,
      role: invitation.role,
      email: invitation.email,
      inviterName: invitation.creator_name,
      expiresAt: invitation.expires_at,
      accepted: Boolean(invitation.accepted_at),
      expired,
      valid: !invitation.accepted_at && !expired,
    },
  });
});

router.post(
  "/:token/accept",
  authRequired,
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const invitation = findInvitation(db, req.params.token);
    if (!invitation) throw notFound("Invitation introuvable.");
    if (invitation.accepted_at) {
      throw conflict("Cette invitation a déjà été utilisée.");
    }
    if (new Date(invitation.expires_at).getTime() < Date.now()) {
      throw conflict("Cette invitation a expiré.");
    }
    if (
      invitation.email &&
      invitation.email.toLowerCase() !== req.user.email.toLowerCase()
    ) {
      throw forbidden(
        `Cette invitation est réservée à l'adresse ${invitation.email}.`,
      );
    }

    const existing = db
      .prepare(
        "SELECT 1 FROM memberships WHERE household_id = ? AND user_id = ?",
      )
      .get(invitation.household_id, req.user.id);

    const accept = db.transaction(() => {
      if (!existing) {
        db.prepare(
          `INSERT INTO memberships (household_id, user_id, role, created_at)
           VALUES (?, ?, ?, ?)`,
        ).run(
          invitation.household_id,
          req.user.id,
          invitation.role,
          nowIso(),
        );
      }
      db.prepare(
        `UPDATE invitations SET accepted_at = ?, accepted_by = ?
         WHERE id = ?`,
      ).run(nowIso(), req.user.id, invitation.id);
      logActivity(db, {
        householdId: invitation.household_id,
        userId: req.user.id,
        type: "member.joined",
        data: { role: invitation.role },
      });
    });
    accept();

    emitChange(req, {
      householdId: invitation.household_id,
      type: "members.updated",
    });

    const household = householdSummaries(db, req.user.id).find(
      (entry) => entry.id === invitation.household_id,
    );
    res.json({
      household,
      alreadyMember: Boolean(existing),
    });
  }),
);

export default router;
