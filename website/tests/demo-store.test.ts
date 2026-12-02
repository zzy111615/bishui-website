import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { createInitialState, reviewObservation } from "../lib/demo.ts";
import { DemoStoreError, getDemoWorkspace, saveDemoWorkspace, type DemoDatabase, type DemoStatement } from "../lib/server/demo-store.ts";

function database() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("CREATE TABLE demo_workspaces (workspace_id TEXT PRIMARY KEY, content TEXT NOT NULL, revision INTEGER NOT NULL, updated_at TEXT NOT NULL, mutation_id TEXT NOT NULL, mutation_hash TEXT NOT NULL)");
  const db: DemoDatabase = {
    prepare(sql: string): DemoStatement {
      let values: unknown[] = [];
      return {
        bind(...next: unknown[]) { values = next; return this; },
        async first<T>() { return (sqlite.prepare(sql).get(...values as (string | number | null)[]) ?? null) as T | null; },
      };
    },
  };
  return { db, sqlite };
}

function write(state = createInitialState(), baseRevision = 0, mutationId = "save-1", workspaceId = "user-a") { return { state, baseRevision, mutationId, workspaceId }; }

test("D1-shaped SQLite persistence is isolated by identity and survives store rereads", async () => {
  const { db, sqlite } = database();
  try {
    assert.deepEqual(await getDemoWorkspace(db, "user-a"), { state: null, revision: 0, updatedAt: null, workspaceId: "user-a" });
    const state = createInitialState();
    const saved = await saveDemoWorkspace(db, "user-a", write(state), () => "2026-11-29T01:00:00.000Z");
    assert.deepEqual(saved, { state, revision: 1, updatedAt: "2026-11-29T01:00:00.000Z", workspaceId: "user-a" });
    assert.deepEqual(await getDemoWorkspace(db, "user-a"), saved);
    assert.equal((await getDemoWorkspace(db, "user-b")).state, null);
    assert.match(String(sqlite.prepare("SELECT content FROM demo_workspaces").get()!.content), /^gzip-base64:v1:/);
    await assert.rejects(saveDemoWorkspace(db, "user-b", write()), (error) => error instanceof DemoStoreError && error.code === "WORKSPACE_MISMATCH");
    assert.equal((await getDemoWorkspace(db, "user-b")).revision, 0);
  } finally { sqlite.close(); }
});

test("atomic first insert and revision update permit one concurrent writer", async () => {
  const { db, sqlite } = database();
  try {
    const state = createInitialState();
    const initial = await Promise.allSettled([saveDemoWorkspace(db, "user-a", write(state, 0, "first-a")), saveDemoWorkspace(db, "user-a", write(state, 0, "first-b"))]);
    assert.equal(initial.filter((item) => item.status === "fulfilled").length, 1);
    const rejected = initial.find((item) => item.status === "rejected") as PromiseRejectedResult;
    assert.equal(rejected.reason.code, "CONFLICT");
    assert.equal(rejected.reason.current.revision, 1);
    const first = reviewObservation(state, state.observations[0].id, "paper");
    const second = reviewObservation(state, state.observations[1].id, "plastic");
    const next = await Promise.allSettled([saveDemoWorkspace(db, "user-a", write(first, 1, "next-a")), saveDemoWorkspace(db, "user-a", write(second, 1, "next-b"))]);
    assert.equal(next.filter((item) => item.status === "fulfilled").length, 1);
    assert.equal((await getDemoWorkspace(db, "user-a")).revision, 2);
    const failed = next.find((item) => item.status === "rejected") as PromiseRejectedResult;
    assert.equal(failed.reason.code, "CONFLICT");
    assert.equal(failed.reason.current.revision, 2);
  } finally { sqlite.close(); }
});

test("latest mutation retries are idempotent and payload reuse or stale revisions cannot overwrite", async () => {
  const { db, sqlite } = database();
  try {
    const payload = write();
    const saved = await saveDemoWorkspace(db, "user-a", payload);
    assert.deepEqual(await saveDemoWorkspace(db, "user-a", payload), saved);
    const changed = reviewObservation(payload.state, payload.state.observations[0].id, "paper");
    await assert.rejects(saveDemoWorkspace(db, "user-a", write(changed)), (error) => error instanceof DemoStoreError && error.code === "MUTATION_ID_REUSE");
    const next = await saveDemoWorkspace(db, "user-a", write(changed, 1, "save-2"));
    await assert.rejects(saveDemoWorkspace(db, "user-a", payload), (error) => error instanceof DemoStoreError && error.code === "CONFLICT" && error.current?.revision === 2);
    assert.deepEqual(await getDemoWorkspace(db, "user-a"), next);
  } finally { sqlite.close(); }
});

test("full 10000-observation state stores losslessly in the compressed row", async () => {
  const { db, sqlite } = database();
  try {
    const state = createInitialState();
    const template = state.observations[0];
    state.observations.push(...Array.from({ length: 10000 - state.observations.length }, (_, index) => ({ ...template, id: `max-capacity-${index}` })));
    const saved = await saveDemoWorkspace(db, "user-a", write(state));
    assert.equal(saved.state?.observations.length, 10000);
    assert.deepEqual((await getDemoWorkspace(db, "user-a")).state, state);
    assert.ok(Number(sqlite.prepare("SELECT length(content) AS size FROM demo_workspaces").get()!.size) < 1_800_000);
  } finally { sqlite.close(); }
});

test("invalid nested data and corrupt compressed state never replace existing records", async () => {
  const { db, sqlite } = database();
  try {
    const saved = await saveDemoWorkspace(db, "user-a", write());
    const invalid = write(createInitialState(), 1, "invalid");
    Object.assign(invalid.state.observations[0], { secret: "unexpected" });
    await assert.rejects(saveDemoWorkspace(db, "user-a", invalid), (error) => error instanceof DemoStoreError && error.code === "INVALID_PAYLOAD");
    assert.deepEqual(await getDemoWorkspace(db, "user-a"), saved);
    sqlite.prepare("UPDATE demo_workspaces SET content = ?").run("gzip-base64:v1:AAAA");
    await assert.rejects(getDemoWorkspace(db, "user-a"), (error) => error instanceof DemoStoreError && error.code === "STORED_STATE_INVALID");
    await assert.rejects(saveDemoWorkspace(db, "user-a", write(createInitialState(), 1, "repair")), (error) => error instanceof DemoStoreError && error.code === "STORED_STATE_INVALID");
    assert.equal(sqlite.prepare("SELECT content FROM demo_workspaces").get()!.content, "gzip-base64:v1:AAAA");
    assert.equal(sqlite.prepare("SELECT revision FROM demo_workspaces").get()!.revision, 1);
  } finally { sqlite.close(); }
});

test("compressed row limit rejects large incompressible states without overwriting", async () => {
  const { db, sqlite } = database();
  try {
    const saved = await saveDemoWorkspace(db, "user-a", write());
    const state = createInitialState();
    state.audit = Array.from({ length: 3000 }, (_, index) => ({ id: `large-audit-${index}`, at: "2026-11-29T01:00:00.000Z", action: randomBytes(750).toString("base64"), eventId: "bulk" }));
    await assert.rejects(saveDemoWorkspace(db, "user-a", write(state, 1, "large-save")), (error) => error instanceof DemoStoreError && error.status === 413 && error.code === "PAYLOAD_TOO_LARGE");
    assert.deepEqual(await getDemoWorkspace(db, "user-a"), saved);
  } finally { sqlite.close(); }
});
