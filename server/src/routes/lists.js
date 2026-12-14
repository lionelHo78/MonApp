import { Router } from "express";
import {
  forbidden,
  conflict,
  notFound,
  asyncHandler,
} from "../errors.js";
import {
  emitChange,
  logActivity,
  requireListAccess,
  requireMembership,
  serializeItem,
  serializeList,
} from "../access.js";
import { randomId } from "../security.js";
import { optionalText, text } from "../validation.js";
import { nowIso } from "../util.js";
import { authRequired } from "../middleware/auth.js";

const router = Router();

router.use(authRequired);

function listSummaryQuery(status) {
  return `SELECT l.*,
            (SELECT COUNT(*) FROM items i WHERE i.list_id = l.id) AS item_count,
            (SELECT COUNT(*) FROM items i WHERE i.list_id = l.id AND i.done = 1) AS done_count
          FROM lists l
          WHERE l.household_id = ? ${status ? "AND l.status = ?" : ""}
          ORDER BY CASE l.status WHEN 'active' THEN 0 ELSE 1 END, l.updated_at DESC`;
}

function summarize(row) {
  return {
    ...serializeList(row),
    itemCount: row.item_count ?? 0,
    doneCount: row.done_count ?? 0,
  };
}

function listWithItems(db, listId, userId, minRole = "member") {
  const list = requireListAccess(db, listId, userId, minRole);
  const items = db
    .prepare(
      "SELECT * FROM items WHERE list_id = ? ORDER BY position, created_at",
    )
    .all(listId)
    .map(serializeItem);
  return { list: serializeList(list), items, role: list.role };
}

router.get(
  "/households/:householdId/lists",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const membership = requireMembership(req, req.params.householdId);
    const status =
      req.query.status === "active" || req.query.status === "archived"
        ? req.query.status
        : null;
    const rows = status
      ? db
          .prepare(listSummaryQuery("active"))
          .all(membership.household_id, status)
      : db.prepare(listSummaryQuery(null)).all(membership.household_id);
    res.json({ lists: rows.map(summarize) });
  }),
);

router.post(
  "/households/:householdId/lists",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const membership = requireMembership(req, req.params.householdId);
    const body = req.body || {};
    const name = text(body.name, "nom de la liste", { min: 1, max: 80 });
    const store = optionalText(body.store, "magasin", { max: 80 });
    const now = nowIso();
    const id =
      typeof body.id === "string" && body.id.length <= 64
        ? body.id
        : randomId();

    const existing = db.prepare("SELECT * FROM lists WHERE id = ?").get(id);
    if (existing) {
      if (existing.household_id === membership.household_id) {
        return res.json({ list: serializeList(existing) });
      }
      throw conflict("Un identifiant de liste est déjà utilisé.");
    }

    db.prepare(
      `INSERT INTO lists (id, household_id, name, store, status, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'active', ?, ?, ?)`,
    ).run(
      id,
      membership.household_id,
      name,
      store,
      req.user.id,
      now,
      now,
    );
    logActivity(db, {
      householdId: membership.household_id,
      listId: id,
      userId: req.user.id,
      type: "list.created",
      data: { name },
    });
    emitChange(req, {
      householdId: membership.household_id,
      listId: id,
      type: "list.created",
    });
    const list = db.prepare("SELECT * FROM lists WHERE id = ?").get(id);
    res.status(201).json({ list: serializeList(list) });
  }),
);

router.get(
  "/lists/:listId",
  asyncHandler(async (req, res) => {
    res.json(
      listWithItems(req.app.locals.db, req.params.listId, req.user.id),
    );
  }),
);

router.patch(
  "/lists/:listId",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const body = req.body || {};
    const access = listWithItems(db, req.params.listId, req.user.id);
    const name =
      body.name === undefined
        ? access.list.name
        : text(body.name, "nom de la liste", { min: 1, max: 80 });
    const store =
      body.store === undefined
        ? access.list.store
        : optionalText(body.store, "magasin", { max: 80 });
    db.prepare(
      "UPDATE lists SET name = ?, store = ?, updated_at = ? WHERE id = ?",
    ).run(name, store, nowIso(), access.list.id);
    logActivity(db, {
      householdId: access.list.householdId,
      listId: access.list.id,
      userId: req.user.id,
      type: "list.renamed",
      data: { name },
    });
    emitChange(req, {
      householdId: access.list.householdId,
      listId: access.list.id,
      type: "list.updated",
    });
    res.json(
      listWithItems(db, access.list.id, req.user.id).list,
    );
  }),
);

router.post(
  "/lists/:listId/archive",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const access = listWithItems(db, req.params.listId, req.user.id);
    if (access.list.status === "archived") {
      return res.json({ list: access.list });
    }
    const now = nowIso();
    db.prepare(
      `UPDATE lists SET status = 'archived', archived_at = ?, archived_by = ?, updated_at = ?
       WHERE id = ?`,
    ).run(now, req.user.id, now, access.list.id);
    logActivity(db, {
      householdId: access.list.householdId,
      listId: access.list.id,
      userId: req.user.id,
      type: "list.archived",
      data: {
        name: access.list.name,
        total: access.items.length,
        done: access.items.filter((item) => item.done).length,
      },
    });
    emitChange(req, {
      householdId: access.list.householdId,
      listId: access.list.id,
      type: "list.archived",
    });
    res.json({
      list: serializeList(
        db.prepare("SELECT * FROM lists WHERE id = ?").get(access.list.id),
      ),
    });
  }),
);

router.post(
  "/lists/:listId/reopen",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const access = listWithItems(db, req.params.listId, req.user.id);
    db.prepare(
      `UPDATE lists SET status = 'active', archived_at = NULL, archived_by = NULL, updated_at = ?
       WHERE id = ?`,
    ).run(nowIso(), access.list.id);
    logActivity(db, {
      householdId: access.list.householdId,
      listId: access.list.id,
      userId: req.user.id,
      type: "list.reopened",
      data: { name: access.list.name },
    });
    emitChange(req, {
      householdId: access.list.householdId,
      listId: access.list.id,
      type: "list.reopened",
    });
    const list = db.prepare("SELECT * FROM lists WHERE id = ?").get(access.list.id);
    res.json({ list: serializeList(list) });
  }),
);

router.post(
  "/lists/:listId/duplicate",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const access = listWithItems(db, req.params.listId, req.user.id);
    const requestedName = optionalText(
      req.body?.name,
      "nom de la liste",
      { max: 80 },
    );
    const name = (
      requestedName || `${access.list.name} (copie)`
    ).slice(0, 80);
    const now = nowIso();
    const newId = randomId();

    const duplicate = db.transaction(() => {
      db.prepare(
        `INSERT INTO lists (id, household_id, name, store, status, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'active', ?, ?, ?)`,
      ).run(
        newId,
        access.list.householdId,
        name,
        access.list.store || "",
        req.user.id,
        now,
        now,
      );
      const insert = db.prepare(
        `INSERT INTO items (id, list_id, name, category, quantity, done, created_by, created_at, updated_at, position)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
      );
      access.items.forEach((item, index) => {
        insert.run(
          randomId(),
          newId,
          item.name,
          item.category,
          item.quantity,
          req.user.id,
          now,
          now,
          index,
        );
      });
      logActivity(db, {
        householdId: access.list.householdId,
        listId: newId,
        userId: req.user.id,
        type: "list.duplicated",
        data: { name, source: access.list.name },
      });
    });
    duplicate();

    emitChange(req, {
      householdId: access.list.householdId,
      listId: newId,
      type: "list.duplicated",
    });
    const list = db.prepare("SELECT * FROM lists WHERE id = ?").get(newId);
    res.status(201).json({ list: serializeList(list) });
  }),
);

router.delete(
  "/lists/:listId",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const access = listWithItems(db, req.params.listId, req.user.id);
    if (access.role === "member" && access.list.createdBy !== req.user.id) {
      throw forbidden(
        "Seul le créateur de la liste ou un administrateur peut la supprimer.",
      );
    }
    db.prepare("DELETE FROM lists WHERE id = ?").run(access.list.id);
    logActivity(db, {
      householdId: access.list.householdId,
      listId: null,
      userId: req.user.id,
      type: "list.deleted",
      data: { name: access.list.name },
    });
    emitChange(req, {
      householdId: access.list.householdId,
      type: "list.deleted",
    });
    res.json({ ok: true });
  }),
);

router.post(
  "/lists/:listId/clear-done",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const access = listWithItems(db, req.params.listId, req.user.id);
    const result = db
      .prepare("DELETE FROM items WHERE list_id = ? AND done = 1")
      .run(access.list.id);
    db.prepare("UPDATE lists SET updated_at = ? WHERE id = ?").run(
      nowIso(),
      access.list.id,
    );
    if (result.changes > 0) {
      logActivity(db, {
        householdId: access.list.householdId,
        listId: access.list.id,
        userId: req.user.id,
        type: "items.cleared",
        data: { count: result.changes, name: access.list.name },
      });
      emitChange(req, {
        householdId: access.list.householdId,
        listId: access.list.id,
        type: "items.cleared",
      });
    }
    res.json({ deleted: result.changes });
  }),
);

export default router;
