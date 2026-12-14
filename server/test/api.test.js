import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import WebSocket from "ws";
import { loadConfig } from "../src/config.js";
import { createDatabase } from "../src/db.js";
import { createApp } from "../src/app.js";
import { attachRealtime } from "../src/realtime.js";

async function startServer() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "mes-api-test-"));
  const config = loadConfig({
    NODE_ENV: "test",
    DATA_DIR: dataDir,
    JWT_SECRET: "secret-de-test-uniquement-pour-les-tests",
    SERVE_FRONTEND: "false",
    CORS_ORIGINS: "http://localhost:3000",
  });
  const db = createDatabase(config);
  const app = createApp({ config, db });
  const server = http.createServer(app);
  const realtime = attachRealtime({
    server,
    db,
    config,
    bus: app.locals.bus,
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;

  async function request(method, route, { token, body, headers } = {}) {
    const response = await fetch(base + route, {
      method,
      headers: {
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    let data = null;
    const text = await response.text();
    if (text) data = JSON.parse(text);
    return { status: response.status, data };
  }

  return {
    base,
    port,
    request,
    async close() {
      realtime.close();
      await new Promise((resolve) => server.close(resolve));
      db.close();
      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

function waitForChange(ws, predicate, timeout = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off("message", onMessage);
      reject(new Error("Aucun événement temps réel reçu."));
    }, timeout);
    function onMessage(raw) {
      let message;
      try {
        message = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (message.type === "change" && predicate(message)) {
        clearTimeout(timer);
        ws.off("message", onMessage);
        resolve(message);
      }
    }
    ws.on("message", onMessage);
  });
}

function waitForType(ws, type, timeout = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off("message", onMessage);
      reject(new Error(`Message ${type} non reçu.`));
    }, timeout);
    function onMessage(raw) {
      const message = JSON.parse(raw.toString());
      if (message.type === type) {
        clearTimeout(timer);
        ws.off("message", onMessage);
        resolve(message);
      }
    }
    ws.on("message", onMessage);
  });
}

test("parcours complet : inscription, foyer, listes, invitations, stats, temps réel", async (t) => {
  const ctx = await startServer();
  t.after(() => ctx.close());

  let alice;
  let bob;
  let householdId;
  let listId;
  let doneItemId;
  let todoItemId;

  await t.test("inscription et connexion", async () => {
    const register = await ctx.request("POST", "/api/auth/register", {
      body: {
        email: "alice@example.com",
        password: "motdepasse-alice",
        displayName: "Alice",
      },
    });
    assert.equal(register.status, 201);
    assert.ok(register.data.token);
    assert.equal(register.data.user.email, "alice@example.com");
    assert.deepEqual(register.data.households, []);
    alice = register.data;

    const badLogin = await ctx.request("POST", "/api/auth/login", {
      body: { email: "alice@example.com", password: "incorrect" },
    });
    assert.equal(badLogin.status, 401);

    const login = await ctx.request("POST", "/api/auth/login", {
      body: { email: "ALICE@example.com", password: "motdepasse-alice" },
    });
    assert.equal(login.status, 200);
    alice = login.data;
  });

  await t.test("création du foyer et d'une liste", async () => {
    const household = await ctx.request("POST", "/api/households", {
      token: alice.token,
      body: { name: "Foyer Test" },
    });
    assert.equal(household.status, 201);
    assert.equal(household.data.household.role, "owner");
    householdId = household.data.household.id;

    const list = await ctx.request(
      "POST",
      `/api/households/${householdId}/lists`,
      {
        token: alice.token,
        body: {
          id: "11111111-1111-4111-8111-111111111111",
          name: "Courses de la semaine",
          store: "Marché",
        },
      },
    );
    assert.equal(list.status, 201);
    assert.equal(list.data.list.store, "Marché");
    listId = list.data.list.id;

    const duplicateId = await ctx.request(
      "POST",
      `/api/households/${householdId}/lists`,
      {
        token: alice.token,
        body: { id: "11111111-1111-4111-8111-111111111111", name: "Autre" },
      },
    );
    assert.equal(duplicateId.status, 200, "création idempotente hors-ligne");
    assert.equal(duplicateId.data.list.name, "Courses de la semaine");
  });

  await t.test("articles, progression et achats", async () => {
    const first = await ctx.request("POST", `/api/lists/${listId}/items`, {
      token: alice.token,
      body: {
        name: "Tomates",
        category: "Fruits & légumes",
        quantity: "1 kg",
      },
    });
    assert.equal(first.status, 201);
    assert.equal(first.data.item.category, "Fruits & légumes");
    doneItemId = first.data.item.id;

    const second = await ctx.request("POST", `/api/lists/${listId}/items`, {
      token: alice.token,
      body: {
        id: "22222222-2222-4222-8222-222222222222",
        name: "Lait",
        category: "Produits frais",
        quantity: "2",
      },
    });
    assert.equal(second.status, 201);
    todoItemId = second.data.item.id;

    const done = await ctx.request("PATCH", `/api/items/${doneItemId}`, {
      token: alice.token,
      body: { done: true },
    });
    assert.equal(done.status, 200);
    assert.equal(done.data.item.done, true);
    assert.ok(done.data.item.doneAt);

    const detail = await ctx.request("GET", `/api/lists/${listId}`, {
      token: alice.token,
    });
    assert.equal(detail.status, 200);
    assert.equal(detail.data.items.length, 2);
    assert.equal(detail.data.role, "owner");

    const stats = await ctx.request(
      "GET",
      `/api/households/${householdId}/stats`,
      { token: alice.token },
    );
    assert.equal(stats.status, 200);
    assert.equal(stats.data.stats.purchasesTotal, 1);
    assert.equal(stats.data.stats.topItems[0].name, "Tomates");
    assert.equal(stats.data.stats.activeLists, 1);

    const undone = await ctx.request("PATCH", `/api/items/${doneItemId}`, {
      token: alice.token,
      body: { done: false },
    });
    assert.equal(undone.status, 200);
    const statsAfter = await ctx.request(
      "GET",
      `/api/households/${householdId}/stats`,
      { token: alice.token },
    );
    assert.equal(statsAfter.data.stats.purchasesTotal, 0);
  });

  await t.test("invitation et accès du deuxième utilisateur", async () => {
    const bobRegister = await ctx.request("POST", "/api/auth/register", {
      body: {
        email: "bob@example.com",
        password: "motdepasse-bob",
        displayName: "Bob",
      },
    });
    assert.equal(bobRegister.status, 201);
    bob = bobRegister.data;

    const invite = await ctx.request(
      "POST",
      `/api/households/${householdId}/invitations`,
      {
        token: alice.token,
        body: { email: "bob@example.com", role: "member" },
      },
    );
    assert.equal(invite.status, 201);
    const token = invite.data.token;
    assert.ok(invite.data.url.endsWith(`#/invite/${token}`));

    const preview = await ctx.request("GET", `/api/invitations/${token}`);
    assert.equal(preview.status, 200);
    assert.equal(preview.data.invitation.householdName, "Foyer Test");
    assert.equal(preview.data.invitation.valid, true);

    const forbiddenPreview = await ctx.request(
      "POST",
      `/api/invitations/${token}/accept`,
      { token: alice.token },
    );
    assert.equal(forbiddenPreview.status, 403);

    const accept = await ctx.request(
      "POST",
      `/api/invitations/${token}/accept`,
      { token: bob.token },
    );
    assert.equal(accept.status, 200);
    assert.equal(accept.data.household.role, "member");
    assert.equal(accept.data.alreadyMember, false);

    const reuse = await ctx.request(
      "POST",
      `/api/invitations/${token}/accept`,
      { token: bob.token },
    );
    assert.equal(reuse.status, 409);

    const bobLists = await ctx.request(
      "GET",
      `/api/households/${householdId}/lists`,
      { token: bob.token },
    );
    assert.equal(bobLists.status, 200);
    assert.equal(bobLists.data.lists.length, 1);

    const bobInvite = await ctx.request(
      "POST",
      `/api/households/${householdId}/invitations`,
      { token: bob.token, body: { role: "member" } },
    );
    assert.equal(bobInvite.status, 403, "un membre ne peut pas inviter");

    const bobStats = await ctx.request(
      "GET",
      `/api/households/${householdId}/stats`,
      { token: bob.token },
    );
    assert.equal(bobStats.status, 200);
  });

  await t.test("isolation entre foyers", async () => {
    const carol = await ctx.request("POST", "/api/auth/register", {
      body: {
        email: "carol@example.com",
        password: "motdepasse-carol",
        displayName: "Carol",
      },
    });
    assert.equal(carol.status, 201);

    const access = await ctx.request("GET", `/api/lists/${listId}`, {
      token: carol.data.token,
    });
    assert.equal(access.status, 404);

    const toggle = await ctx.request("PATCH", `/api/items/${todoItemId}`, {
      token: carol.data.token,
      body: { done: true },
    });
    assert.equal(toggle.status, 404);
  });

  await t.test("mise à jour, duplication, archivage et nettoyage", async () => {
    const renamed = await ctx.request("PATCH", `/api/lists/${listId}`, {
      token: bob.token,
      body: { name: "Courses renommées" },
    });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.data.name, "Courses renommées");

    const reorder = await ctx.request(
      "POST",
      `/api/lists/${listId}/items/reorder`,
      { token: alice.token, body: { ids: [todoItemId, doneItemId] } },
    );
    assert.equal(reorder.status, 200);

    const detail = await ctx.request("GET", `/api/lists/${listId}`, {
      token: alice.token,
    });
    assert.equal(detail.data.items[0].id, todoItemId);

    const archive = await ctx.request(
      "POST",
      `/api/lists/${listId}/archive`,
      { token: alice.token },
    );
    assert.equal(archive.status, 200);
    assert.equal(archive.data.list.status, "archived");

    const addToArchived = await ctx.request(
      "POST",
      `/api/lists/${listId}/items`,
      { token: alice.token, body: { name: "Pain" } },
    );
    assert.equal(addToArchived.status, 409);

    const duplicate = await ctx.request(
      "POST",
      `/api/lists/${listId}/duplicate`,
      { token: alice.token },
    );
    assert.equal(duplicate.status, 201);
    assert.equal(duplicate.data.list.status, "active");

    const copy = await ctx.request(
      "GET",
      `/api/lists/${duplicate.data.list.id}`,
      { token: alice.token },
    );
    assert.equal(copy.data.items.length, 2);
    assert.ok(copy.data.items.every((item) => item.done === false));

    const clear = await ctx.request(
      "POST",
      `/api/lists/${duplicate.data.list.id}/clear-done`,
      { token: alice.token },
    );
    assert.equal(clear.status, 200);
    assert.equal(clear.data.deleted, 0);

    const stats = await ctx.request(
      "GET",
      `/api/households/${householdId}/stats`,
      { token: alice.token },
    );
    assert.equal(stats.data.stats.archivedLists, 1);
    assert.equal(stats.data.stats.activeLists, 1);
  });

  await t.test("synchronisation temps réel", async () => {
    const ws = new WebSocket(
      `ws://127.0.0.1:${ctx.port}/ws?token=${encodeURIComponent(bob.token)}`,
    );
    await new Promise((resolve, reject) => {
      ws.once("open", resolve);
      ws.once("error", reject);
    });
    ws.send(JSON.stringify({ type: "subscribe", householdId }));
    await waitForType(ws, "subscribed");

    const change = waitForChange(
      ws,
      (message) =>
        message.type === "change" && message.householdId === householdId,
    );

    const added = await ctx.request(
      "POST",
      `/api/lists/${listId}/items`,
      { token: alice.token, body: { name: "Pain" } },
    );
    assert.equal(added.status, 409, "la liste est archivée");

    const activeList = await ctx.request(
      "POST",
      `/api/households/${householdId}/lists`,
      { token: alice.token, body: { name: "Liste active" } },
    );
    assert.equal(activeList.status, 201);

    await change;
    ws.close();
  });
});
