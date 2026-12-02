import test from "node:test";
import assert from "node:assert/strict";
// @ts-ignore Node's native TypeScript runner needs the source extension.
import { DemoStorageClient, LEGACY_STATE_KEY, LEGACY_BACKUP_KEY, LEGACY_MIGRATION_KEY, PENDING_DRAFT_PREFIX, type StateEnvelope } from "../lib/demo-storage-client.ts";
// @ts-ignore Node's native TypeScript runner needs the source extension.
import { createInitialState, addSimulation, type DemoState } from "../lib/demo.ts";

class MemoryStore {
  entries = new Map<string, string>();
  get length() { return this.entries.size; }
  getItem(key: string) { return this.entries.get(key) ?? null; }
  setItem(key: string, value: string) { this.entries.set(key, value); }
  removeItem(key: string) { this.entries.delete(key); }
  key(index: number) { return [...this.entries.keys()][index] ?? null; }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

function harness(initial: DemoState | null = createInitialState()) {
  const storage = new MemoryStore();
  const session = new MemoryStore();
  let id = 0;
  const server = {
    owner: "owner-a", fail: "" as "" | "network" | "lost-response" | "413", puts: [] as { state: DemoState; baseRevision: number; mutationId: string; workspaceId: string }[],
    db: new Map<string, StateEnvelope>([["owner-a", { state: initial, revision: initial ? 1 : 0, workspaceId: "owner-a", updatedAt: initial ? "2026-11-28T10:00:00Z" : null }]]),
    mutations: new Map<string, StateEnvelope>(),
    getGate: null as ReturnType<typeof deferred<Response>> | null,
    putGate: null as ReturnType<typeof deferred<void>> | null,
  };
  const current = () => server.db.get(server.owner) ?? { state: null, revision: 0, workspaceId: server.owner, updatedAt: null };
  const fetcher: typeof fetch = async (_input, init) => {
    if (init?.method === "GET") {
      if (server.getGate) { const gate = server.getGate; server.getGate = null; return gate.promise; }
      return Response.json(current());
    }
    const request = JSON.parse(String(init?.body));
    server.puts.push(request);
    if (server.putGate) { const gate = server.putGate; server.putGate = null; await gate.promise; }
    const fail = server.fail;
    server.fail = "";
    if (fail === "network") throw new Error("network disconnected");
    if (fail === "413") return Response.json({ error: "too large" }, { status: 413 });
    if (request.workspaceId !== server.owner) return Response.json({ code: "WORKSPACE_MISMATCH" }, { status: 403 });
    const seen = server.mutations.get(`${server.owner}:${request.mutationId}`);
    if (seen) return Response.json(seen);
    if (request.baseRevision !== current().revision) return Response.json({ ...current(), code: "CONFLICT" }, { status: 409 });
    const saved = { state: request.state, workspaceId: server.owner, revision: request.baseRevision + 1, updatedAt: "2026-11-28T11:00:00Z" };
    server.db.set(server.owner, saved);
    server.mutations.set(`${server.owner}:${request.mutationId}`, saved);
    if (fail === "lost-response") throw new Error("response lost after commit");
    return Response.json(saved);
  };
  const make = (tabSession = session) => new DemoStorageClient({ fetch: fetcher, storage: () => storage, session: () => tabSession, uuid: () => `uuid-${++id}`, delay: 60_000 });
  return { storage, session, server, make, current };
}

test("serial saving retains edits made while a previous revision is in flight", async t => {
  const h = harness(); const client = h.make(); t.after(() => client.pause());
  await client.start(); client.update(s => addSimulation(s, "campus"));
  const gate = deferred<void>(); h.server.putGate = gate;
  const first = client.flush();
  client.update(s => addSimulation(s, "park")); client.update(s => addSimulation(s, "community"));
  await client.flush(); assert.equal(h.server.puts.length, 1);
  gate.resolve(); await first;
  assert.equal(client.snapshot.status, "pending"); assert.equal(client.snapshot.state.observations.length, createInitialState().observations.length + 3);
  await client.flush();
  assert.equal(h.server.puts.length, 2); assert.equal(h.server.puts[1].baseRevision, 2);
  assert.equal(client.snapshot.status, "ready"); assert.deepEqual(h.current().state, client.snapshot.state);
  assert.equal([...h.storage.entries.keys()].filter(key => key.startsWith(PENDING_DRAFT_PREFIX)).length, 0);
});

test("network retry reuses the exact mutation and then submits the newer queued state", async t => {
  const h = harness(); const client = h.make(); t.after(() => client.pause());
  await client.start(); client.update(s => addSimulation(s, "campus")); h.server.fail = "network"; await client.flush();
  assert.equal(client.snapshot.status, "error");
  client.update(s => addSimulation(s, "park")); await client.retry();
  assert.deepEqual(h.server.puts[0], h.server.puts[1]);
  await client.flush(); assert.equal(client.snapshot.status, "ready");
  assert.notEqual(h.server.puts[2].mutationId, h.server.puts[1].mutationId);
  assert.equal(h.current().state!.observations.length, createInitialState().observations.length + 2);
});

test("reload after a lost success response reconciles the saved batch and preserves queued edits", async t => {
  const h = harness(); const first = h.make(); t.after(() => first.pause());
  await first.start(); first.update(s => addSimulation(s, "campus")); h.server.fail = "lost-response"; await first.flush();
  first.update(s => addSimulation(s, "park")); first.pause();
  const reloaded = h.make(); t.after(() => reloaded.pause()); await reloaded.start();
  assert.equal(reloaded.snapshot.status, "pending"); assert.equal(reloaded.snapshot.revision, 2);
  await reloaded.flush(); assert.equal(reloaded.snapshot.status, "ready");
  assert.equal(h.current().state!.observations.length, createInitialState().observations.length + 2);
  assert.equal([...h.storage.entries.keys()].filter(key => key.startsWith(PENDING_DRAFT_PREFIX)).length, 0);
});

test("conflicting pages preserve local edits and never retry over the server automatically", async t => {
  const h = harness(); const a = h.make(); const b = h.make(new MemoryStore()); t.after(() => { a.pause(); b.pause(); });
  await a.start(); await b.start(); a.update(s => addSimulation(s, "campus")); await a.flush();
  b.update(s => addSimulation(s, "park")); await b.flush();
  assert.equal(b.snapshot.status, "conflict"); const local = b.exportBackup(); const count = h.server.puts.length;
  await b.retry(); assert.equal(h.server.puts.length, count); assert.equal(b.exportBackup(), local);
  await b.loadDatabaseVersion(); assert.equal(b.snapshot.status, "ready"); assert.deepEqual(b.snapshot.state, h.current().state);
});

test("StrictMode cleanup prevents a late initial GET from replacing the new session", async t => {
  const h = harness(); const client = h.make(); t.after(() => client.pause());
  const gate = deferred<Response>(); h.server.getGate = gate; const first = client.start(); client.pause();
  h.server.db.set("owner-a", { ...h.current(), revision: 4, state: addSimulation(createInitialState(), "park") });
  await client.start(); gate.resolve(Response.json({ state: createInitialState(), revision: 1, updatedAt: null, workspaceId: "owner-a" })); await first;
  assert.equal(client.snapshot.revision, 4); assert.deepEqual(client.snapshot.state, h.current().state);
});

test("workspace change cannot submit another identity's pending state", async t => {
  const h = harness(); const a = h.make(); t.after(() => a.pause()); await a.start();
  a.update(s => addSimulation(s, "campus")); h.server.owner = "owner-b"; await a.flush();
  assert.equal(a.snapshot.status, "conflict"); assert.equal(h.current().state, null);
  a.pause(); const b = h.make(); t.after(() => b.pause()); await b.start(); await b.flush();
  assert.deepEqual(h.current().state, createInitialState());
  assert.ok([...h.storage.entries.keys()].some(key => key.startsWith(`${PENDING_DRAFT_PREFIX}owner-a:`)));
});

test("legacy migration backs up the original and binds it to the first empty workspace", async t => {
  const h = harness(null); const legacy = addSimulation(createInitialState(), "campus"); h.storage.setItem(LEGACY_STATE_KEY, JSON.stringify(legacy));
  const a = h.make(); t.after(() => a.pause()); await a.start(); await a.flush();
  assert.equal(h.storage.getItem(LEGACY_BACKUP_KEY), JSON.stringify(legacy)); assert.equal(h.storage.getItem(LEGACY_STATE_KEY), JSON.stringify(legacy));
  assert.equal(JSON.parse(h.storage.getItem(LEGACY_MIGRATION_KEY)!).workspaceId, "owner-a"); assert.deepEqual(h.current().state, legacy);
  h.server.owner = "owner-b"; const b = h.make(new MemoryStore()); t.after(() => b.pause()); await b.start(); await b.flush();
  assert.deepEqual(h.current().state, createInitialState());
});

test("a definitive size rejection retries the corrected state with a new mutation", async t => {
  const h = harness(); const client = h.make(); t.after(() => client.pause()); await client.start();
  client.update(s => addSimulation(s, "campus")); h.server.fail = "413"; await client.flush();
  client.update(createInitialState()); await client.retry();
  assert.notEqual(h.server.puts[0].mutationId, h.server.puts[1].mutationId);
  assert.deepEqual(h.server.puts[1].state, createInitialState()); assert.equal(client.snapshot.status, "ready");
});

test("manual database reload freezes edits until the read succeeds", async t => {
  const h = harness(); const client = h.make(); t.after(() => client.pause()); await client.start();
  client.update(s => addSimulation(s, "campus")); const local = client.snapshot.state;
  const gate = deferred<Response>(); h.server.getGate = gate; const loading = client.loadDatabaseVersion();
  assert.equal(client.snapshot.loaded, false); client.update(s => addSimulation(s, "park")); assert.equal(client.snapshot.state, local);
  await client.loadDatabaseVersion(); gate.resolve(Response.json(h.current())); await loading;
  assert.equal(client.snapshot.status, "ready"); assert.deepEqual(client.snapshot.state, h.current().state);
});

test("unauthenticated startup never imports or changes legacy browser data", async t => {
  const storage = new MemoryStore(); const session = new MemoryStore(); const original = JSON.stringify(addSimulation(createInitialState(), "campus"));
  storage.setItem(LEGACY_STATE_KEY, original); let requests = 0;
  const client = new DemoStorageClient({ fetch: async () => { requests += 1; return Response.json({ error: "login required" }, { status: 401 }); }, storage: () => storage, session: () => session, uuid: () => "unauthenticated-test", delay: 60000 });
  t.after(() => client.pause()); await client.start(); client.update(createInitialState()); await client.flush();
  assert.equal(client.snapshot.status, "unauthorized"); assert.equal(client.snapshot.loaded, false); assert.equal(requests, 1);
  assert.equal(storage.getItem(LEGACY_STATE_KEY), original); assert.equal(storage.length, 1);
});

test("another page's pending draft is preserved for review rather than automatically submitted", async t => {
  const h = harness(); const a = h.make(); t.after(() => a.pause()); await a.start(); a.update(s => addSimulation(s, "campus"));
  const b = h.make(new MemoryStore()); t.after(() => b.pause()); await b.start();
  assert.equal(b.snapshot.status, "conflict"); await b.flush(); await b.retry(); assert.equal(h.server.puts.length, 0);
  assert.deepEqual(b.snapshot.state, a.snapshot.state);
  const modified = addSimulation(a.snapshot.state, "park"); a.update(modified);
  await b.loadDatabaseVersion();
  const persisted = [...h.storage.entries.entries()].filter(([key]) => key.startsWith(PENDING_DRAFT_PREFIX));
  assert.ok(persisted.some(([, value]) => JSON.parse(value).state.observations.length === modified.observations.length));
});
