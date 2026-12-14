import { Router } from "express";
import {
  conflict,
  badRequest,
  asyncHandler,
} from "../errors.js";
import {
  emitChange,
  logActivity,
  requireItemAccess,
  requireListAccess,
  serializeItem,
} from "../access.js";
import { normalizeCategory } from "../categories.js";
import { randomId } from "../security.js";
import { boolean, optionalText, text } from "../validation.js";
import { nowIso } from "../util.js";
import { authRequired } from "../middleware/auth.js";

const router = Router();

router.use(authRequired);

function touchList(db, listId) {
  db.prepare("UPDATE lists SET updated_at = ? WHERE id = ?").run(
    nowIso(),
    listId,
  );
}

router.get(
  "/lists/:listId/items",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const list = requireListAccess(db, req.params.listId, req.user.id);
    const items = db
      .prepare(
        "SELECT * FROM items WHERE list_id = ? ORDER BY position, created_at",
      )
      .all(list.id)
      .map(serializeItem);
    res.json({ items });
  }),
);

router.post(
  "/lists/:listId/items",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const list = requireListAccess(db, req.params.listId, req.user.id);
    if (list.status === "archived") {
      throw conflict("Cette liste est archivée. Rouvrez-la pour la modifier.");
    }
    const body = req.body || {};
    const name = text(body.name, "nom de l'article", { min: 1, max: 120 });
    const category = normalizeCategory(body.category);
    const quantity = optionalText(body.quantity, "quantité", { max: 40 });
    const id =
      typeof body.id === "string" && body.id.length <= 64
        ? body.id
        : randomId();

    const existing = db.prepare("SELECT * FROM items WHERE id = ?").get(id);
    if (existing) {
      if (existing.list_id === list.id) {
        return res.json({ item: serializeItem(existing) });
      }
      throw conflict("Un identifiant d'article est déjà utilisé.");
    }

    const now = nowIso();
    const next = db
      .prepare(
        "SELECT COALESCE(MAX(position), -1) + 1 AS position FROM items WHERE list_id = ?",
      )
      .get(list.id).position;

    db.prepare(
      `INSERT INTO items (id, list_id, name, category, quantity, done, created_by, created_at, updated_at, position)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
    ).run(id, list.id, name, category, quantity, req.user.id, now, now, next);
    touchList(db, list.id);
    logActivity(db, {
      householdId: list.household_id,
      listId: list.id,
      userId: req.user.id,
      type: "item.added",
      data: { name },
    });
    emitChange(req, {
      householdId: list.household_id,
      listId: list.id,
      type: "item.created",
    });
    const item = db.prepare("SELECT * FROM items WHERE id = ?").get(id);
    res.status(201).json({ item: serializeItem(item) });
  }),
);

router.patch(
  "/items/:itemId",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const { item, list } = requireItemAccess(
      db,
      req.params.itemId,
      req.user.id,
    );
    if (list.status === "archived") {
      throw conflict("Cette liste est archivée. Rouvrez-la pour la modifier.");
    }

    const body = req.body || {};
    const name =
      body.name === undefined
        ? item.name
        : text(body.name, "nom de l'article", { min: 1, max: 120 });
    const category =
      body.category === undefined
        ? item.category
        : normalizeCategory(body.category);
    const quantity =
      body.quantity === undefined
        ? item.quantity
        : optionalText(body.quantity, "quantité", { max: 40 });
    const done =
      body.done === undefined ? Boolean(item.done) : boolean(body.done, "done");

    const now = nowIso();
    const becameDone = done && !item.done;
    const becameTodo = !done && item.done;

    const update = db.transaction(() => {
      db.prepare(
        `UPDATE items
         SET name = ?, category = ?, quantity = ?, done = ?, done_by = ?, done_at = ?, updated_at = ?
         WHERE id = ?`,
      ).run(
        name,
        category,
        quantity,
        done ? 1 : 0,
        done ? (becameDone ? req.user.id : item.done_by) : null,
        done ? (becameDone ? now : item.done_at) : null,
        now,
        item.id,
      );

      if (becameDone) {
        db.prepare(
          `INSERT INTO purchases (household_id, list_id, item_id, item_name, category, quantity, purchased_by, purchased_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          list.household_id,
          list.id,
          item.id,
          name,
          category,
          quantity,
          req.user.id,
          now,
        );
      } else if (becameTodo) {
        db.prepare("DELETE FROM purchases WHERE item_id = ?").run(item.id);
      }
      touchList(db, list.id);
    });
    update();

    if (becameDone) {
      logActivity(db, {
        householdId: list.household_id,
        listId: list.id,
        userId: req.user.id,
        type: "item.completed",
        data: { name },
      });
    }
    emitChange(req, {
      householdId: list.household_id,
      listId: list.id,
      type: "item.updated",
    });
    const fresh = db.prepare("SELECT * FROM items WHERE id = ?").get(item.id);
    res.json({ item: serializeItem(fresh) });
  }),
);

router.delete(
  "/items/:itemId",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const { item, list } = requireItemAccess(
      db,
      req.params.itemId,
      req.user.id,
    );
    if (list.status === "archived") {
      throw conflict("Cette liste est archivée. Rouvrez-la pour la modifier.");
    }
    db.prepare("DELETE FROM items WHERE id = ?").run(item.id);
    touchList(db, list.id);
    logActivity(db, {
      householdId: list.household_id,
      listId: list.id,
      userId: req.user.id,
      type: "item.deleted",
      data: { name: item.name },
    });
    emitChange(req, {
      householdId: list.household_id,
      listId: list.id,
      type: "item.deleted",
    });
    res.json({ ok: true });
  }),
);

router.post(
  "/lists/:listId/items/reorder",
  asyncHandler(async (req, res) => {
    const db = req.app.locals.db;
    const list = requireListAccess(db, req.params.listId, req.user.id);
    const ids = req.body?.ids;
    if (!Array.isArray(ids) || ids.some((id) => typeof id !== "string")) {
      throw badRequest("La liste des identifiants est invalide.");
    }
    const current = db
      .prepare("SELECT id FROM items WHERE list_id = ?")
      .all(list.id)
      .map((row) => row.id);
    if (
      ids.length !== current.length ||
      current.some((id) => !ids.includes(id))
    ) {
      throw badRequest("La liste des identifiants ne correspond pas aux articles.");
    }
    const update = db.transaction(() => {
      const statement = db.prepare(
        "UPDATE items SET position = ?, updated_at = ? WHERE id = ? AND list_id = ?",
      );
      const now = nowIso();
      ids.forEach((id, index) => statement.run(index, now, id, list.id));
      touchList(db, list.id);
    });
    update();
    emitChange(req, {
      householdId: list.household_id,
      listId: list.id,
      type: "items.reordered",
    });
    res.json({ ok: true });
  }),
);

export default router;
