import test from "node:test";
import assert from "node:assert/strict";
import { BrowserDemoStore, BROWSER_DEMO_STORAGE_KEY } from "../lib/browser-demo-store.ts";
import { addSimulation, createInitialState, parseStoredState } from "../lib/demo.ts";

class MemoryStorage {
  entries = new Map<string, string>();
  reads: string[] = [];
  writes: string[] = [];
  failWrites = false;
  getItem(key: string) { this.reads.push(key); return this.entries.get(key) ?? null; }
  setItem(key: string, value: string) {
    this.writes.push(key);
    if (this.failWrites) throw new Error("Storage quota exceeded");
    this.entries.set(key, value);
  }
}

test("static demo only reads and writes its own cache, keeping private and legacy state untouched", () => {
  const storage = new MemoryStorage();
  const privateEntries = [
    ["bishui-demo-v1", "private legacy data"],
    ["bishui-demo-d1-pending-v1:private:tab", "private unsaved data"],
    ["bishui-demo-v1-before-d1-backup", "private backup"],
  ] as const;
  for (const [key, value] of privateEntries) storage.entries.set(key, value);
  const baseline = addSimulation(createInitialState(), "campus");
  const store = new BrowserDemoStore(baseline, () => storage);
  store.start();
  assert.deepEqual(store.snapshot.state, baseline);
  assert.equal(store.snapshot.workspaceId, null);
  assert.equal(storage.writes.length, 0);
  store.update(current => addSimulation(current, "campus"));
  assert.deepEqual(storage.reads, [BROWSER_DEMO_STORAGE_KEY]);
  assert.deepEqual(storage.writes, [BROWSER_DEMO_STORAGE_KEY]);
  for (const [key, value] of privateEntries) assert.equal(storage.entries.get(key), value);
});

test("valid browser changes survive a new instance and functional updates use the latest state", () => {
  const storage = new MemoryStorage();
  const initial = createInitialState();
  const store = new BrowserDemoStore(initial, () => storage);
  store.start();
  store.update(current => addSimulation(current, "campus"));
  store.update(current => addSimulation(current, "campus"));
  assert.equal(store.snapshot.state.observations.length, initial.observations.length + 2);
  assert.equal(initial.observations.length, createInitialState().observations.length);
  const restored = new BrowserDemoStore(initial, () => storage);
  restored.start();
  assert.deepEqual(restored.snapshot.state, store.snapshot.state);
  assert.equal(restored.snapshot.status, "ready");
});

test("invalid cache stays intact while initial examples remain usable", async () => {
  const storage = new MemoryStorage();
  storage.entries.set(BROWSER_DEMO_STORAGE_KEY, '{"version":1,"observations":"bad"}');
  const original = storage.entries.get(BROWSER_DEMO_STORAGE_KEY);
  const initial = createInitialState();
  const store = new BrowserDemoStore(initial, () => storage);
  store.start();
  assert.equal(store.snapshot.loaded, true);
  assert.equal(store.snapshot.status, "error");
  assert.deepEqual(store.snapshot.state, initial);
  assert.deepEqual(parseStoredState(store.exportBackup()), initial);
  await store.retry();
  assert.equal(storage.entries.get(BROWSER_DEMO_STORAGE_KEY), original);
  assert.equal(storage.writes.length, 0);
});

test("denied storage access leaves the demo interactive and exportable in memory", () => {
  const initial = createInitialState();
  const store = new BrowserDemoStore(initial, () => { throw new Error("SecurityError"); });
  store.start();
  assert.equal(store.snapshot.loaded, true);
  assert.equal(store.snapshot.status, "error");
  store.update(current => addSimulation(current, "campus"));
  assert.equal(store.snapshot.hasPending, true);
  assert.match(store.snapshot.message, /内存/);
  assert.equal(parseStoredState(store.exportBackup()).observations.length, initial.observations.length + 1);
});

test("quota failures preserve the latest edits and retry writes them without a reload", async () => {
  const storage = new MemoryStorage();
  const store = new BrowserDemoStore(createInitialState(), () => storage);
  store.start();
  storage.failWrites = true;
  store.update(current => addSimulation(current, "campus"));
  store.update(current => addSimulation(current, "campus"));
  const backup = store.exportBackup();
  assert.equal(store.snapshot.status, "error");
  assert.equal(store.snapshot.hasPending, true);
  storage.failWrites = false;
  await store.retry();
  assert.equal(store.snapshot.status, "ready");
  assert.equal(store.snapshot.hasPending, false);
  assert.deepEqual(parseStoredState(storage.entries.get(BROWSER_DEMO_STORAGE_KEY)!), parseStoredState(backup));
});

test("invalid imported state is rejected before changing the current state or writing storage", () => {
  const storage = new MemoryStorage();
  const store = new BrowserDemoStore(createInitialState(), () => storage);
  store.start();
  const original = store.exportBackup();
  const invalid = createInitialState();
  invalid.observations[0].waterId = "nonexistent-water";
  assert.throws(() => store.update(invalid));
  assert.equal(store.exportBackup(), original);
  assert.equal(storage.writes.length, 0);
});

test("repeated starts do not reload over edits, and unsubscribed listeners are not called", () => {
  const storage = new MemoryStorage();
  const store = new BrowserDemoStore(createInitialState(), () => storage);
  let notifications = 0;
  const unsubscribe = store.subscribe(() => { notifications += 1; });
  store.start();
  unsubscribe();
  const afterUnsubscribe = notifications;
  store.start();
  store.update(current => addSimulation(current, "campus"));
  assert.equal(notifications, afterUnsubscribe);
  assert.deepEqual(storage.reads, [BROWSER_DEMO_STORAGE_KEY]);
});
