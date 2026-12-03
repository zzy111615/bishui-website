export type Category = "bottle" | "cup" | "leaf" | "paper" | "plastic" | "unknown";

export type WaterBody = {
  id: string;
  name: string;
  organization?: string;
  type: "校园" | "公园" | "社区";
  profile: "real_pending" | "example";
  area: number | null;
  mapStatus: "pending" | "reference_draft" | "reference_confirmed" | "illustration";
  description: string;
  zones: { id: string; name: string; x: number; y: number; observed: boolean }[];
  boat: { id: string; name: string; status: "巡查中" | "待命" | "离线"; battery: number | null; lastSeen: string };
};

export type Observation = {
  id: string;
  waterId: string;
  taskId: string;
  boatId: string;
  zoneId: string | null;
  category: Category;
  confidence: number;
  observedAt: string;
  receivedAt: string;
  source: "simulation";
  reviewed: boolean;
  collected: boolean;
};

export type Task = {
  id: string;
  waterId: string;
  zoneId: string;
  title: string;
  status: "pending" | "completed";
  createdAt: string;
  completedAt: string | null;
  observationIds: string[];
};

export type Notice = { waterId: string; draft: string; published: string | null; publishedAt: string | null };
export type AuditEntry = { id: string; at: string; action: string; eventId: string };
export type DemoState = { version: 1; observations: Observation[]; tasks: Task[]; notices: Notice[]; audit: AuditEntry[] };
export type Advice = { title: string; body: string; priority: "优先处理" | "建议跟进" | "补充巡查"; evidence: string };

export const DEMO_END = "2026-11-28T18:00:00+08:00";
export const DEMO_MAX_OBSERVATIONS = 10000;
const DAY = 86_400_000;
const END = Date.parse(DEMO_END);
const LAST_DAY_START = Date.parse("2026-11-28T00:00:00+08:00");
export const CATEGORIES: Category[] = ["bottle", "cup", "leaf", "paper", "plastic", "unknown"];
export const CATEGORY_LABELS: Record<Category, string> = { bottle: "瓶子", cup: "杯子", leaf: "树叶", paper: "纸团", plastic: "塑料包装", unknown: "未知目标" };
const SIMULATION_CATEGORIES: Category[] = ["leaf", "paper", "plastic", "bottle", "cup", "unknown"];
const LEGACY_CAMPUS_ZONES: Record<string, string> = { "campus-west": "campus-museum", "campus-north": "campus-bay", "campus-east": "campus-platform", "campus-south": "campus-platform" };
const INITIAL_NOTICES: Record<string, string> = {
  campus: "守护柳湖，让清澈留在校园。\n北京化工大学 · 柳湖：请勿向水中丢弃瓶子、杯子等物品；发现漂浮垃圾，请联系学校管理人员，不要自行下水打捞。",
  park: "把美好留在公园，把空瓶带离水边。\n游园时请带走随身垃圾，文明亲水，一起守护望月潭的风景。",
  community: "邻里共护一湾清澈。\n散步时多一份留心，请带走杯子和包装物；发现邻里湾漂浮垃圾，可联系社区管理人员。",
};

export const WATER_BODIES: WaterBody[] = [
  {
    id: "campus", name: "柳湖", organization: "北京化工大学", type: "校园", profile: "real_pending", area: null, mapStatus: "reference_confirmed",
    description: "北京化工大学柳湖实际水域档案，参考图重绘底图已由用户确认，现按三个管理分区组织记录，面积待补充；业务记录暂为模拟数据。",
    zones: [
      { id: "campus-museum", name: "校史馆侧湖面", x: 30, y: 69, observed: true },
      { id: "campus-bay", name: "北侧湖湾", x: 70, y: 28, observed: true },
      { id: "campus-platform", name: "投喂平台与小岛周边", x: 65, y: 59, observed: true },
    ],
    boat: { id: "boat-01", name: "碧水 01 号", status: "巡查中", battery: 78, lastSeen: DEMO_END },
  },
  {
    id: "park", name: "望月潭", type: "公园", profile: "example", area: 24800, mapStatus: "illustration",
    description: "连接休闲广场和湿地步道的公园示例水域，重点关注游憩岸段。",
    zones: [
      { id: "park-east", name: "东岸广场", x: 72, y: 50, observed: true },
      { id: "park-north", name: "北侧亲水台", x: 50, y: 30, observed: true },
      { id: "park-west", name: "西岸湿地", x: 32.5, y: 49, observed: true },
      { id: "park-south", name: "南岸栈桥", x: 52, y: 72, observed: false },
    ],
    boat: { id: "boat-02", name: "碧水 02 号", status: "待命", battery: 92, lastSeen: "2026-11-28T17:40:00+08:00" },
  },
  {
    id: "community", name: "邻里湾", type: "社区", profile: "example", area: 6800, mapStatus: "illustration",
    description: "邻近住宅与滨水花园的社区示例水域，兼顾日常维护与居民提示。",
    zones: [
      { id: "community-east", name: "东岸花园", x: 72, y: 50, observed: true },
      { id: "community-north", name: "北侧入口", x: 50, y: 30, observed: true },
      { id: "community-west", name: "西侧浅湾", x: 32.5, y: 49, observed: true },
      { id: "community-south", name: "南岸步道", x: 52, y: 72, observed: false },
    ],
    boat: { id: "boat-03", name: "碧水 03 号", status: "离线", battery: null, lastSeen: "2026-11-27T16:20:00+08:00" },
  },
];

function waterById(id: string): WaterBody {
  const water = WATER_BODIES.find((item) => item.id === id);
  if (!water) throw new Error("水域不存在，请选择已有水域。");
  return water;
}

function canonicalZoneId(waterId: string, zoneId: string | null): string | null {
  return waterId === "campus" && zoneId !== null ? LEGACY_CAMPUS_ZONES[zoneId] ?? zoneId : zoneId;
}

function zoneBelongsToWater(water: WaterBody, zoneId: string): boolean {
  return water.zones.some((zone) => zone.id === canonicalZoneId(water.id, zoneId));
}

function validateOriginalTaskReferences(observations: Observation[], tasks: Task[]) {
  const events = new Map(observations.map((item) => [item.id, item]));
  if (events.size !== observations.length) throw new Error("保存的数据包含重复事件 ID。");
  for (const observation of observations) {
    const water = waterById(observation.waterId);
    if (observation.zoneId !== null && !zoneBelongsToWater(water, observation.zoneId)) throw new Error("分区不属于该水域。");
  }
  for (const task of tasks) {
    if (!zoneBelongsToWater(waterById(task.waterId), task.zoneId)) throw new Error("任务分区不属于该水域。");
    if (new Set(task.observationIds).size !== task.observationIds.length || task.observationIds.some((id) => events.get(id)?.waterId !== task.waterId || events.get(id)?.zoneId !== task.zoneId)) throw new Error("任务关联事件重复、不存在或不属于该原始分区。");
  }
}

function periodStart(days: number): number {
  if (!Number.isInteger(days) || days < 1 || days > 365) throw new Error("时间范围须为 1～365 天。");
  return LAST_DAY_START - (days - 1) * DAY;
}

function audited(state: DemoState, action: string, eventId: string): AuditEntry[] {
  let sequence = state.audit.length + 1;
  const ids = new Set(state.audit.map((item) => item.id));
  while (ids.has(`audit-${sequence}`)) sequence += 1;
  return [...state.audit, { id: `audit-${sequence}`, at: new Date().toISOString(), action, eventId }];
}

export function createInitialState(): DemoState {
  const observations: Observation[] = [];
  const tasks: Task[] = [];
  const dailyCounts = [[9, 11, 8, 12, 9, 7, 8], [12, 14, 10, 11, 13, 9, 10], [8, 9, 7, 10, 8, 9, 0]];
  WATER_BODIES.forEach((water, waterIndex) => {
    let sequence = 0;
    for (let day = 0; day < 7; day += 1) {
      for (let item = 0; item < dailyCounts[waterIndex][day]; item += 1) {
        sequence += 1;
        const category = CATEGORIES[(sequence - 1) % CATEGORIES.length];
        const unknown = category === "unknown";
        const reviewed = !unknown && sequence % 11 !== 0;
        const zoneIndex = water.id === "campus" ? item % water.zones.length : item % 5 < 3 ? 0 : 1;
        const observedAt = new Date(LAST_DAY_START - (6 - day) * DAY + (9 * 60 + item * 31 + waterIndex * 12) * 60_000).toISOString();
        observations.push({
          id: `sim-${water.id}-${String(sequence).padStart(3, "0")}`,
          waterId: water.id, taskId: `patrol-${water.id}-${day + 1}`, boatId: water.boat.id,
          zoneId: sequence % 17 === 0 ? null : water.zones[zoneIndex].id,
          category,
          confidence: unknown ? 0.51 + (sequence % 10) / 100 : 0.84 + (sequence % 15) / 100,
          observedAt, receivedAt: new Date(Date.parse(observedAt) + 2000).toISOString(),
          source: "simulation", reviewed, collected: reviewed && day < 5 && sequence % 4 !== 0,
        });
      }
    }
    for (let zoneIndex = 0; zoneIndex < (water.id === "campus" ? 3 : 2); zoneIndex += 1) {
      const zone = water.zones[zoneIndex];
      tasks.push({
        id: `cleanup-${water.id}-${zoneIndex + 1}`, waterId: water.id, zoneId: zone.id,
        title: `${zone.name}漂浮物模拟清理`, status: "pending", createdAt: "2026-11-28T09:00:00+08:00", completedAt: null,
        observationIds: observations.filter((item) => item.waterId === water.id && item.zoneId === zone.id && item.reviewed && !item.collected).map((item) => item.id),
      });
    }
  });
  return {
    version: 1, observations, tasks, audit: [],
    notices: WATER_BODIES.map((water) => ({ waterId: water.id, draft: INITIAL_NOTICES[water.id], published: INITIAL_NOTICES[water.id], publishedAt: "2026-11-28T10:00:00+08:00" })),
  };
}

export function migrateDemoState(state: DemoState): DemoState {
  validateOriginalTaskReferences(state.observations, state.tasks);
  let changed = false;
  const observations = state.observations.map((observation) => {
    const zoneId = canonicalZoneId(observation.waterId, observation.zoneId);
    if (zoneId === observation.zoneId) return observation;
    changed = true;
    return { ...observation, zoneId };
  });
  const legacyTasks = [
    { id: "cleanup-campus-1", zoneId: "campus-east", title: "东岸步道漂浮物模拟清理" },
    { id: "cleanup-campus-1", zoneId: "campus-east", title: "演示东岸分区漂浮物模拟清理" },
    { id: "cleanup-campus-2", zoneId: "campus-north", title: "北侧入水口漂浮物模拟清理" },
    { id: "cleanup-campus-2", zoneId: "campus-north", title: "演示北侧分区漂浮物模拟清理" },
  ];
  const tasks = state.tasks.map((task) => {
    const zoneId = canonicalZoneId(task.waterId, task.zoneId)!;
    const legacy = legacyTasks.find((item) => item.id === task.id && item.zoneId === task.zoneId && item.title === task.title);
    let title = task.title;
    if (task.waterId === "campus" && legacy && task.createdAt === "2026-11-28T09:00:00+08:00") {
      const zone = waterById("campus").zones.find((item) => item.id === zoneId)!;
      title = `${zone.name}漂浮物模拟清理`;
    }
    if (zoneId === task.zoneId && title === task.title) return task;
    changed = true;
    return { ...task, zoneId, title };
  });
  return changed ? { ...state, observations, tasks } : state;
}

export function getObservations(state: DemoState, waterId: string, days: number): Observation[] {
  waterById(waterId);
  const start = periodStart(days);
  return state.observations.filter((item) => item.source === "simulation" && item.waterId === waterId && Date.parse(item.observedAt) >= start && Date.parse(item.observedAt) <= END).sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt) || a.id.localeCompare(b.id));
}

export function summarize(observations: Observation[]) {
  const reviewed = observations.filter((item) => item.reviewed);
  const collected = observations.filter((item) => item.collected).length;
  const byCategory: Record<Category, number> = { bottle: 0, cup: 0, leaf: 0, paper: 0, plastic: 0, unknown: 0 };
  for (const item of reviewed) byCategory[item.category] += 1;
  return {
    total: observations.length, reviewed: reviewed.length, pendingReview: observations.length - reviewed.length,
    collected, pending: observations.length - collected,
    byCategory, bottles: byCategory.bottle, cups: byCategory.cup, unknown: byCategory.unknown,
  };
}

export function reviewObservation(state: DemoState, id: string, category: Category): DemoState {
  if (!CATEGORIES.includes(category)) throw new Error("请选择有效类别。");
  const current = state.observations.find((item) => item.id === id);
  if (!current) throw new Error("该观察记录不存在。");
  if (current.reviewed && current.category === category) return state;
  return { ...state, observations: state.observations.map((item) => item.id === id ? { ...item, category, reviewed: true } : item), audit: audited(state, `复核：${CATEGORY_LABELS[current.category]} → ${CATEGORY_LABELS[category]}`, id) };
}

export function completeTask(state: DemoState, id: string): DemoState {
  const task = state.tasks.find((item) => item.id === id);
  if (!task) throw new Error("该清理任务不存在。");
  if (task.status === "completed") return state;
  const references = new Set(task.observationIds);
  const completedAt = new Date().toISOString();
  return {
    ...state,
    observations: state.observations.map((item) => references.has(item.id) && item.waterId === task.waterId ? { ...item, collected: true } : item),
    tasks: state.tasks.map((item) => item.id === id ? { ...item, status: "completed", completedAt } : item),
    audit: audited(state, "确认模拟清理完成", id),
  };
}

export function addSimulation(state: DemoState, waterId: string): DemoState {
  if (state.observations.length >= DEMO_MAX_OBSERVATIONS) throw new Error(`演示记录已达到 ${DEMO_MAX_OBSERVATIONS} 条上限，请先备份并恢复初始数据。`);
  const water = waterById(waterId);
  let sequence = 1;
  const existing = new Set(state.observations.map((item) => item.id));
  while (existing.has(`sim-${waterId}-added-${sequence}`)) sequence += 1;
  const observedAt = new Date(END - 60_000 + (sequence % 60) * 1000).toISOString();
  const observation: Observation = {
    id: `sim-${waterId}-added-${sequence}`, waterId, taskId: `patrol-${waterId}-manual`, boatId: water.boat.id,
    zoneId: water.zones[(sequence - 1) % water.zones.length].id, category: SIMULATION_CATEGORIES[(sequence - 1) % SIMULATION_CATEGORIES.length],
    confidence: 0.78 + (sequence % 15) / 100, observedAt, receivedAt: observedAt,
    source: "simulation", reviewed: false, collected: false,
  };
  return { ...state, observations: [...state.observations, observation], audit: audited(state, "新增模拟观察", observation.id) };
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("记录格式应为 JSON 对象。");
  return value as Record<string, unknown>;
}

function text(value: unknown, field: string, max = 200): string {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > max) throw new Error(`${field}须为 1～${max} 字符的文本。`);
  return value;
}

function timestamp(value: unknown, field: string): string {
  const result = text(value, field, 40);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(result) || !Number.isFinite(Date.parse(result))) throw new Error(`${field}须为带时区的有效 ISO 时间。`);
  const year = Number(result.slice(0, 4));
  const month = Number(result.slice(5, 7));
  const day = Number(result.slice(8, 10));
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth[month - 1] || Number(result.slice(11, 13)) > 23 || Number(result.slice(14, 16)) > 59 || Number(result.slice(17, 19)) > 59) throw new Error(`${field}包含无效的日期或时刻。`);
  return result;
}

function boolean(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") throw new Error(`${field}须为布尔值。`);
  return value;
}

function observationFrom(value: unknown, canonicalize = true): Observation {
  const item = record(value);
  const id = text(item.id, "事件 ID", 100);
  const waterId = text(item.waterId, "水域 ID");
  const water = waterById(waterId);
  const boatId = text(item.boatId, "船只 ID");
  if (boatId !== water.boat.id) throw new Error("船只与水域不匹配。");
  const originalZoneId = item.zoneId === null ? null : text(item.zoneId, "分区 ID");
  if (originalZoneId !== null && !zoneBelongsToWater(water, originalZoneId)) throw new Error("分区不属于该水域。");
  const zoneId = canonicalize ? canonicalZoneId(waterId, originalZoneId) : originalZoneId;
  if (!CATEGORIES.includes(item.category as Category)) throw new Error("观察类别无效。");
  if (typeof item.confidence !== "number" || !Number.isFinite(item.confidence) || item.confidence < 0 || item.confidence > 1) throw new Error("置信度须在 0～1 之间。");
  if (item.source !== "simulation") throw new Error("演示空间仅接受 simulation 来源，真实数据不能混入。");
  const observedAt = timestamp(item.observedAt, "采集时间");
  const receivedAt = timestamp(item.receivedAt, "接收时间");
  if (Date.parse(receivedAt) < Date.parse(observedAt)) throw new Error("接收时间不能早于采集时间。");
  if (Date.parse(observedAt) > END) throw new Error("模拟记录不能晚于演示截止时间。");
  return { id, waterId, taskId: text(item.taskId, "巡查任务 ID"), boatId, zoneId, category: item.category as Category, confidence: item.confidence, observedAt, receivedAt, source: "simulation", reviewed: boolean(item.reviewed, "复核状态"), collected: boolean(item.collected, "收集状态") };
}

export function importObservations(state: DemoState, input: unknown): { state: DemoState; added: number; duplicates: number } {
  if (!Array.isArray(input) || input.length > DEMO_MAX_OBSERVATIONS) throw new Error(`导入内容须为至多 ${DEMO_MAX_OBSERVATIONS} 条观察记录的 JSON 数组。`);
  const validated = input.map((item) => observationFrom(item));
  const canonicalState = migrateDemoState(state);
  const existing = new Map(canonicalState.observations.map((item) => [item.id, item]));
  const additions: Observation[] = [];
  let duplicates = 0;
  for (const item of validated) {
    const previous = existing.get(item.id);
    if (previous) {
      const identity = (observation: Observation) => [observation.waterId, observation.taskId, observation.boatId, observation.zoneId, observation.observedAt, observation.source].join("|");
      if (identity(previous) !== identity(item)) throw new Error(`事件 ID ${item.id} 与已有记录冲突。`);
      duplicates += 1;
    } else {
      additions.push(item);
      existing.set(item.id, item);
    }
  }
  if (canonicalState.observations.length + additions.length > DEMO_MAX_OBSERVATIONS) throw new Error(`导入后将超过 ${DEMO_MAX_OBSERVATIONS} 条演示记录上限，本批数据未导入。`);
  if (!additions.length) return { state: canonicalState, added: 0, duplicates };
  return { state: { ...canonicalState, observations: [...canonicalState.observations, ...additions], audit: audited(canonicalState, `导入 ${additions.length} 条模拟观察`, "import") }, added: additions.length, duplicates };
}

export function importUartLog(
  state: DemoState,
  options: { waterId: string; zoneId: string | null; rawLog: string; defaultCategory?: "bottle" | "cup"; dedupeFrames?: boolean },
): { state: DemoState; added: number; rawCount: number } {
  const water = waterById(options.waterId);
  const zoneId = options.zoneId === null ? null : canonicalZoneId(water.id, options.zoneId);
  if (zoneId !== null && !zoneBelongsToWater(water, zoneId)) throw new Error("分区不属于该水域。");
  const defaultCategory = options.defaultCategory === "cup" ? "cup" : "bottle";
  const dedupeFrames = options.dedupeFrames !== false;
  const parsed: { x: number; y: number; category: "bottle" | "cup"; confidence?: number }[] = [];
  for (const rawLine of options.rawLog.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /TRASH,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(bottle|cup))?(?:\s*,\s*(?:score\s*=\s*)?(0?\.\d+|1(?:\.0+)?))?/i.exec(line);
    if (!match) continue;
    const x = Number(match[1]);
    const y = Number(match[2]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const rawCat = match[3]?.toLowerCase();
    const category: "bottle" | "cup" = rawCat === "cup" ? "cup" : rawCat === "bottle" ? "bottle" : defaultCategory;
    const confidence = match[4] ? Number(match[4]) : undefined;
    parsed.push({ x, y, category, confidence });
  }
  if (!parsed.length) throw new Error("未识别到有效的 K230 串口记录（格式示例：TRASH,162,118）");
  const merged: typeof parsed = [];
  for (const frame of parsed) {
    const prev = merged.at(-1);
    if (dedupeFrames && prev && prev.category === frame.category && Math.hypot(frame.x - prev.x, frame.y - prev.y) <= 36) {
      prev.x = frame.x;
      prev.y = frame.y;
      if (frame.confidence !== undefined) prev.confidence = Math.max(prev.confidence ?? 0, frame.confidence);
      continue;
    }
    merged.push({ ...frame });
  }
  const canonicalState = migrateDemoState(state);
  if (canonicalState.observations.length + merged.length > DEMO_MAX_OBSERVATIONS) {
    throw new Error(`导入后将超过 ${DEMO_MAX_OBSERVATIONS} 条演示记录上限，本批数据未导入。`);
  }
  const existingIds = new Set(canonicalState.observations.map((item) => item.id));
  let sequence = 1;
  const additions: Observation[] = merged.map((item, index) => {
    while (existingIds.has(`sim-${water.id}-k230-${sequence}`)) sequence += 1;
    const id = `sim-${water.id}-k230-${sequence}`;
    existingIds.add(id);
    const observedAt = new Date(END - 120_000 + ((index + sequence) % 110) * 1000).toISOString();
    const confidence = item.confidence !== undefined && Number.isFinite(item.confidence)
      ? Math.min(1, Math.max(0.5, Number(item.confidence.toFixed(2))))
      : Number((0.86 + (sequence % 10) / 100).toFixed(2));
    sequence += 1;
    return {
      id,
      waterId: water.id,
      taskId: `patrol-${water.id}-k230`,
      boatId: water.boat.id,
      zoneId,
      category: item.category,
      confidence,
      observedAt,
      receivedAt: observedAt,
      source: "simulation",
      reviewed: false,
      collected: false,
    };
  });
  return {
    state: {
      ...canonicalState,
      observations: [...canonicalState.observations, ...additions],
      audit: audited(canonicalState, `导入 K230 串口记录 ${additions.length} 条`, water.id),
    },
    added: additions.length,
    rawCount: parsed.length,
  };
}

export function parseStoredState(raw: string): DemoState {
  const value = record(JSON.parse(raw));
  if (value.version !== 1 || !Array.isArray(value.observations) || !Array.isArray(value.tasks) || !Array.isArray(value.notices) || !Array.isArray(value.audit)) throw new Error("保存的数据版本或结构不兼容。");
  if (value.observations.length > DEMO_MAX_OBSERVATIONS || value.tasks.length > 10000 || value.audit.length > 50000) throw new Error("保存的数据量超过演示上限。");
  const observations = value.observations.map((item) => observationFrom(item, false));
  const events = new Map(observations.map((item) => [item.id, item]));
  if (events.size !== observations.length) throw new Error("保存的数据包含重复事件 ID。");
  const tasks: Task[] = value.tasks.map((entry) => {
    const item = record(entry);
    const waterId = text(item.waterId, "任务水域 ID");
    const water = waterById(waterId);
    const zoneId = text(item.zoneId, "任务分区 ID");
    if (!zoneBelongsToWater(water, zoneId)) throw new Error("任务分区不属于该水域。");
    if (item.status !== "pending" && item.status !== "completed") throw new Error("任务状态无效。");
    if (!Array.isArray(item.observationIds)) throw new Error("任务关联记录无效。");
    const observationIds = item.observationIds.map((id) => text(id, "关联事件 ID", 100));
    if (new Set(observationIds).size !== observationIds.length || observationIds.some((id) => events.get(id)?.waterId !== waterId || events.get(id)?.zoneId !== zoneId)) throw new Error("任务关联事件重复、不存在或不属于该分区。");
    const completedAt = item.completedAt === null ? null : timestamp(item.completedAt, "完成时间");
    if ((item.status === "completed") !== (completedAt !== null)) throw new Error("任务完成状态与时间不一致。");
    if (item.status === "completed" && observationIds.some((id) => !events.get(id)?.collected)) throw new Error("已完成任务包含尚未确认收集的记录。");
    return { id: text(item.id, "任务 ID"), waterId, zoneId, title: text(item.title, "任务标题"), status: item.status, createdAt: timestamp(item.createdAt, "任务创建时间"), completedAt, observationIds };
  });
  if (new Set(tasks.map((item) => item.id)).size !== tasks.length) throw new Error("任务 ID 重复。");
  const notices: Notice[] = value.notices.map((entry) => {
    const item = record(entry);
    const waterId = waterById(text(item.waterId, "提示语水域 ID")).id;
    if (typeof item.draft !== "string" || item.draft.length > 5000) throw new Error("提示语草稿须为至多 5000 字符的文本。");
    const published = item.published === null ? null : text(item.published, "已发布提示语", 5000);
    const publishedAt = item.publishedAt === null ? null : timestamp(item.publishedAt, "提示语发布时间");
    if ((published === null) !== (publishedAt === null)) throw new Error("提示语发布状态与时间不一致。");
    return { waterId, draft: item.draft, published, publishedAt };
  });
  if (notices.length !== WATER_BODIES.length || new Set(notices.map((item) => item.waterId)).size !== WATER_BODIES.length) throw new Error("每个水域须有且仅有一份提示语。");
  const audit: AuditEntry[] = value.audit.map((entry) => {
    const item = record(entry);
    return { id: text(item.id, "操作 ID"), at: timestamp(item.at, "操作时间"), action: text(item.action, "操作内容", 1000), eventId: text(item.eventId, "操作对象 ID") };
  });
  if (new Set(audit.map((item) => item.id)).size !== audit.length) throw new Error("操作记录 ID 重复。");
  return migrateDemoState({ version: 1, observations, tasks, notices, audit });
}

export function generateAdvice(water: WaterBody, observations: Observation[]): Advice[] {
  const scoped = observations.filter((item) => item.waterId === water.id && item.source === "simulation");
  const summary = summarize(scoped);
  const advice: Advice[] = [];
  if (!scoped.length) return [{ title: "补充本时段巡查记录", body: `${water.name}在当前范围内暂无观察记录。请先补充有效巡查；没有记录不能解释为水面没有垃圾。`, priority: "补充巡查", evidence: "当前筛选范围：0 条观察记录；规则 v1 / 数据覆盖。" }];
  const zones = water.zones.map((zone) => ({ ...zone, count: scoped.filter((item) => item.zoneId === zone.id && item.reviewed && !item.collected).length })).sort((a, b) => b.count - a.count);
  if (zones[0]?.count > 0) advice.push({ title: `优先关注${zones[0].name}`, body: `该分区有 ${zones[0].count} 条已复核、尚未确认清理的观察，统计覆盖瓶子、杯子、树叶、纸团、塑料包装与未知目标。建议安排岸段巡查与模拟清理，完成后记录处理结果并复查。`, priority: "优先处理", evidence: `${water.name} · 当前筛选范围 · ${zones[0].count} 条已复核待处理记录；规则 v2 / 分区待处理排序，包含全部类别。` });
  if (summary.pendingReview > 0 || summary.byCategory.unknown > 0) advice.push({ title: "完成目标分类与未知记录核实", body: `当前有 ${summary.pendingReview} 条记录待复核，另有 ${summary.byCategory.unknown} 条复核后仍未知的记录。请区分瓶子、杯子、树叶、纸团、塑料包装与未知目标，先核实类别再安排维护。`, priority: "建议跟进", evidence: `${summary.pendingReview} / ${summary.total} 条记录待复核；${summary.byCategory.unknown} 条已复核未知目标；规则 v2 / 六类复核。` });
  if (summary.byCategory.leaf > 0) advice.push({ title: "单独记录树叶积聚情况", body: `当前有 ${summary.byCategory.leaf} 条已复核树叶观察。建议单独记录落叶聚集范围，按积聚情况安排清理与复查；类别与记录数量不能单独推断水质状况。`, priority: "建议跟进", evidence: `${summary.byCategory.leaf} 条已复核树叶记录；规则 v2 / 分类维护跟进。` });
  const unobserved = water.zones.filter((zone) => !zone.observed && !scoped.some((item) => item.zoneId === zone.id));
  if (unobserved.length || water.boat.status === "离线") advice.push({ title: water.boat.status === "离线" ? "检查设备并补充巡查" : "补齐尚未巡查的分区", body: `${water.boat.status === "离线" ? "模拟设备状态为离线，请先检查连接并安排人工巡查。" : ""}${unobserved.length ? `${unobserved.map((zone) => zone.name).join("、")}尚未有有效巡查记录，不对这些区域作清洁程度判断。` : "已有观察记录继续保留，离线不能解释为水面没有目标。"}`, priority: "补充巡查", evidence: `${unobserved.length} 个无观察记录且未标记覆盖的分区；设备状态：${water.boat.status}；规则 v2 / 数据覆盖。` });
  if (!advice.length) advice.push({ title: "安排清理后的复查", body: "当前记录已完成复核和模拟清理。请按原有巡查范围复查，记录新发现，不据此推断全水域水质。", priority: "建议跟进", evidence: `${summary.collected} 条模拟清理确认；规则 v1 / 处理后复查。` });
  return advice;
}

export function trend(observations: Observation[], days: number): { date: string; label: string; total: number; collected: number }[] {
  const start = periodStart(days);
  return Array.from({ length: days }, (_, index) => {
    const from = start + index * DAY;
    const date = new Date(from + 8 * 3_600_000).toISOString().slice(0, 10);
    const records = observations.filter((item) => item.source === "simulation" && Date.parse(item.observedAt) >= from && Date.parse(item.observedAt) < from + DAY && Date.parse(item.observedAt) <= END);
    return { date, label: date.slice(5).replace("-", "/"), total: records.length, collected: records.filter((item) => item.collected).length };
  });
}
