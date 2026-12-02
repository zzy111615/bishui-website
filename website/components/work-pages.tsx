"use client";

import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Check, CheckCircle2, ClipboardList, Download, FileJson, Info, Leaf, Play, Plus, RotateCcw, Save, ShieldCheck, Square, Upload, Waves, X } from "lucide-react";
import { addSimulation, completeTask, DEMO_END, DEMO_MAX_OBSERVATIONS, generateAdvice, importObservations, parseStoredState, summarize, type DemoState, type Observation, type Task, type WaterBody } from "../lib/demo";

type Page = "overview" | "observations" | "tasks" | "advice" | "notices" | "settings";
type WorkPagesProps = {
  page: "tasks" | "advice" | "notices" | "settings";
  state: DemoState;
  setState: Dispatch<SetStateAction<DemoState>>;
  water: WaterBody;
  observations: Observation[];
  days: number;
  notify: (message: string) => void;
  navigate: (page: Page) => void;
  onReset: () => void;
  onRestore: (state: DemoState) => void;
  staticDemo?: boolean;
};

function download(name: string, content: string, type = "application/json") {
  const mime = type === "text/markdown" ? "text/plain" : type;
  const payload = type === "application/json" ? [content] : ["\uFEFF", content];
  const url = URL.createObjectURL(new Blob(payload, { type: `${mime};charset=utf-8` }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function dateTime(value: string) {
  return new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(value));
}

function TaskPage({ state, setState, water, observations, days, notify, navigate, staticDemo = false }: WorkPagesProps) {
  const [filter, setFilter] = useState("all");
  const [confirming, setConfirming] = useState<Task | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const tasks = state.tasks.filter((task) => task.waterId === water.id);
  const pending = tasks.filter((task) => task.status === "pending");
  const assigned = new Set(pending.flatMap((task) => task.observationIds));
  const available = observations.filter((item) => item.reviewed && !item.collected && item.zoneId !== null && !assigned.has(item.id));
  const visible = tasks.filter((task) => filter === "all" || task.status === filter);

  function createTasks() {
    if (!available.length) return;
    const now = new Date().toISOString();
    const stamp = Date.now();
    const next: Task[] = water.zones.flatMap((zone, index) => {
      const ids = available.filter((item) => item.zoneId === zone.id).map((item) => item.id);
      return ids.length ? [{ id: `cleanup-${water.id}-${stamp}-${index}`, waterId: water.id, zoneId: zone.id, title: `${zone.name}补充模拟清理`, status: "pending" as const, createdAt: now, completedAt: null, observationIds: ids }] : [];
    });
    setState((current) => ({ ...current, tasks: [...current.tasks, ...next], audit: [...current.audit, { id: `audit-task-${stamp}`, at: now, action: `创建 ${next.length} 项模拟清理任务`, eventId: water.id }] }));
    notify(staticDemo ? `已创建 ${next.length} 项任务，关联 ${available.length} 条记录（保存在当前浏览器）` : `已创建 ${next.length} 项任务，关联 ${available.length} 条记录；正在保存`);
  }

  useEffect(() => {
    if (confirming && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [confirming]);

  function close() {
    dialog.current?.close();
    setConfirming(null);
  }

  return <div className="work-stack">
    <div className="work-metrics">
      <div className="panel work-mini"><span className="muted">待处理任务</span><strong>{pending.length}<small>项</small></strong><span>当前水域全部任务</span></div>
      <div className="panel work-mini"><span className="muted">已完成任务</span><strong>{tasks.length - pending.length}<small>项</small></strong><span>已确认模拟清理</span></div>
      <div className="panel work-mini"><span className="muted">可新建任务的记录</span><strong>{available.length}<small>条</small></strong><span>近 {days} 天已复核且有分区</span></div>
    </div>
    <section className="panel">
      <div className="panel-header"><div><h2>让每一次发现都有后续</h2><p className="muted">{water.id === "campus" ? "适配碧水 01 号人工分区投放与船底被动滤网回收流程，清理确认与历史发现分别记录。" : "清理确认与历史发现分别记录，完成任务后统计自动更新。"}</p></div><button className="button primary" disabled={!available.length} onClick={createTasks}><Plus size={17} />创建清理任务</button></div>
      <div className="work-filter" role="group" aria-label="清理任务状态">{[["all", "全部任务"], ["pending", "待处理"], ["completed", "已完成"]].map(([value, label]) => <button key={value} className={filter === value ? "work-tab active" : "work-tab"} onClick={() => setFilter(value)}>{label}</button>)}</div>
      <div className="work-task-list">
        {visible.map((task) => <article className="work-task" key={task.id}>
          <div className={`work-task-icon ${task.status === "completed" ? "done" : ""}`}>{task.status === "completed" ? <CheckCircle2 size={24} /> : <ClipboardList size={24} />}</div>
          <div className="work-task-copy"><div className="work-inline"><h3>{task.title}</h3><span className={`badge ${task.status === "completed" ? "green" : "orange"}`}>{task.status === "completed" ? "已完成" : "待处理"}</span></div><p className="muted">关联 {task.observationIds.length} 条观察 · 创建于 {dateTime(task.createdAt)}</p><small>{task.completedAt ? `模拟清理确认时间：${dateTime(task.completedAt)}` : water.id === "campus" ? "人工按分区回收并清理被动滤网后确认，仅更新本任务关联记录。" : "人工确认后，仅将本任务关联的记录标记为已清理。"}</small></div>
          {task.status === "pending" ? <button className="button secondary" onClick={() => setConfirming(task)}>确认模拟清理</button> : <span className="work-complete"><Check size={16} />已记录</span>}
        </article>)}
        {!visible.length && <div className="empty-state"><ClipboardList size={36} /><h3>这个列表还没有任务</h3><p>先复核带有分区的观察，再创建清理任务。</p><button className="button secondary" onClick={() => navigate("observations")}>前往垃圾观察</button></div>}
      </div>
      <p className="work-footnote"><Info size={15} />任务列表保留该水域全部历史任务；“创建清理任务”使用当前时间范围内的可处理记录。未标注分区的记录需补充信息后再安排任务。</p>
    </section>
    <dialog ref={dialog} className="work-dialog" onCancel={close} onClick={(e) => { if (e.target === e.currentTarget) close(); }} aria-labelledby="cleanup-title"><div className="work-dialog-top"><h2 id="cleanup-title">确认本次模拟清理</h2><button className="action-icon" aria-label="关闭清理确认" onClick={close}><X size={20} /></button></div><p>{confirming?.title}</p><p className="muted">将确认 {confirming?.observationIds.length ?? 0} 条关联观察已完成模拟清理。历史发现记录会保留，这不代表真实设备已经收集垃圾。</p><div className="work-actions"><button className="button secondary" onClick={close}>取消</button><button className="button primary" onClick={() => { if (confirming) { setState((current) => completeTask(current, confirming.id)); notify(staticDemo ? "模拟清理与统计已更新（保存在当前浏览器）" : "模拟清理与统计已更新，正在保存"); } close(); }}>确认并更新统计</button></div></dialog>
  </div>;
}

function AdvicePage({ water, observations, days, notify }: WorkPagesProps) {
  const advice = useMemo(() => generateAdvice(water, observations), [water, observations]);
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [viewEvidence, setViewEvidence] = useState<number | null>(null);
  const summary = summarize(observations);
  const observationSignature = observations.map((item) => `${item.id}:${item.category}:${item.reviewed}:${item.collected}`).join("|");
  useEffect(() => { setEdits({}); }, [water.id, days, observationSignature]);
  function exportAdvice() {
    const text = [`# ${water.name}维护建议草稿`, `模拟数据 · 截至 2026-11-28 · 近 ${days} 天`, `样本：${summary.total} 条观察，${summary.reviewed} 条已复核。`, ...advice.map((item, index) => `## ${item.title}\n${edits[index] ?? item.body}\n\n依据：${item.evidence}`), "本报告为规则模板草稿，不构成实测水质结论。"].join("\n\n");
    download(`${water.name}-维护建议草稿.md`, text, "text/markdown");
    notify("已下载当前建议草稿");
  }
  return <div className="work-stack">
    <section className="work-rule-banner"><div className="work-rule-icon"><ShieldCheck size={28} /></div><div><span className="badge green">规则模板 v1</span><h2>建议有依据，行动可追溯。</h2><p>基于 {water.name}近 {days} 天的 {summary.total} 条模拟观察生成。你可以编辑草稿，再下载保存。</p></div><button className="button secondary" onClick={exportAdvice}><Download size={17} />下载建议草稿</button></section>
    <div className="work-advice-list">{advice.map((item, index) => <article className="panel work-advice" key={`${water.id}-${index}`}><div className="work-inline"><span className={`badge ${item.priority === "优先处理" ? "orange" : item.priority === "补充巡查" ? "blue" : "green"}`}>{item.priority}</span><span className="muted">待管理人员复核</span></div><h2>{item.title}</h2><label className="work-sr" htmlFor={`advice-${index}`}>编辑{item.title}草稿</label><textarea id={`advice-${index}`} maxLength={2000} value={edits[index] ?? item.body} onChange={(event) => setEdits((current) => ({ ...current, [index]: event.target.value }))} /><div className="work-advice-bottom"><span className="muted">来源：当前水域的观察记录与示例覆盖状态</span><button className="text-button" onClick={() => setViewEvidence(viewEvidence === index ? null : index)} aria-expanded={viewEvidence === index}>{viewEvidence === index ? "收起依据" : "查看生成依据"}</button></div>{viewEvidence === index && <div className="work-evidence"><Info size={18} /><p>{item.evidence}</p></div>}</article>)}</div>
    <p className="work-footnote"><Info size={16} />当前使用可解释的规则模板，无模型调用。草稿编辑在当前页面保留；切换水域、时段或更新数据将重新生成，请及时下载。</p>
  </div>;
}

function NoticePage({ state, setState, water, notify, staticDemo = false }: WorkPagesProps) {
  const notice = state.notices.find((item) => item.waterId === water.id)!;
  const [draft, setDraft] = useState(notice.draft);
  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState("");
  const changed = draft !== notice.draft;
  function update(publish: boolean) {
    if (!draft.trim()) { notify("请先填写提示语内容"); return; }
    const now = new Date().toISOString();
    setState((current) => ({ ...current, notices: current.notices.map((item) => item.waterId === water.id ? { ...item, draft, ...(publish ? { published: draft.trim(), publishedAt: now } : {}) } : item), audit: [...current.audit, { id: `audit-notice-${Date.now()}`, at: now, action: publish ? (staticDemo ? "更新本地提示预览" : "选定公众提示语版本") : "保存提示语草稿", eventId: water.id }] }));
    notify(staticDemo ? (publish ? "本地提示预览已更新；仅当前浏览器可见，保存状态见上方" : "草稿已更新；仅当前浏览器保存，保存状态见上方") : publish ? "已选定公开文案，正在保存；保存后可发布到公众页面" : "草稿已提交，正在保存");
  }
  function showPreview(text: string) {
    setPreview(text);
    dialog.current?.showModal();
  }
  return <div className="work-notice-grid">
    <section className="panel work-editor"><div className="panel-header"><div><h2>写给岸边的每一个人</h2><p className="muted">公众提示 · {water.name}</p></div><span className="badge neutral">{changed ? "有未保存修改" : "与已提交草稿一致"}</span></div><div className="work-editor-body"><label htmlFor="notice-content">提示语内容</label><textarea id="notice-content" maxLength={500} value={draft} onChange={(event) => setDraft(event.target.value)} /><div className="work-editor-meta"><span>简明、友善，让行动更容易。</span><span>{draft.length} / 500</span></div><div className="work-template-label">选一个表达方向</div><div className="work-template-buttons"><button onClick={() => setDraft("把空瓶带上岸，把清澈留在湖里。\n请将瓶子投入岸边垃圾桶，让水面少一份漂浮物。")}>瓶子提示</button><button onClick={() => setDraft("喝完这一杯，也请带走杯子。\n散步时带走随身垃圾，让美好的风景留在水边。")}>杯子提示</button><button onClick={() => setDraft("守护清澈，从岸边的小事开始。\n发现漂浮垃圾，请联系管理人员；请勿自行下水打捞。")}>安全守护</button></div><div className="work-actions"><button className="button secondary" onClick={() => update(false)} disabled={!changed || !draft.trim()}><Save size={16} />保存草稿</button><button className="button primary" onClick={() => update(true)} disabled={!draft.trim()}>{staticDemo ? "更新本地提示预览" : "采用此提示语"}</button></div><p className="work-footnote">{staticDemo ? "草稿与提示预览仅保存在当前浏览器。更新本地提示预览可演示文案选择；公众首页仍展示固定示例，其他访客不会看到这里的修改。" : "草稿与选定文案分别保存。先采用此提示语，等待上方显示“已保存”，再用下方发布面板更新公众页面；草稿不会公开。"}</p></div></section>
    <section className="work-poster-wrap"><div className="work-poster"><span className="work-poster-kicker"><Waves size={19} />智护碧水</span><span className="work-poster-label">{water.name} · 文明亲水倡议</span><div className="work-poster-art" aria-hidden="true"><Leaf size={40} /><span /><span /><span /></div><h2>{(draft || "把清澈留在身边。").split("\n")[0]}</h2><p>{draft.split("\n").slice(1).join("\n") || "让小小的行动，汇成清澈的日常。"}</p><div className="work-poster-footer"><span>一起守护身边的水域</span><span>示例海报</span></div></div><div className="work-poster-status"><span className={`badge ${notice.published ? "green" : "neutral"}`}>{notice.published ? (staticDemo ? "已有本地提示预览" : "已有选定公开文案") : (staticDemo ? "尚未选定本地预览" : "尚未发布")}</span>{notice.publishedAt && <span className="muted">{dateTime(notice.publishedAt)}</span>}</div><div className="work-actions"><button className="button secondary" disabled={!draft.trim()} onClick={() => showPreview(draft)}>预览当前草稿</button><button className="button secondary" disabled={!notice.published} onClick={() => showPreview(notice.published ?? "")}>预览选定文案</button></div></section>
    <dialog ref={dialog} className="work-dialog work-poster-dialog" onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }} aria-labelledby="public-preview-title"><div className="work-dialog-top"><h2 id="public-preview-title">公众提示 · 文案预览</h2><button className="action-icon" onClick={() => dialog.current?.close()} aria-label="关闭公众提示预览"><X size={20} /></button></div><div className="work-preview-content"><Waves size={35} /><span>{water.name}</span><h2>{preview.split("\n")[0]}</h2><p>{preview.split("\n").slice(1).join("\n")}</p><small>智护碧水 · {water.name} · 模拟文案</small></div><div className="work-actions"><button className="button secondary" onClick={() => { download(`${water.name}-公众提示.txt`, `${water.name}\n\n${preview}\n\n智护碧水 · ${water.name} · 模拟文案`, "text/plain"); notify("已下载提示语文本"); }}>下载提示语</button><button className="button primary" onClick={() => dialog.current?.close()}>完成预览</button></div></dialog>
  </div>;
}

function SettingsPage({ state, setState, water, observations, notify, onReset, onRestore, staticDemo = false }: WorkPagesProps) {
  const [remaining, setRemaining] = useState(0);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const playing = useRef(false);
  const replayCount = useRef(5);
  const stateRef = useRef(state);
  const active = useRef(true);
  stateRef.current = state;
  const [restore, setRestore] = useState<DemoState | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => { setRemaining(0); playing.current = false; }, [water.id]);
  useEffect(() => {
    if (remaining <= 0) {
      if (playing.current) { notify(`模拟回放完成：已添加 ${replayCount.current} 条观察`); playing.current = false; }
      return;
    }
    if (state.observations.length >= DEMO_MAX_OBSERVATIONS) {
      playing.current = false;
      setRemaining(0);
      notify(`已达到 ${DEMO_MAX_OBSERVATIONS} 条记录上限，模拟回放已停止`);
      return;
    }
    const timer = window.setTimeout(() => {
      setState((current) => current.observations.length >= DEMO_MAX_OBSERVATIONS ? current : addSimulation(current, water.id));
      setRemaining((current) => current - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [remaining, water.id, state.observations.length, setState, notify]);
  useEffect(() => { if (restore && dialog.current && !dialog.current.open) dialog.current.showModal(); }, [restore]);

  async function handleFile(selected: File | undefined) {
    if (!selected) return;
    playing.current = false;
    setRemaining(0);
    setImportError("");
    setImporting(true);
    try {
      if (selected.size > 5_000_000) throw new Error("文件超过 5 MB，请使用较小的 JSON 演示文件。");
      const raw = await selected.text();
      if (!active.current) return;
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const imported = importObservations(stateRef.current, parsed);
        stateRef.current = imported.state;
        setState(imported.state);
        notify(`导入 ${imported.added} 条新记录，忽略 ${imported.duplicates} 条重复记录`);
      } else {
        setRestore(parseStoredState(raw));
      }
    } catch (error) { setImportError(error instanceof Error ? error.message : "导入失败，请检查 JSON 文件格式。"); }
    finally { setImporting(false); if (file.current) file.current.value = ""; }
  }

  function cancelRestore() { dialog.current?.close(); setRestore(null); }
  return <div className="work-stack">
    <section className="panel"><div className="panel-header"><div><h2>让演示稳定、可重复</h2><p className="muted">{staticDemo ? "观察、任务与提示语仅保存在当前浏览器，保存状态见页面上方。换设备或清除浏览器数据前，请下载完整备份。" : "观察、任务与提示语保存到当前账户的数据存储，保存进度见页面上方。迁移到其他电脑前，请下载完整备份。"}</p></div><span className="badge blue">模拟演示环境</span></div><div className="work-settings-body"><div className="work-settings-facts"><div><span>固定演示截止时间</span><strong>{dateTime(DEMO_END)} · 中国标准时间</strong></div><div><span>初始数据范围</span><strong>2026.11.22 — 2026.11.28</strong></div><div><span>初始数据生成方式</span><strong>固定规则 · 每次恢复结果一致</strong></div><div><span>当前存储</span><strong>{state.observations.length} 条观察 · {state.tasks.length} 项清理任务</strong></div></div><div className="work-settings-row"><div><h3>回放一次模拟巡查</h3><p>向{water.name}每秒添加一条待复核观察，共 5 条。记录采用固定演示时间，不代表实时上报。最多保存 10000 条观察，接近上限时按剩余容量回放。</p></div><button className={`button ${remaining ? "secondary" : "primary"}`} disabled={importing || (!remaining && state.observations.length >= DEMO_MAX_OBSERVATIONS)} onClick={() => { if (remaining) { playing.current = false; setRemaining(0); notify("已停止回放，已添加的观察保留"); } else { const count = Math.min(5, DEMO_MAX_OBSERVATIONS - stateRef.current.observations.length); if (count < 1) { notify("已达到记录上限，请先备份并恢复初始数据"); return; } replayCount.current = count; playing.current = true; setRemaining(count); } }}>{remaining ? <Square size={16} /> : <Play size={16} />}{remaining ? `停止回放 · 剩余 ${remaining} 条` : "开始模拟回放"}</button></div>{remaining > 0 && <progress className="work-progress" value={replayCount.current - remaining} max={replayCount.current} aria-label="模拟回放进度" />}</div></section>
    <section className="panel"><div className="panel-header"><div><h2>数据导入与备份</h2><p className="muted">仅接受模拟来源。导入事件按 ID 去重，保留已有人工复核与清理结果。</p></div><FileJson size={23} /></div><div className="work-settings-body"><div className="work-data-actions"><button className="work-data-button" onClick={() => { download(`${water.name}-观察记录.json`, JSON.stringify(observations, null, 2)); notify("已导出当前水域与时段的观察记录"); }}><Download size={23} /><strong>导出当前观察</strong><span>{water.name} · 当前时段 · {observations.length} 条</span></button><button className="work-data-button" onClick={() => { download("智护碧水-完整演示备份.json", JSON.stringify(state, null, 2)); notify("已导出全部水域、任务、提示语和操作记录"); }}><Save size={23} /><strong>下载完整备份</strong><span>包含全部水域与管理状态</span></button><button className="work-data-button" disabled={importing || remaining > 0} onClick={() => file.current?.click()}><Upload size={23} /><strong>{importing ? "正在读取文件…" : "导入 JSON 文件"}</strong><span>观察数组或完整演示备份</span></button><input ref={file} type="file" accept=".json,application/json" hidden onChange={(event) => void handleFile(event.target.files?.[0])} /></div>{importError && <div className="work-error" role="alert"><strong>未导入数据</strong><p>{importError}</p><button className="text-button" onClick={() => file.current?.click()}>重新选择文件</button></div>}<p className="work-footnote"><Info size={15} />观察数组会合并导入；完整备份经校验后需确认恢复，并替换当前演示状态。不存在的水域、错误字段和真实数据会被拒绝。</p></div></section>
    <section className="panel"><div className="panel-header"><div><h2>最近操作</h2><p className="muted">{staticDemo ? "保留此浏览器中的复核、模拟清理、数据导入与提示预览记录。" : "保留复核、模拟清理、数据导入与发布记录。"}</p></div><span className="badge neutral">最近 8 次</span></div><div className="work-audit">{state.audit.length ? state.audit.slice(-8).reverse().map((item) => <div className="work-audit-row" key={item.id}><span className="work-audit-mark"><Check size={14} /></span><div><strong>{item.action}</strong><small>{item.eventId}</small></div><time dateTime={item.at}>{dateTime(item.at)}</time></div>) : <p className="muted">还没有操作记录。复核一条观察，开始这次演示。</p>}</div></section>
    <section className="panel work-reset"><div><h3>恢复初始演示数据</h3><p className="muted">{staticDemo ? "将当前浏览器中全部水域的模拟记录恢复为初始示例。建议先下载完整备份。" : "将当前账户全部水域的模拟记录恢复为初始状态，不影响其他账户。建议先下载完整备份。"}</p></div><button className="button danger" disabled={remaining > 0 || importing} onClick={onReset}><RotateCcw size={16} />恢复初始数据</button></section>
    <dialog ref={dialog} className="work-dialog" aria-labelledby="restore-title" onCancel={cancelRestore} onClick={(e) => { if (e.target === e.currentTarget) cancelRestore(); }}><div className="work-dialog-top"><h2 id="restore-title">恢复这份演示备份？</h2><button className="action-icon" aria-label="取消恢复备份" onClick={cancelRestore}><X size={20} /></button></div><p>备份包含 {restore?.observations.length ?? 0} 条观察和 {restore?.tasks.length ?? 0} 项任务。</p><p className="muted">恢复后将替换所有示例水域的当前记录、任务、提示语与操作历史。当前内容不会合并到备份中。</p><div className="work-actions"><button className="button secondary" onClick={cancelRestore}>取消</button><button className="button primary" onClick={() => { if (restore) { onRestore(restore); notify(staticDemo ? "已载入完整备份；仅当前浏览器保存，保存状态见上方" : "已载入完整备份，正在保存"); } cancelRestore(); }}>确认恢复备份</button></div></dialog>
  </div>;
}

export function WorkPages(props: WorkPagesProps) {
  return <div className="work-pages">
    {props.page === "tasks" && <TaskPage key={props.water.id} {...props} />}
    {props.page === "advice" && <AdvicePage key={`${props.water.id}-${props.days}`} {...props} />}
    {props.page === "notices" && <NoticePage key={props.water.id} {...props} />}
    {props.page === "settings" && <SettingsPage {...props} />}
    <style>{`
      .work-pages h2{font-size:1.15rem;margin:0 0 7px;font-weight:650}.work-pages h3{font-size:1rem;margin:0;font-weight:600}.work-pages p{line-height:1.7}.work-pages small{font-size:.875rem;color:#6b7d7a}.work-stack{display:grid;gap:22px}.work-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.work-mini{padding:22px;display:grid;gap:8px;word-break:keep-all}.work-mini strong{font-size:2rem;line-height:1.1;color:#14393c;font-variant-numeric:tabular-nums}.work-mini strong small{margin-left:7px;font-weight:400}.work-mini>span:last-child{font-size:.8125rem;color:#667d7d}.work-filter{display:flex;gap:8px;padding:0 22px 18px}.work-tab{border:0;background:transparent;border-radius:7px;padding:8px 15px;color:#5e7675;cursor:pointer;font:inherit;font-size:.875rem}.work-tab.active{background:#e6f3f0;color:#166d6f;font-weight:600}.work-task-list{padding:0 22px}.work-task{display:flex;gap:18px;align-items:center;padding:20px 0;border-top:1px solid #edf2f2}.work-task-icon{width:46px;height:46px;display:grid;place-items:center;border-radius:12px;background:#fdf1df;color:#c57431;flex:none}.work-task-icon.done{background:#e7f4ee;color:#247f6e}.work-task-copy{min-width:0;flex:1;word-break:keep-all}.work-task-copy p{margin:7px 0 4px;font-size:.875rem}.work-inline{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.work-complete{display:flex;align-items:center;gap:6px;color:#237f74;font-size:.875rem;font-weight:500;white-space:nowrap}.work-footnote{display:flex;align-items:flex-start;gap:8px;font-size:.8125rem!important;line-height:1.6!important;color:#697f7d;margin:0;padding:16px 22px}.work-footnote svg{flex:none;margin-top:3px}.work-dialog{margin:auto;width:min(540px,calc(100vw - 32px));max-height:90vh;overflow:auto;padding:26px;border:1px solid #d1e2e0;border-radius:16px;color:#1d3c34;background:#fff;box-shadow:0 24px 90px #072c3940}.work-dialog::backdrop{background:#10303478;backdrop-filter:blur(3px)}.work-dialog-top{display:flex;justify-content:space-between;gap:20px;align-items:center;margin-bottom:18px}.work-dialog-top h2{font-size:1.15rem;margin:0}.work-dialog .action-icon{border:0;cursor:pointer;background:transparent;color:inherit}.work-actions{display:flex;justify-content:flex-end;gap:12px;margin-top:22px;flex-wrap:wrap}.work-rule-banner{padding:26px;background:linear-gradient(110deg,#e7f3ef,#f3f8f6);border:1px solid #d4e6e0;border-radius:14px;display:flex;gap:22px;align-items:center}.work-rule-banner>div:nth-child(2){flex:1}.work-rule-banner h2{margin:10px 0 6px;font-size:1.35rem}.work-rule-banner p{margin:0;color:#5a7471;font-size:.9375rem}.work-rule-icon{width:60px;height:60px;border-radius:50%;display:grid;place-items:center;background:#d3e9e1;color:#257f83;flex:none}.work-advice-list{display:grid;gap:18px}.work-advice{padding:24px}.work-advice h2{margin:14px 0}.work-pages textarea{display:block;width:100%;resize:vertical;font:inherit;font-size:1rem;line-height:1.85;padding:14px;border:1px solid #d7e5e2;border-radius:9px;background:#fcfefe;color:#27494b;min-height:130px;box-sizing:border-box}.work-pages textarea:focus{outline:2px solid #257f83;outline-offset:2px}.work-advice-bottom{display:flex;justify-content:space-between;gap:20px;align-items:center;margin-top:16px;font-size:.875rem}.work-evidence{margin-top:16px;padding:15px;display:flex;gap:12px;background:#f0f7f5;border-radius:9px;color:#3d6b66}.work-evidence svg{flex:none;margin-top:3px}.work-evidence p{margin:0;font-size:.875rem}.work-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}.work-notice-grid{display:grid;grid-template-columns:1.05fr 1fr;gap:24px;align-items:start}.work-editor-body{padding:0 22px 22px}.work-editor-body>label{display:block;font-weight:600;margin:0 0 10px}.work-editor textarea{min-height:220px}.work-editor-meta{display:flex;justify-content:space-between;font-size:.8125rem;color:#748987;margin-top:10px;gap:12px}.work-template-label{font-weight:600;font-size:.875rem;margin:24px 0 10px}.work-template-buttons{display:flex;gap:8px;flex-wrap:wrap}.work-template-buttons button{font:inherit;font-size:.875rem;padding:8px 14px;background:#eff6f4;color:#2f635d;border:1px solid #d9e8e3;border-radius:8px;cursor:pointer}.work-template-buttons button:hover{background:#e3f0ec;border-color:#9fc7be}.work-editor .work-footnote{padding:18px 0 0}.work-poster{background:#e6efdf;border:1px solid #dbe5d5;border-radius:16px;padding:32px;position:relative;overflow:hidden;min-height:480px;display:flex;flex-direction:column;color:#2a5140}.work-poster-kicker{display:flex;gap:9px;align-items:center;font-size:1rem;font-weight:700;letter-spacing:3px}.work-poster-label{margin-top:8px;font-size:.8125rem;letter-spacing:2px;color:#72917a}.work-poster h2{font-family:'Noto Serif SC','Songti SC',SimSun,serif;font-size:2.15rem;line-height:1.65;font-weight:600;position:relative;margin:0 0 18px;white-space:pre-wrap;overflow-wrap:anywhere}.work-poster p{font-size:1rem;margin:0 0 40px;white-space:pre-wrap;position:relative;overflow-wrap:anywhere}.work-poster-footer{display:flex;justify-content:space-between;gap:15px;border-top:1px solid #c5d6bd;padding-top:18px;margin-top:auto;font-size:.8125rem;color:#72917a}.work-poster-art{height:110px;position:relative;margin-top:15px}.work-poster-art svg{position:absolute;left:45%;top:25px;color:#789a74;transform:rotate(-22deg)}.work-poster-art span{position:absolute;width:130px;height:30px;border:1px solid #b9d0b1;border-radius:50%;top:58px;left:calc(50% - 65px);transform:rotate(-6deg)}.work-poster-art span:nth-of-type(2){width:175px;height:45px;top:51px;left:calc(50% - 88px)}.work-poster-art span:nth-of-type(3){width:220px;height:60px;top:44px;left:calc(50% - 110px)}.work-poster-status{display:flex;align-items:center;gap:10px;margin-top:18px;font-size:.875rem}.work-poster-wrap>.work-actions{justify-content:flex-start;margin-top:16px}.work-poster-dialog{width:min(600px,calc(100vw - 36px))}.work-preview-content{text-align:center;background:#e6efdf;border-radius:12px;padding:35px 25px;display:grid;justify-items:center;gap:18px;color:#315b46}.work-preview-content>span{font-size:.875rem}.work-preview-content h2{font-size:1.9rem;line-height:1.8;overflow-wrap:anywhere}.work-preview-content p{white-space:pre-wrap;overflow-wrap:anywhere}.work-settings-body{padding:0 24px 24px}.work-settings-facts{display:grid;grid-template-columns:1fr 1fr;gap:22px;padding:4px 0 26px}.work-settings-facts>div{display:grid;gap:8px;font-size:.875rem}.work-settings-facts span{color:#819187}.work-settings-facts strong{font-weight:500}.work-settings-row{display:flex;align-items:center;gap:20px;justify-content:space-between;border-top:1px solid #e6eee8;padding-top:24px}.work-settings-row p{margin:9px 0 0;font-size:.875rem;color:#72847b;max-width:650px}.work-settings-row button{flex:none}.work-progress{display:block;width:100%;height:5px;accent-color:#278c77;border:0;margin-top:18px}.work-data-actions{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.work-data-button{display:grid;gap:12px;justify-items:start;text-align:left;border:1px solid #e1eae3;border-radius:10px;padding:22px;background:#fafcf9;color:#387a64;cursor:pointer;font:inherit;transition:background .15s,border-color .15s}.work-data-button:hover{background:#f1f7f1;border-color:#b7cfc0}.work-data-button strong{color:#345344;font-size:1rem}.work-data-button span{color:#829086;font-size:.875rem;line-height:1.6}.work-settings-body>.work-footnote{padding:20px 0 0}.work-error{margin-top:20px;background:#fff2ea;border:1px solid #eed6c7;color:#975d39;border-radius:9px;padding:18px}.work-error p{font-size:.875rem;margin:8px 0}.work-audit{padding:0 24px 24px}.work-audit-row{display:flex;gap:13px;align-items:center;border-top:1px solid #eaf0eb;padding:15px 0}.work-audit-mark{width:25px;height:25px;display:grid;place-items:center;border-radius:50%;background:#edf5ec;color:#699075;flex:none}.work-audit-row>div{flex:1;min-width:0;display:grid;gap:5px}.work-audit-row strong{font-size:.875rem;font-weight:500}.work-audit-row small{font-size:.75rem;overflow-wrap:anywhere}.work-audit-row time{font-size:.8125rem;color:#809187;white-space:nowrap}.work-reset{padding:24px;display:flex;align-items:center;gap:25px;justify-content:space-between}.work-reset p{font-size:.875rem;margin:8px 0 0}.work-reset button{flex:none}.work-pages button:disabled{opacity:.5;cursor:not-allowed}.work-pages button:focus-visible{outline:2px solid #168776;outline-offset:3px}
      @media(max-width:1100px){.work-notice-grid{grid-template-columns:1fr}.work-rule-banner{flex-wrap:wrap}.work-rule-banner>button{margin-left:85px}.work-task{flex-wrap:wrap}.work-task>.button{margin-left:66px}.work-data-actions{grid-template-columns:1fr}.work-data-button{grid-template-columns:28px 1fr;align-items:center}.work-data-button>span{grid-column:2}.work-settings-row{align-items:flex-start;flex-direction:column}}@media(max-width:650px){.work-metrics{grid-template-columns:1fr;gap:12px}.work-mini{grid-template-columns:1fr auto;padding:20px}.work-mini>span:last-child{grid-column:1/-1}.work-mini strong{grid-row:1/3;grid-column:2;font-size:1.7rem}.work-task-list{padding:0 16px}.work-task-copy{flex-basis:calc(100% - 70px)}.work-rule-banner{padding:22px;gap:15px}.work-rule-icon{width:48px;height:48px}.work-rule-banner>div:nth-child(2){flex-basis:calc(100% - 65px)}.work-rule-banner>button{margin-left:0}.work-advice{padding:20px}.work-advice-bottom{align-items:flex-start;flex-direction:column;gap:12px}.work-poster{padding:24px;min-height:430px}.work-poster h2{font-size:1.8rem}.work-settings-facts{grid-template-columns:1fr}.work-reset{align-items:flex-start;flex-direction:column}.work-filter{padding:0 16px 15px}.work-dialog{padding:22px}.work-audit-row time{font-size:.75rem}.work-editor-body,.work-settings-body{padding-left:18px;padding-right:18px}.work-actions{gap:8px}.work-rule-banner h2{font-size:1.15rem}}
      @media(prefers-reduced-motion:reduce){.work-pages *{transition:none!important}}
    `}</style>
  </div>;
}
