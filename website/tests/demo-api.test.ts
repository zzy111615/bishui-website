import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createInitialState } from "../lib/demo.ts";
import { handleDemoStateRequest, type DemoApiDependencies } from "../lib/server/demo-api.ts";
import { MAX_DEMO_BODY_BYTES, type DemoDatabase, type DemoStatement, type DemoEnvelope } from "../lib/server/demo-store.ts";

function setup() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("CREATE TABLE demo_workspaces (workspace_id TEXT PRIMARY KEY, content TEXT NOT NULL, revision INTEGER NOT NULL, updated_at TEXT NOT NULL, mutation_id TEXT NOT NULL, mutation_hash TEXT NOT NULL)");
  const db: DemoDatabase = {
    prepare(sql: string): DemoStatement {
      let values: unknown[] = [];
      return { bind(...next: unknown[]) { values = next; return this; }, async first<T>() { return (sqlite.prepare(sql).get(...values as (string | number | null)[]) ?? null) as T | null; } };
    },
  };
  const dependencies: DemoApiDependencies = { db, getIdentity: async () => ({ userId: "user-a" }), adminConfig: { BISHUI_ADMIN_USER_IDS: "user-a,user-b" } };
  return { sqlite, dependencies };
}

const url = "https://bishui.example/api/v1/demo-state";
async function readJson(response: Response): Promise<Partial<DemoEnvelope> & { code?: string; error?: string }> { return await response.json() as Partial<DemoEnvelope> & { code?: string; error?: string }; }
function payload() { return { state: createInitialState(), baseRevision: 0, mutationId: "mutation-1", workspaceId: "user-a" }; }
function put(body: unknown = payload(), headers: Record<string, string> = { Origin: "https://bishui.example", "Content-Type": "application/json" }) { return new Request(url, { method: "PUT", headers, body: JSON.stringify(body) }); }

test("API requires identity and rejects identity-switched pending writes", async () => {
  const { sqlite, dependencies } = setup();
  try {
    const unauthorized = await handleDemoStateRequest(new Request(url), { ...dependencies, getIdentity: async () => null });
    assert.equal(unauthorized.status, 401);
    assert.equal((await readJson(unauthorized)).code, "UNAUTHENTICATED");
    const switched = await handleDemoStateRequest(put(), { ...dependencies, getIdentity: async () => ({ userId: "user-b" }) });
    assert.equal(switched.status, 403);
    assert.equal((await readJson(switched)).code, "WORKSPACE_MISMATCH");
    assert.equal(sqlite.prepare("SELECT count(*) AS total FROM demo_workspaces").get()!.total, 0);
  } finally { sqlite.close(); }
});

test("same-origin writes return no-store envelopes and stale writes return current state", async () => {
  const { sqlite, dependencies } = setup();
  try {
    const empty = await handleDemoStateRequest(new Request(url), dependencies);
    assert.deepEqual(await empty.json(), { state: null, revision: 0, updatedAt: null, workspaceId: "user-a" });
    const saved = await handleDemoStateRequest(put(), dependencies);
    assert.equal(saved.status, 200);
    assert.equal(saved.headers.get("Cache-Control"), "no-store");
    assert.equal(saved.headers.get("Access-Control-Allow-Origin"), null);
    const snapshot = await readJson(saved);
    assert.equal(snapshot.revision, 1);
    assert.equal(snapshot.state!.observations.length, 194);
    const conflict = await handleDemoStateRequest(put({ ...payload(), mutationId: "stale" }), dependencies);
    const current = await readJson(conflict);
    assert.equal(conflict.status, 409);
    assert.equal(current.code, "CONFLICT");
    assert.equal(current.revision, 1);
    assert.deepEqual(current.state, snapshot.state);
    const fetched = await handleDemoStateRequest(new Request(url), dependencies);
    assert.deepEqual(await fetched.json(), snapshot);
    const replay = await handleDemoStateRequest(put(payload(), { "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" }), dependencies);
    assert.equal(replay.status, 200);
    assert.deepEqual(await replay.json(), snapshot);
  } finally { sqlite.close(); }
});

test("cross-origin and unverified writes cannot change storage", async () => {
  const { sqlite, dependencies } = setup();
  try {
    const headersToReject: Record<string, string>[] = [
      { Origin: "https://attacker.example", "Content-Type": "application/json" },
      { "Sec-Fetch-Site": "cross-site", "Content-Type": "application/json" },
      { Origin: "null", "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" },
      { Origin: "https://bishui.example", "Sec-Fetch-Site": "same-site", "Content-Type": "application/json" },
      { "Content-Type": "application/json" },
    ];
    for (const headers of headersToReject) {
      const response = await handleDemoStateRequest(put(payload(), headers), dependencies);
      assert.equal(response.status, 403);
      assert.equal((await readJson(response)).code, "ORIGIN_FORBIDDEN");
    }
    assert.equal(sqlite.prepare("SELECT count(*) AS total FROM demo_workspaces").get()!.total, 0);
  } finally { sqlite.close(); }
});

test("body schema, full state relationships, JSON and size are rejected before writes", async () => {
  const { sqlite, dependencies } = setup();
  try {
    const invalidState = payload();
    invalidState.state.tasks[0].observationIds = [invalidState.state.observations.find((item) => item.waterId === "park")!.id];
    const badBodies = [{ ...payload(), baseRevision: -1 }, { ...payload(), extra: true }, { ...payload(), mutationId: "" }, { state: payload().state, baseRevision: 0, mutationId: "missing-workspace" }, invalidState];
    for (const body of badBodies) assert.equal((await handleDemoStateRequest(put(body), dependencies)).status, 400);
    const invalidJson = new Request(url, { method: "PUT", headers: { Origin: "https://bishui.example", "Content-Type": "application/json" }, body: "{" });
    assert.equal((await handleDemoStateRequest(invalidJson, dependencies)).status, 400);
    assert.equal((await handleDemoStateRequest(put(payload(), { Origin: "https://bishui.example", "Content-Type": "text/plain" }), dependencies)).status, 415);
    const tooLarge = new Request(url, { method: "PUT", headers: { Origin: "https://bishui.example", "Content-Type": "application/json" }, body: " ".repeat(MAX_DEMO_BODY_BYTES + 1) });
    assert.equal((await handleDemoStateRequest(tooLarge, dependencies)).status, 413);
    assert.equal(sqlite.prepare("SELECT count(*) AS total FROM demo_workspaces").get()!.total, 0);
  } finally { sqlite.close(); }
});

test("storage failures are private and unavailable storage has an actionable status", async () => {
  const unavailable = await handleDemoStateRequest(new Request(url), { getIdentity: async () => ({ userId: "user-a" }), adminConfig: { BISHUI_ADMIN_USER_IDS: "user-a" } });
  assert.equal(unavailable.status, 503);
  const error = await handleDemoStateRequest(new Request(url), { getIdentity: async () => ({ userId: "user-a" }), adminConfig: { BISHUI_ADMIN_USER_IDS: "user-a" }, db: { prepare() { throw new Error("SELECT secret FROM private_sql_internal_path"); } } });
  assert.equal(error.status, 500);
  assert.equal(error.headers.get("Cache-Control"), "no-store");
  const body = await error.text();
  assert.ok(!body.includes("SELECT") && !body.includes("private_sql"));
  assert.equal(JSON.parse(body).code, "STORAGE_ERROR");
});
