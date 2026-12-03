import test from "node:test";
import assert from "node:assert/strict";
// @ts-ignore Node's native TypeScript runner needs the source extension.
import { WATER_BODIES, CATEGORIES, CATEGORY_LABELS, DEMO_MAX_OBSERVATIONS, createInitialState, migrateDemoState, getObservations, summarize, reviewObservation, completeTask, addSimulation, importObservations, importUartLog, parseStoredState, generateAdvice, trend, type Category, type DemoState } from "../lib/demo.ts";

test("fixed seed reproduces demo data and isolates all three waters", () => {
  const state = createInitialState();
  assert.deepEqual(state, createInitialState());
  assert.equal(new Set(state.observations.map((item) => item.id)).size, state.observations.length);
  for (const water of WATER_BODIES) {
    const records = getObservations(state, water.id, 7);
    assert.ok(records.length >= 50);
    assert.ok(records.every((item) => item.waterId === water.id && item.source === "simulation"));
    assert.equal(trend(records, 7).reduce((sum, day) => sum + day.total, 0), records.length);
  }
});

test("review recalculates classification without changing historical detections", () => {
  const state = createInitialState();
  const event = state.observations.find((item) => !item.reviewed)!;
  const before = summarize(state.observations);
  const updated = reviewObservation(state, event.id, "cup");
  const after = summarize(updated.observations);
  assert.equal(after.total, before.total);
  assert.equal(after.cups, before.cups + 1);
  assert.equal(after.pendingReview, before.pendingReview - 1);
  assert.equal(state.observations.find((item) => item.id === event.id)?.reviewed, false);
  assert.equal(updated.audit.length, 1);
  assert.equal(reviewObservation(updated, event.id, "cup"), updated);
});

test("cleanup changes only task references and cannot double count", () => {
  const state = createInitialState();
  const task = state.tasks[0];
  const updated = completeTask(state, task.id);
  assert.equal(summarize(updated.observations).collected - summarize(state.observations).collected, task.observationIds.length);
  assert.equal(updated.observations.length, state.observations.length);
  for (const event of updated.observations) {
    if (task.observationIds.includes(event.id)) assert.equal(event.collected, true);
    else assert.deepEqual(event, state.observations.find((item) => item.id === event.id));
  }
  assert.equal(completeTask(updated, task.id), updated);
  assert.deepEqual(parseStoredState(JSON.stringify(updated)), updated);
});

test("batch import is atomic, deduplicated and rejects real or cross-water records", () => {
  const state = createInitialState();
  const original = state.observations[0];
  const fresh = { ...original, id: "new-event" };
  const imported = importObservations(state, [original, fresh, fresh]);
  assert.equal(imported.added, 1);
  assert.equal(imported.duplicates, 2);
  assert.equal(importObservations(imported.state, [fresh]).added, 0);
  assert.throws(() => importObservations(state, [fresh, { ...original, id: "bad", source: "real" }]), /simulation/);
  assert.throws(() => importObservations(state, [{ ...fresh, zoneId: "park-east" }]), /分区/);
  assert.throws(() => importObservations(state, [{ ...fresh, confidence: 1.1 }]), /置信度/);
  assert.throws(() => importObservations(state, [{ ...fresh, observedAt: "2026-02-30T09:00:00+08:00" }]), /无效/);
  assert.throws(() => importObservations(state, [{ ...original, observedAt: "2026-11-21T09:00:00+08:00" }]), /冲突/);
  assert.equal(state.observations.some((item) => item.id === fresh.id), false);
});

test("edited state survives refresh and corrupt relationships are rejected", () => {
  const state = addSimulation(createInitialState(), "campus");
  assert.deepEqual(parseStoredState(JSON.stringify(state)), state);
  assert.throws(() => parseStoredState("{}"), /结构/);
  assert.throws(() => parseStoredState(JSON.stringify({ ...state, notices: [] })), /提示语/);
  const wrongTask = { ...state.tasks[0], observationIds: [state.observations.find((item) => item.waterId === "park")!.id] };
  assert.throws(() => parseStoredState(JSON.stringify({ ...state, tasks: [wrongTask] })), /关联事件/);
});

test("empty and offline observations do not produce a clean-water conclusion", () => {
  const state = createInitialState();
  const water = WATER_BODIES[2];
  assert.equal(getObservations(state, water.id, 1).length, 0);
  assert.equal(summarize([]).reviewed, 0);
  const advice = generateAdvice(water, []);
  assert.equal(advice[0].priority, "补充巡查");
  assert.match(advice[0].body, /没有记录不能解释/);
  assert.equal(trend([], 1)[0].date, "2026-11-28");
});

test("adding simulation is deterministic and bounded to demo day", () => {
  const state = createInitialState();
  const first = addSimulation(state, "campus");
  const second = addSimulation(first, "campus");
  assert.equal(getObservations(second, "campus", 1).length, getObservations(state, "campus", 1).length + 2);
  assert.equal(new Set(second.observations.map((item) => item.id)).size, second.observations.length);
  assert.equal(summarize(second.observations).pendingReview, summarize(state.observations).pendingReview + 2);
  assert.deepEqual(first.observations.at(-1), addSimulation(state, "campus").observations.at(-1));
});

test("cumulative observation cap rejects overflow atomically and accepted imports survive refresh", () => {
  const state = createInitialState();
  const original = state.observations[0];
  const capacity = DEMO_MAX_OBSERVATIONS - state.observations.length;
  const additions = Array.from({ length: capacity }, (_, index) => ({ ...original, id: `capacity-${index}` }));
  const nearLimit = importObservations(state, additions.slice(0, -1)).state;
  assert.equal(nearLimit.observations.length, DEMO_MAX_OBSERVATIONS - 1);
  assert.throws(() => importObservations(nearLimit, [additions.at(-1), { ...original, id: "one-too-many" }]), /超过.*上限/);
  assert.equal(nearLimit.observations.length, DEMO_MAX_OBSERVATIONS - 1);
  const accepted = importObservations(nearLimit, [original, additions.at(-1)]);
  assert.equal(accepted.added, 1);
  assert.equal(accepted.duplicates, 1);
  assert.equal(accepted.state.observations.length, DEMO_MAX_OBSERVATIONS);
  assert.deepEqual(parseStoredState(JSON.stringify(accepted.state)), accepted.state);
  assert.equal(importObservations(accepted.state, [original]).state, accepted.state);
  assert.throws(() => addSimulation(accepted.state, "campus"), /上限/);
  const lastSimulation = addSimulation(nearLimit, "campus");
  assert.equal(lastSimulation.observations.length, DEMO_MAX_OBSERVATIONS);
  assert.deepEqual(parseStoredState(JSON.stringify(lastSimulation)), lastSimulation);
});

test("campus profile awaits real materials and each water has its own notice", () => {
  const campus = WATER_BODIES.find((water) => water.id === "campus")!;
  assert.equal(campus.name, "柳湖");
  assert.equal(campus.organization, "北京化工大学");
  assert.equal(campus.profile, "real_pending");
  assert.equal(campus.area, null);
  assert.equal(campus.mapStatus, "reference_confirmed");
  assert.equal(campus.zones.length, 3);
  assert.ok(WATER_BODIES.filter((water) => water.id !== "campus").every((water) => water.profile === "example" && water.mapStatus === "illustration" && typeof water.area === "number"));
  const state = createInitialState();
  assert.equal(new Set(state.notices.map((notice) => notice.draft)).size, WATER_BODIES.length);
  assert.match(state.notices.find((notice) => notice.waterId === "campus")!.draft, /学校管理人员/);
  assert.ok(state.observations.every((observation) => observation.source === "simulation"));
});

test("review and cleanup in one water preserve other waters and their advice", () => {
  const state = createInitialState();
  const event = state.observations.find((item) => item.waterId === "campus" && !item.reviewed)!;
  const task = state.tasks.find((item) => item.waterId === "campus")!;
  const updated = completeTask(reviewObservation(state, event.id, "cup"), task.id);
  assert.equal(updated.observations.find((item) => item.id === event.id)!.reviewed, true);
  assert.equal(updated.tasks.find((item) => item.id === task.id)!.status, "completed");
  for (const water of WATER_BODIES.filter((item) => item.id !== "campus")) {
    assert.deepEqual(getObservations(updated, water.id, 7), getObservations(state, water.id, 7));
    assert.deepEqual(updated.tasks.filter((item) => item.waterId === water.id), state.tasks.filter((item) => item.waterId === water.id));
    assert.deepEqual(updated.notices.find((item) => item.waterId === water.id), state.notices.find((item) => item.waterId === water.id));
    assert.deepEqual(generateAdvice(water, getObservations(updated, water.id, 7)), generateAdvice(water, getObservations(state, water.id, 7)));
  }
  assert.deepEqual(updated.notices, state.notices);
  assert.deepEqual(parseStoredState(JSON.stringify(updated)), updated);
});

function legacyCampusState(): DemoState {
  const state = createInitialState();
  const legacyDraft = "把空瓶带上岸，把清澈留在湖里。\n请将瓶子、杯子投入岸边垃圾桶，共同守护身边的水域。";
  const template = state.observations.find((item) => item.waterId === "campus")!;
  const directions = ["east", "north", "west", "south"];
  const campusObservations = directions.map((direction, index) => ({
    ...template, id: `legacy-campus-${direction}`, zoneId: `campus-${direction}`,
    category: (index === 2 ? "unknown" : index === 1 ? "cup" : "bottle") as Category,
    reviewed: index !== 2, collected: index === 0,
  }));
  const campusTasks = directions.map((direction, index) => ({
    id: index < 2 ? `cleanup-campus-${index + 1}` : `custom-${direction}`, waterId: "campus", zoneId: `campus-${direction}`,
    title: index === 0 ? "东岸步道漂浮物模拟清理" : index === 1 ? "用户自定义校园任务" : `用户${direction}任务`,
    status: index === 0 ? "completed" as const : "pending" as const,
    createdAt: "2026-11-28T09:00:00+08:00", completedAt: index === 0 ? "2026-11-28T12:00:00+08:00" : null,
    observationIds: [campusObservations[index].id],
  }));
  return {
    ...state,
    observations: [...state.observations.filter((item) => item.waterId !== "campus"), ...campusObservations],
    notices: state.notices.map((notice) => ({ ...notice, draft: notice.waterId === "campus" ? "我编辑的校园提示语" : legacyDraft, published: notice.waterId === "campus" ? "已发布校园提示语" : null, publishedAt: notice.waterId === "campus" ? "2026-11-28T10:00:00+08:00" : null })),
    tasks: [...state.tasks.filter((task) => task.waterId !== "campus"), ...campusTasks],
    audit: [{ id: "audit-original", at: "2026-11-28T12:00:00+08:00", action: "保留原操作记录", eventId: campusObservations[0].id }],
  };
}

test("three-zone migration preserves observations, edits, completion, notices and audit", () => {
  const legacy = legacyCampusState();
  const migrated = migrateDemoState(legacy);
  const mapping: Record<string, string> = { "campus-east": "campus-platform", "campus-north": "campus-bay", "campus-west": "campus-museum", "campus-south": "campus-platform" };
  assert.equal(migrated.observations.length, legacy.observations.length);
  assert.equal(migrated.tasks.length, legacy.tasks.length);
  for (const original of legacy.observations) {
    const updated = migrated.observations.find((item) => item.id === original.id)!;
    assert.deepEqual(updated, { ...original, zoneId: original.zoneId === null ? null : mapping[original.zoneId] ?? original.zoneId });
  }
  for (const original of legacy.tasks) {
    const updated = migrated.tasks.find((item) => item.id === original.id)!;
    assert.deepEqual(updated, { ...original, zoneId: mapping[original.zoneId] ?? original.zoneId, title: original.id === "cleanup-campus-1" ? "投喂平台与小岛周边漂浮物模拟清理" : original.title });
  }
  assert.equal(migrated.tasks.find((task) => task.id === "cleanup-campus-2")!.title, "用户自定义校园任务");
  assert.equal(migrated.notices, legacy.notices);
  assert.equal(migrated.audit, legacy.audit);
  assert.equal(legacy.tasks.find((task) => task.id === "cleanup-campus-1")!.zoneId, "campus-east");
  assert.equal(migrateDemoState(migrated), migrated);
  assert.deepEqual(parseStoredState(JSON.stringify(legacy)), migrated);
  assert.deepEqual(parseStoredState(JSON.stringify(migrated)), migrated);
  const laterDefaults = { ...legacy, tasks: legacy.tasks.map((task) => ({ ...task, title: task.id === "cleanup-campus-1" ? "演示东岸分区漂浮物模拟清理" : task.id === "cleanup-campus-2" ? "演示北侧分区漂浮物模拟清理" : task.title })) };
  const laterMigration = migrateDemoState(laterDefaults);
  assert.equal(laterMigration.tasks.find((task) => task.id === "cleanup-campus-1")!.title, "投喂平台与小岛周边漂浮物模拟清理");
  assert.equal(laterMigration.tasks.find((task) => task.id === "cleanup-campus-2")!.title, "北侧湖湾漂浮物模拟清理");
});

test("legacy task references are checked before east and south collapse into one zone", () => {
  const legacy = legacyCampusState();
  const invalid = { ...legacy, tasks: legacy.tasks.map((task) => task.id === "custom-south" ? { ...task, observationIds: ["legacy-campus-east"] } : task) };
  assert.throws(() => migrateDemoState(invalid), /原始分区/);
  assert.throws(() => parseStoredState(JSON.stringify(invalid)), /关联事件/);
  assert.equal(legacy.tasks.find((task) => task.id === "custom-south")!.observationIds[0], "legacy-campus-south");
});

test("legacy observation exports canonicalize and deduplicate without overwriting reviewed data", () => {
  const legacy = legacyCampusState();
  const migrated = migrateDemoState(legacy);
  const edited = reviewObservation(migrated, "legacy-campus-north", "paper");
  const imported = importObservations(edited, legacy.observations);
  assert.equal(imported.added, 0);
  assert.equal(imported.duplicates, legacy.observations.length);
  assert.equal(imported.state, edited);
  assert.equal(imported.state.observations.find((item) => item.id === "legacy-campus-north")!.category, "paper");
  const newLegacyEvent = { ...legacy.observations.find((item) => item.id === "legacy-campus-south")!, id: "legacy-new-south" };
  const freshImport = importObservations(edited, [newLegacyEvent]);
  assert.equal(freshImport.added, 1);
  assert.equal(freshImport.state.observations.at(-1)!.zoneId, "campus-platform");
  assert.deepEqual(parseStoredState(JSON.stringify(freshImport.state)), freshImport.state);
  const importIntoLegacy = importObservations(legacy, [newLegacyEvent]);
  assert.equal(importIntoLegacy.state.tasks.find((task) => task.id === "custom-south")!.zoneId, "campus-platform");
  assert.equal(importIntoLegacy.state.notices, legacy.notices);
  assert.throws(() => importObservations(edited, [{ ...newLegacyEvent, waterId: "park", boatId: "boat-02" }]), /分区/);
});

test("all six categories validate, review and sum correctly without altering history", () => {
  const state = createInitialState();
  const campus = getObservations(state, "campus", 7);
  assert.deepEqual(new Set(campus.map((item) => item.category)), new Set(CATEGORIES));
  assert.equal(new Set(campus.filter((item) => item.zoneId).map((item) => item.zoneId)).size, 3);
  const template = campus[0];
  const imported = importObservations(state, CATEGORIES.map((category, index) => ({ ...template, id: `six-category-${index}`, category, reviewed: false, collected: false })));
  let updated = imported.state;
  for (const [index, category] of CATEGORIES.entries()) updated = reviewObservation(updated, `six-category-${index}`, category);
  const before = summarize(state.observations);
  const after = summarize(updated.observations);
  for (const category of CATEGORIES) {
    assert.equal(after.byCategory[category], before.byCategory[category] + 1);
    assert.equal(typeof CATEGORY_LABELS[category], "string");
  }
  assert.equal(Object.values(after.byCategory).reduce((sum, count) => sum + count, 0), after.reviewed);
  assert.equal(after.bottles, after.byCategory.bottle);
  assert.equal(after.cups, after.byCategory.cup);
  assert.equal(after.unknown, after.byCategory.unknown);
  assert.deepEqual(updated.observations.slice(0, state.observations.length), state.observations);
  assert.throws(() => importObservations(state, [{ ...template, id: "unsupported-class", category: "oil" }]), /类别/);
  assert.throws(() => reviewObservation(state, template.id, "oil" as Category), /类别/);
  assert.deepEqual(parseStoredState(JSON.stringify(updated)), updated);
});

test("new simulation cycles added categories and all campus zones", () => {
  let state = createInitialState();
  const added = [];
  for (let index = 0; index < 6; index += 1) {
    state = addSimulation(state, "campus");
    added.push(state.observations.at(-1)!);
  }
  assert.deepEqual(added.map((item) => item.category), ["leaf", "paper", "plastic", "bottle", "cup", "unknown"]);
  assert.equal(new Set(added.map((item) => item.zoneId)).size, 3);
  assert.ok(added.every((item) => !item.reviewed && !item.collected && item.source === "simulation"));
});

test("leaf and reviewed unknown stay eligible for cleanup and observations override stale coverage flags", () => {
  const state = createInitialState();
  const water = WATER_BODIES.find((item) => item.id === "park")!;
  const zone = water.zones.find((item) => !item.observed)!;
  const leaf = { ...state.observations.find((item) => item.waterId === water.id)!, zoneId: zone.id, category: "leaf" as const, reviewed: true, collected: false };
  const advice = generateAdvice(water, [leaf]);
  assert.ok(advice.some((item) => item.title === "单独记录树叶积聚情况" && item.body.includes("安排清理")));
  assert.ok(advice.some((item) => item.priority === "优先处理"));
  assert.ok(advice.every((item) => !item.body.includes(`${zone.name}尚未有有效巡查记录`)));
  const paperAdvice = generateAdvice(water, [{ ...leaf, category: "paper" }]);
  assert.ok(paperAdvice.some((item) => item.priority === "优先处理" && item.body.includes("纸团")));
  const unknownAdvice = generateAdvice(water, [{ ...leaf, category: "unknown" }]);
  assert.ok(unknownAdvice.some((item) => item.priority === "优先处理"));
  for (const task of state.tasks) {
    const eligible = state.observations.filter((item) => item.waterId === task.waterId && item.zoneId === task.zoneId && item.reviewed && !item.collected).map((item) => item.id);
    assert.deepEqual(task.observationIds, eligible);
  }
  assert.ok(state.tasks.some((task) => task.observationIds.some((id) => state.observations.find((item) => item.id === id)!.category === "leaf")));
});

test("review audit logs localized Chinese labels and default notices are pre-published", () => {
  const state = createInitialState();
  const target = state.observations.find((item) => !item.reviewed)!;
  const updated = reviewObservation(state, target.id, "cup");
  assert.match(updated.audit[0].action, /^复核：[\u4e00-\u9fa5]+ → 杯子$/);
  assert.ok(state.notices.every((notice) => Boolean(notice.published && notice.publishedAt)));
});

test("importUartLog parses K230 TRASH frames, deduplicates tracking frames and validates state", () => {
  const state = createInitialState();
  const rawLog = [
    "# K230 UART3 115200 8N1",
    "TRASH,162,118",
    "TRASH,168,121",
    "TRASH,173,124",
    "STM32: TRASH,290,145,cup,0.91",
    "[2026-12-03 14:30:00+08:00] TX,TRASH,295,148,cup,score=0.94",
  ].join("\n");
  const imported = importUartLog(state, { waterId: "campus", zoneId: "campus-bay", rawLog });
  assert.equal(imported.rawCount, 5);
  assert.equal(imported.added, 2);
  const addedItems = imported.state.observations.slice(-2);
  assert.equal(addedItems[0].category, "bottle");
  assert.equal(addedItems[0].zoneId, "campus-bay");
  assert.equal(addedItems[1].category, "cup");
  assert.equal(addedItems[1].confidence, 0.94);
  assert.deepEqual(parseStoredState(JSON.stringify(imported.state)), imported.state);
  assert.throws(() => importUartLog(state, { waterId: "campus", zoneId: "campus-bay", rawLog: "hello world" }), /K230/);
});
