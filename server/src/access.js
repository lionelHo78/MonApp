import { forbidden, notFound } from "./errors.js";
import { nowIso, parseJson } from "./util.js";

export const ROLE_RANK = { member: 1, admin: 2, owner: 3 };

export function membershipFor(db, householdId, userId) {
  return db
    .prepare(
      `SELECT m.*, h.name AS household_name
       FROM memberships m
       JOIN households h ON h.id = m.household_id
       WHERE m.household_id = ? AND m.user_id = ?`,
    )
    .get(householdId, userId);
}

export function requireMembership(req, householdId, minRole = "member") {
  const membership = membershipFor(
    req.app.locals.db,
    householdId,
    req.user.id,
  );
  if (!membership) throw notFound("Foyer introuvable.");
  if (ROLE_RANK[membership.role] < ROLE_RANK[minRole]) {
    throw forbidden(
      minRole === "admin"
        ? "Cette action est réservée aux administrateurs du foyer."
        : "Action non autorisée.",
    );
  }
  return membership;
}

export function requireListAccess(db, listId, userId, minRole = "member") {
  const row = db
    .prepare(
      `SELECT l.*, m.role
       FROM lists l
       JOIN memberships m ON m.household_id = l.household_id
       WHERE l.id = ? AND m.user_id = ?`,
    )
    .get(listId, userId);
  if (!row) throw notFound("Liste introuvable.");
  if (ROLE_RANK[row.role] < ROLE_RANK[minRole]) {
    throw forbidden("Action non autorisée sur cette liste.");
  }
  return row;
}

export function requireItemAccess(db, itemId, userId, minRole = "member") {
  const item = db.prepare("SELECT * FROM items WHERE id = ?").get(itemId);
  if (!item) throw notFound("Article introuvable.");
  const list = requireListAccess(db, item.list_id, userId, minRole);
  return { item, list };
}

export function logActivity(db, entry) {
  db.prepare(
    `INSERT INTO activity (household_id, list_id, user_id, type, data, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    entry.householdId,
    entry.listId || null,
    entry.userId || null,
    entry.type,
    JSON.stringify(entry.data || {}),
    nowIso(),
  );
}

export function emitChange(req, change) {
  const bus = req.app.locals.bus;
  if (!bus) return;
  bus.emit("change", { at: nowIso(), ...change });
}

export function publicUser(row) {  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    createdAt: row.created_at,
  };
}

export function serializeItem(row) {
  return {
    id: row.id,
    listId: row.list_id,
    name: row.name,
    category: row.category,
    quantity: row.quantity,
    done: Boolean(row.done),
    doneBy: row.done_by,
    doneAt: row.done_at,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    position: row.position,
  };
}

export function serializeList(row) {
  return {
    id: row.id,
    householdId: row.household_id,
    name: row.name,
    store: row.store,
    status: row.status,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    archivedAt: row.archived_at,
    archivedBy: row.archived_by,
  };
}

export function serializeMember(row) {
  return {
    id: row.user_id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    joinedAt: row.created_at,
  };
}

export function serializeInvitation(row) {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    token: row.token,
    createdBy: row.created_by,
    creatorName: row.creator_name,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    acceptedAt: row.accepted_at,
  };
}

export function serializeActivity(row) {
  return {
    id: row.id,
    type: row.type,
    listId: row.list_id,
    listName: row.list_name,
    userId: row.user_id,
    userName: row.display_name,
    data: parseJson(row.data, {}),
    createdAt: row.created_at,
  };
}

export function householdSummaries(db, userId) {
  return db
    .prepare(
      `SELECT h.id, h.name, h.created_at, m.role,
              (SELECT COUNT(*) FROM memberships mm WHERE mm.household_id = h.id) AS member_count,
              (SELECT COUNT(*) FROM lists l WHERE l.household_id = h.id AND l.status = 'active') AS active_list_count
       FROM households h
       JOIN memberships m ON m.household_id = h.id
       WHERE m.user_id = ?
       ORDER BY h.created_at`,
    )
    .all(userId)
    .map((row) => ({
      id: row.id,
      name: row.name,
      role: row.role,
      createdAt: row.created_at,
      memberCount: row.member_count,
      activeListCount: row.active_list_count,
    }));
}
