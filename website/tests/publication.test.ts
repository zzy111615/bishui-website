import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { createInitialState, getObservations, summarize } from "../lib/demo.ts";
import { isAdminIdentity } from "../lib/server/admin-access.ts";
import { handleDemoStateRequest, type DemoApiDependencies } from "../lib/server/demo-api.ts";
import { saveDemoWorkspace, type DemoDatabase, type DemoStatement } from "../lib/server/demo-store.ts";
import { handlePublicSiteRequest, handlePublicationRequest } from "../lib/server/publication-api.ts";
import type { PublicationEnvelope, PublicEnvelope } from "../lib/public-snapshot.ts";

const ORIGIN = "https://bishui.example";
const now = () => "2026-11-28T14:00:00.000Z";

function setup() {
  const sqlite = new DatabaseSync(":memory:");
  const migrations = new URL("../drizzle/", import.meta.url);
  for (const name of readdirSync(migrations).filter(name => name.endsWith(".sql")).sort()) sqlite.exec(readFileSync(new URL(name, migrations), "utf8"));
  const db: DemoDatabase = {
    prepare(sql: string): DemoStatement {
      let values: unknown[] = [];
      return { bind(...next: unknown[]) { values = next; return this; }, async first<T>() { return (sqlite.prepare(sql).get(...values as (string | number | null)[]) ?? null) as T | null; } };
    },
  };
  const dependencies: DemoApiDependencies = { db, getIdentity: async () => ({ userId: "admin-a", email: "owner@example.com" }), adminConfig: { BISHUI_ADMIN_USER_IDS: "admin-a,admin-b" }, now };
  return { sqlite, db, dependencies };
}

function post(payload: unknown, headers: Record<string, string> = { Origin: ORIGIN, "Content-Type": "application/json" }) {
  return new Request(`${ORIGIN}/api/v1/publication`, { method: "POST", headers, body: JSON.stringify(payload) });
}
const publish = (baseRevision = 0, sourceRevision = 1, workspaceId = "admin-a") => post({ action: "publish", baseRevision, sourceRevision, workspaceId });
const read = () => new Request(`${ORIGIN}/api/v1/public-site`);
async function save(db: DemoDatabase, state = createInitialState(), userId = "admin-a", baseRevision = 0) {
  return saveDemoWorkspace(db, userId, { state, baseRevision, workspaceId: userId, mutationId: `test-${baseRevision}` }, now);
}

test("administrator policy is explicit and does not turn any signed-in visitor into an admin", () => {
  const user = { userId: "owner-id", email: "Owner@Example.com" };
  assert.equal(isAdminIdentity(user, {}), false);
  assert.equal(isAdminIdentity(null, { BISHUI_ADMIN_EMAILS: "owner@example.com" }), false);
  assert.equal(isAdminIdentity(user, { BISHUI_ADMIN_EMAILS: " someone@example.com, owner@example.com " }), true);
  assert.equal(isAdminIdentity(user, { BISHUI_ADMIN_USER_IDS: "owner-id\nsecond-id" }), true);
  assert.equal(isAdminIdentity(user, { BISHUI_ADMIN_USER_IDS: "owner" }), false);
  assert.equal(isAdminIdentity(user, { BISHUI_ADMIN_EMAILS: "example.com" }), false);
});

test("public reads need no identity while management reads and writes require administrator authorization", async () => {
  const { sqlite, db, dependencies } = setup();
  try {
    const response = await handlePublicSiteRequest(read(), { db });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { snapshot: null, revision: 0 });
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal((await handlePublicSiteRequest(post({}), { db })).status, 405);
    for (const getIdentity of [async () => null, async () => ({ userId: "visitor", email: "visitor@example.com" })]) {
      const expected = await getIdentity() === null ? 401 : 403;
      for (const request of [read(), publish()]) assert.equal((await handlePublicationRequest(request, { ...dependencies, getIdentity })).status, expected);
      for (const method of ["GET", "PUT"]) assert.equal((await handleDemoStateRequest(new Request(`${ORIGIN}/api/v1/demo-state`, { method }), { ...dependencies, getIdentity })).status, expected);
    }
    assert.equal((await handleDemoStateRequest(read(), { ...dependencies, adminConfig: {} })).status, 403);
    assert.equal((await handlePublicationRequest(publish(), { ...dependencies, adminConfig: undefined })).status, 403);
    assert.equal(sqlite.prepare("SELECT count(*) AS total FROM public_site_publication").get()!.total, 0);
  } finally { sqlite.close(); }
});

test("publishing uses saved server records and only exposes aggregate fields and already published notices", async () => {
  const { sqlite, db, dependencies } = setup();
  try {
    const state = createInitialState();
    state.notices[0].draft = "SECRET-PRIVATE-DRAFT";
    state.notices[0].published = "已经确认的公开提示";
    state.notices[0].publishedAt = now();
    await save(db, state);
    const response = await handlePublicationRequest(publish(), dependencies);
    assert.equal(response.status, 200);
    const publication = await response.json() as PublicationEnvelope;
    assert.equal(publication.revision, 1);
    assert.equal(publication.sourceRevision, 1);
    assert.equal(publication.sourceWorkspaceId, "admin-a");
    assert.equal(publication.snapshot!.publishedAt, now());
    assert.deepEqual(publication.snapshot!.waters[0].summary, summarize(getObservations(state, "campus", 7)));
    assert.equal(publication.snapshot!.waters[0].notice!.text, "已经确认的公开提示");
    const publicResponse = await handlePublicSiteRequest(read(), { db });
    const raw = await publicResponse.text();
    for (const forbidden of ["SECRET-PRIVATE-DRAFT", '"audit"', '"tasks"', '"observations"', '"workspaceId"', '"draft"', '"sourceRevision"', '"sourceWorkspaceId"', '"boatId"', "admin-a", state.observations[0].id]) assert.ok(!raw.includes(forbidden), forbidden);
    assert.deepEqual(JSON.parse(raw), { snapshot: publication.snapshot, revision: 1 });
    const record = sqlite.prepare("SELECT content FROM public_site_publication WHERE id = 'main'").get()!;
    const extra = JSON.parse(record.content as string);
    extra.privateStuff = "DO-NOT-EXPOSE";
    extra.waters[0].notice.secret = "DO-NOT-EXPOSE";
    sqlite.prepare("UPDATE public_site_publication SET content = ? WHERE id = 'main'").run(JSON.stringify(extra));
    assert.ok(!(await (await handlePublicSiteRequest(read(), { db })).text()).includes("DO-NOT-EXPOSE"));
  } finally { sqlite.close(); }
});

test("saving changed drafts and records leaves the public version intact until explicit republishing", async () => {
  const { sqlite, db, dependencies } = setup();
  try {
    const state = createInitialState();
    await save(db, state);
    await handlePublicationRequest(publish(), dependencies);
    const before = await (await handlePublicSiteRequest(read(), { db })).json() as PublicEnvelope;
    state.notices[0].draft = "尚未确认的新稿";
    state.observations[0].reviewed = true;
    state.observations[0].category = "paper";
    await save(db, state, "admin-a", 1);
    assert.deepEqual(await (await handlePublicSiteRequest(read(), { db })).json(), before);
    const stale = await handlePublicationRequest(publish(1, 1), dependencies);
    assert.equal(stale.status, 409);
    assert.equal((await stale.json() as { code: string }).code, "SOURCE_CONFLICT");
    const fresh = await handlePublicationRequest(publish(1, 2), dependencies);
    assert.equal(fresh.status, 200);
    const after = await fresh.json() as PublicationEnvelope;
    assert.equal(after.revision, 2);
    assert.deepEqual(after.snapshot!.waters[0].summary, summarize(getObservations(state, "campus", 7)));
    assert.ok(!JSON.stringify(after).includes("尚未确认的新稿"));
    assert.equal((await handlePublicationRequest(publish(1, 2), dependencies)).status, 409);
  } finally { sqlite.close(); }
});

test("withdrawal persists an empty public state and does not recreate seed data", async () => {
  const { sqlite, db, dependencies } = setup();
  try {
    await save(db);
    await handlePublicationRequest(publish(), dependencies);
    const withdrawn = await handlePublicationRequest(post({ action: "withdraw", baseRevision: 1 }), dependencies);
    assert.equal(withdrawn.status, 200);
    assert.deepEqual(await (await handlePublicSiteRequest(read(), { db })).json(), { snapshot: null, revision: 2 });
    await save(db, createInitialState(), "admin-a", 1);
    assert.deepEqual(await (await handlePublicSiteRequest(read(), { db })).json(), { snapshot: null, revision: 2 });
    assert.equal((await handlePublicationRequest(publish(2, 2), dependencies)).status, 200);
  } finally { sqlite.close(); }
});

test("missing state, spoofed workspace, malformed requests and foreign origins cannot publish", async () => {
  const { sqlite, db, dependencies } = setup();
  try {
    assert.equal((await handlePublicationRequest(publish(), dependencies)).status, 409);
    await save(db);
    for (const payload of [null, { action: "publish", baseRevision: 0 }, { action: "publish", baseRevision: 0, sourceRevision: 1 }, { action: "publish", baseRevision: -1, sourceRevision: 1, workspaceId: "admin-a" }, { action: "publish", baseRevision: 0, sourceRevision: 1, workspaceId: "" }, { action: "publish", baseRevision: 0, sourceRevision: 1, workspaceId: "admin-a", extra: true }, { action: "withdraw", baseRevision: 0, snapshot: {} }]) assert.equal((await handlePublicationRequest(post(payload), dependencies)).status, 400);
    assert.equal((await handlePublicationRequest(publish(0, 1, "other"), dependencies)).status, 403);
    const forbiddenHeaders: Record<string, string>[] = [{ Origin: "https://other.example", "Content-Type": "application/json" }, { "Content-Type": "application/json" }, { Origin: ORIGIN, "Sec-Fetch-Site": "cross-site", "Content-Type": "application/json" }];
    for (const headers of forbiddenHeaders) assert.equal((await handlePublicationRequest(post({ action: "withdraw", baseRevision: 0 }, headers), dependencies)).status, 403);
    assert.equal((await handlePublicationRequest(post({}, { Origin: ORIGIN, "Content-Type": "text/plain" }), dependencies)).status, 415);
    assert.equal((await handlePublicationRequest(new Request(`${ORIGIN}/api/v1/publication`, { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json" }, body: "{" }), dependencies)).status, 400);
    assert.equal((await handlePublicationRequest(post({ data: "x".repeat(3000) }), dependencies)).status, 413);
    const otherAdmin = { ...dependencies, getIdentity: async () => ({ userId: "admin-b" }) };
    assert.equal((await handlePublicationRequest(publish(0, 1, "admin-b"), otherAdmin)).status, 409);
    assert.deepEqual(await (await handlePublicationRequest(read(), otherAdmin)).json(), { snapshot: null, revision: 0, sourceRevision: 0, sourceWorkspaceId: "admin-b" });
    assert.equal(sqlite.prepare("SELECT count(*) AS total FROM public_site_publication").get()!.total, 0);
  } finally { sqlite.close(); }
});

test("identity switching between administrators with matching revisions cannot publish the wrong workspace", async () => {
  const { sqlite, db, dependencies } = setup();
  try {
    await save(db);
    const otherState = createInitialState();
    otherState.notices[0].published = "管理员 B 的公众提示";
    otherState.notices[0].publishedAt = now();
    await save(db, otherState, "admin-b");
    assert.equal((await handlePublicationRequest(publish(), dependencies)).status, 200);
    const before = await (await handlePublicSiteRequest(read(), { db })).json();
    const otherAdmin = { ...dependencies, getIdentity: async () => ({ userId: "admin-b" }) };
    const current = await (await handlePublicationRequest(read(), otherAdmin)).json() as PublicationEnvelope;
    assert.equal(current.sourceRevision, 1);
    assert.equal(current.sourceWorkspaceId, "admin-b");
    const switched = await handlePublicationRequest(publish(1, 1, "admin-a"), otherAdmin);
    assert.equal(switched.status, 403);
    assert.equal((await switched.json() as { code: string }).code, "WORKSPACE_MISMATCH");
    assert.deepEqual(await (await handlePublicSiteRequest(read(), { db })).json(), before);
    const matched = await handlePublicationRequest(publish(1, 1, "admin-b"), otherAdmin);
    assert.equal(matched.status, 200);
    const published = await matched.json() as PublicationEnvelope;
    assert.equal(published.sourceWorkspaceId, "admin-b");
    assert.equal(published.snapshot!.waters[0].notice!.text, "管理员 B 的公众提示");
  } finally { sqlite.close(); }
});

test("publication compare-and-swap rejects concurrent publishing and concurrent source changes", async () => {
  const { sqlite, db, dependencies } = setup();
  try {
    await save(db);
    const results = await Promise.all([handlePublicationRequest(publish(), dependencies), handlePublicationRequest(publish(), dependencies)]);
    assert.deepEqual(results.map(item => item.status).sort(), [200, 409]);
    let changed = false;
    const racingDb: DemoDatabase = {
      prepare(sql) {
        const statement = db.prepare(sql);
        return {
          bind(...values) { statement.bind(...values); return this; },
          async first<T>() {
            if (!changed && sql.startsWith("UPDATE public_site_publication")) {
              changed = true;
              sqlite.prepare("UPDATE demo_workspaces SET revision = revision + 1 WHERE workspace_id = 'admin-a'").run();
            }
            return statement.first<T>();
          },
        };
      },
    };
    const race = await handlePublicationRequest(publish(1, 1), { ...dependencies, db: racingDb });
    assert.equal(race.status, 409);
    assert.equal((await race.json() as { code: string }).code, "SOURCE_CONFLICT");
    assert.equal((await (await handlePublicSiteRequest(read(), { db })).json() as PublicEnvelope).revision, 1);
  } finally { sqlite.close(); }
});

test("storage and corrupted snapshots fail without leaking private internals", async () => {
  const { sqlite, db, dependencies } = setup();
  try {
    assert.equal((await handlePublicSiteRequest(read(), {})).status, 503);
    const failure = await handlePublicSiteRequest(read(), { db: { prepare() { throw new Error("SECRET-SQL-INTERNAL"); } } });
    assert.equal(failure.status, 500);
    assert.ok(!(await failure.text()).includes("SECRET-SQL-INTERNAL"));
    await save(db);
    await handlePublicationRequest(publish(), dependencies);
    sqlite.prepare("UPDATE public_site_publication SET content = ?").run('{"secret":"PRIVATE-CONTENT"}');
    const corrupt = await handlePublicSiteRequest(read(), { db });
    assert.equal(corrupt.status, 500);
    assert.ok(!(await corrupt.text()).includes("PRIVATE-CONTENT"));
  } finally { sqlite.close(); }
});
