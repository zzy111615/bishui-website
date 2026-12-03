"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, Box, Check, CheckCheck, ChevronDown, CircleHelp, ClipboardCheck, Database, Droplets, Leaf, LayoutDashboard, MapPin, Menu, MessageSquareText, Package, Plus, Radio, Search, Settings2, ShieldCheck, Ship, Sparkles, Terminal, Upload, Waves, X } from "lucide-react";
import { BoatModelViewer } from "../components/boat-model-viewer";
import { WaterMap } from "../components/water-map";
import { WorkPages } from "../components/work-pages";
import { PublicationPanel } from "../components/publication-panel";
import { WATER_BODIES, CATEGORIES, CATEGORY_LABELS, DEMO_MAX_OBSERVATIONS, createInitialState, getObservations, summarize, reviewObservation, addSimulation, importUartLog, generateAdvice, trend, type Category, type DemoState, type Observation } from "../lib/demo";
import { useDemoStorage } from "../hooks/use-demo-storage";
import "./dashboard.css";

type Page = "overview" | "observations" | "tasks" | "advice" | "notices" | "settings";
const NAV = [
  { id: "overview", label: "水域总览", icon: LayoutDashboard },
  { id: "observations", label: "垃圾观察", icon: Search },
  { id: "tasks", label: "清理任务", icon: ClipboardCheck },
  { id: "advice", label: "管理建议", icon: Sparkles },
  { id: "notices", label: "公众提示", icon: MessageSquareText },
  { id: "settings", label: "演示设置", icon: Settings2 },
] as const;
const LABEL = CATEGORY_LABELS;
const CATEGORY_COLORS: Record<Category, string> = { bottle: "#228b80", cup: "#81bed1", leaf: "#7fa65a", paper: "#cfaa66", plastic: "#9c8ab7", unknown: "#a8b8bc" };
const WATER_SELECTION_KEY = "bishui-selected-water-v1";
const formatTime = (value: string) => new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(value));

export default function Dashboard() {
  const storage = useDemoStorage();
  return <DashboardView storage={storage} />;
}

export function DashboardView({ storage, staticDemo = false, initialState }: { storage: ReturnType<typeof useDemoStorage>; staticDemo?: boolean; initialState?: DemoState }) {
  const { state, setState, loaded } = storage;
  const publicHref = staticDemo ? "./lake.html" : "/";
  const preferenceKey = staticDemo ? "bishui-static-selected-water-v1" : WATER_SELECTION_KEY;
  const [localRuntime, setLocalRuntime] = useState(true);
  const [preferenceLoaded, setPreferenceLoaded] = useState(false);
  const [loadDatabaseOpen, setLoadDatabaseOpen] = useState(false);
  const [page, setPage] = useState<Page>("overview");
  const [waterId, setWaterId] = useState(WATER_BODIES[0].id);
  const [days, setDays] = useState(7);
  const [zone, setZone] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState<Category | "all">("all");
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [reviewCategory, setReviewCategory] = useState<Category>("bottle");
  const [resetOpen, setResetOpen] = useState(false);
  const [boatArchiveOpen, setBoatArchiveOpen] = useState(false);
  const [boatView, setBoatView] = useState<"3d" | "perspective" | "exploded">("3d");
  const [uartOpen, setUartOpen] = useState(false);
  const [uartZone, setUartZone] = useState(WATER_BODIES[0].zones[0].id);
  const [uartCategory, setUartCategory] = useState<"bottle" | "cup">("bottle");
  const [uartDedupe, setUartDedupe] = useState(true);
  const [uartText, setUartText] = useState("");
  const [uartError, setUartError] = useState("");
  const uartFileRef = useRef<HTMLInputElement>(null);
  const water = WATER_BODIES.find(w => w.id === waterId)!;
  const waterTitle = water.organization ? `${water.organization} · ${water.name}` : water.name;
  const areaLabel = water.area === null ? "面积待补充" : `${water.profile === "example" ? "示例面积" : "资料面积"} ${water.area.toLocaleString()} m²`;
  const mapConfirmed = water.mapStatus === "reference_confirmed";
  const mapLabel = mapConfirmed ? "底图已确认 · 三个管理分区" : water.mapStatus === "reference_draft" ? "参考平面图 · 待核实" : water.mapStatus === "pending" ? "待补充平面图" : "示例平面图";
  const mapDescription = mapConfirmed ? "点击校史馆侧湖面、北侧湖湾或投喂平台与小岛周边，查看分区观察" : water.mapStatus === "reference_draft" ? "依据两张用户参考图重绘，分区点位仅用于模拟演示" : water.mapStatus === "pending" ? "真实平面图收到后补充，当前记录按演示分区组织" : "点击分区，查看观察与维护情况";
  const mapSource = mapConfirmed ? "底图已确认 · 三个管理分区；依据用户参考资料重绘，不用于精确定位或面积测算" : water.mapStatus === "reference_draft" ? "依据用户提供的两张参考图重绘，待核实；演示分区不用于真实定位或面积测算" : water.mapStatus === "pending" ? "实际平面图待补充，当前仅按演示分区组织记录" : "非实测示例平面图，分区不表示垃圾精确位置";
  const observations = getObservations(state, waterId, days);
  const stats = summarize(observations);
  let categoryTotal = 0;
  const categoryGradient = CATEGORIES.map(category => {
    const start = stats.reviewed ? categoryTotal / stats.reviewed * 100 : 0;
    categoryTotal += stats.byCategory[category];
    const end = stats.reviewed ? categoryTotal / stats.reviewed * 100 : 0;
    return `${CATEGORY_COLORS[category]} ${start}% ${end}%`;
  }).join(", ");
  const categorySummary = CATEGORIES.map(category => `${LABEL[category]} ${stats.byCategory[category]} 条`).join("，");
  const pendingTasks = state.tasks.filter(t => t.waterId === waterId && t.status === "pending");
  const selectedZone = water.zones.find(z => z.id === zone);
  const zoneRecords = observations.filter(o => o.zoneId === zone);
  const reviewing = state.observations.find(o => o.id === reviewId);

  useEffect(() => {
    setLocalRuntime(["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname));
    try { const selected = localStorage.getItem(preferenceKey); if (WATER_BODIES.some(item => item.id === selected)) setWaterId(selected!); } catch { /* A missing preference does not block database access. */ }
    setPreferenceLoaded(true);
  }, [preferenceKey]);
  useEffect(() => {
    if (!preferenceLoaded) return;
    try { localStorage.setItem(preferenceKey, waterId); } catch { /* The current selection remains available for this session. */ }
  }, [preferenceLoaded, waterId, preferenceKey]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(""), 4500); return () => clearTimeout(timer); }, [toast]);
  useEffect(() => { document.title = `智护碧水 · ${water.name}${staticDemo ? "管理演示" : "管理工作台"}`; }, [water.name, staticDemo]);

  const exportPageBackup = () => {
    const url = URL.createObjectURL(new Blob([storage.exportBackup()], { type: "application/json;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "智护碧水-本页完整备份.json"; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); setToast("已导出本页完整备份");
  };
  const storageStatusLabel = { loading: staticDemo ? "正在载入" : "正在连接", ready: staticDemo ? "浏览器演示就绪" : "已保存", pending: "待保存", saving: "保存中", error: staticDemo ? "仅内存可用" : "保存失败", conflict: "版本冲突", unauthorized: "需要登录" }[storage.status];
  const navigate = (next: Page) => { setPage(next); setMenuOpen(false); window.scrollTo({ top: 0, behavior: "auto" }); };
  const selectWater = (id: string) => {
    const nextWater = WATER_BODIES.find(item => item.id === id);
    if (!nextWater) return;
    setWaterId(id); setZone(null); setSearch(""); setFilter("all"); setCategoryFilter("all"); setReviewId(null);
    setBoatArchiveOpen(false); setUartOpen(false); setUartError(""); setUartZone(nextWater.zones[0]?.id ?? "");
  };
  const openUartImport = () => {
    setUartZone(zone ?? water.zones[0]?.id ?? "");
    setUartError("");
    setUartOpen(true);
  };
  const fillSampleUart = () => {
    setUartError("");
    setUartText([
      "# K230 UART3 GPIO50/51 · 115200 8N1 (trash_detect_uart.py)",
      "TRASH,162,118,bottle,0.91",
      "TRASH,168,121,bottle,0.92",
      "TRASH,174,124,bottle,0.94",
      "TRASH,285,146,cup,0.88",
      "TRASH,291,149,cup,0.90",
      "TRASH,112,210,bottle,0.89",
    ].join("\n"));
  };
  const submitUartImport = () => {
    setUartError("");
    try {
      const result = importUartLog(state, { waterId, zoneId: uartZone || null, rawLog: uartText, defaultCategory: uartCategory, dedupeFrames: uartDedupe });
      setState(result.state);
      setUartOpen(false);
      setUartText("");
      setToast(`已从 K230 串口流导入 ${result.added} 条观察（原始 ${result.rawCount} 帧）`);
    } catch (error) {
      setUartError(error instanceof Error ? error.message : "串口日志解析失败，请检查格式。");
    }
  };
  const openReview = (record: Observation) => { setReviewId(record.id); setReviewCategory(record.category); };
  const exportReport = () => {
    const advice = generateAdvice(water, observations);
    const content = `智护碧水 · 模拟巡查报告\n\n水域：${waterTitle}（${water.profile === "example" ? `${water.type}示例` : "校园实际水域，面积待补充"}）\n统计截止：2026-11-28 18:00（北京时间）\n范围：最近 ${days} 天\n业务数据来源：模拟演示；${areaLabel}\n平面图来源：${mapSource}\n\n识别记录 ${stats.total} 条\n已复核 ${stats.reviewed} 条\n待复核 ${stats.pendingReview} 条\n已确认模拟清理 ${stats.collected} 条\n待处理 ${stats.pending} 条\n\n已复核目标分类（共 ${stats.reviewed} 条）：\n${CATEGORIES.map(category => `${LABEL[category]} ${stats.byCategory[category]} 条`).join("\n")}\n\n${advice.map(a => `${a.title}\n${a.body}\n依据：${a.evidence}`).join("\n\n")}\n\n统计口径：类别按人工复核结果统计；每个事件 ID 计一次，不代表跨任务唯一垃圾件数。未观察区域不做清洁判断，垃圾观察不等同水质评价。\n`;
    const url = URL.createObjectURL(new Blob(["\uFEFF", content], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `${water.name}-模拟报告.txt`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); setToast("模拟报告已导出");
  };
  const visibleRecords = observations.filter(o => (!zone || o.zoneId === zone) && (filter === "all" || (filter === "review" ? !o.reviewed : filter === "collected" ? o.collected : o.reviewed && !o.collected)) && (categoryFilter === "all" || o.category === categoryFilter) && (!search || `${o.id}${LABEL[o.category]}${water.zones.find(z => z.id === o.zoneId)?.name ?? "未分区"}`.includes(search)));

  const recordTable = (records: Observation[], compact = false) => <div className="table-scroll"><table><thead><tr><th>观察目标</th><th>巡查分区</th><th>观察时间</th><th>复核 / 清理状态</th><th><span className="sr-only">操作</span></th></tr></thead><tbody>{records.slice(0, compact ? 4 : records.length).map(o => <tr key={o.id}><td><div className="target-cell"><span className={`target-icon ${o.category}`}><CategoryIcon category={o.category} /></span><span><strong>{LABEL[o.category]}{(o.category === "bottle" || o.category === "cup") && <span className="k230-tag">K230 重点</span>}</strong><small>{o.id}</small></span></div></td><td>{water.zones.find(z => z.id === o.zoneId)?.name ?? "未分区"}</td><td className="number muted">{formatTime(o.observedAt)}</td><td><span className={`badge ${o.collected ? "green" : !o.reviewed ? "orange" : "neutral"}`}>{o.collected ? "已模拟清理" : o.reviewed ? "已复核 · 待清理" : "待人工复核"}</span></td><td><button className="text-button" onClick={() => openReview(o)}>{o.reviewed ? "查看" : "复核"}</button></td></tr>)}</tbody></table>{!records.length && <Empty text="当前筛选范围内没有观察记录" detail="没有记录表示信息不足，不能据此判断水域清洁。" />}</div>;

  return <div className="app-shell">
    <a className="skip-link" href="#main-content">跳转到主要内容</a>
    {menuOpen && <button className="sidebar-backdrop" aria-label="关闭导航" onClick={() => setMenuOpen(false)} />}
    <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
      <a className="brand" href="#" onClick={e => { e.preventDefault(); navigate("overview"); }}><span className="brand-mark"><Waves size={27} strokeWidth={1.7} /></span><span>智护碧水<small>水域环境管理平台</small></span></a>
      <div className="workspace-label">水域管理工作台</div>
      <nav aria-label="主要导航">{NAV.map(item => <button key={item.id} className={`nav-item ${page === item.id ? "active" : ""}`} onClick={() => navigate(item.id)} aria-current={page === item.id ? "page" : undefined}><item.icon size={20} strokeWidth={1.7} /><span>{item.label}</span>{item.id === "tasks" && pendingTasks.length > 0 && <span className="nav-count">{pendingTasks.length}</span>}</button>)}</nav>
      <div className="sidebar-illustration" aria-hidden="true"><Waves size={112} strokeWidth={.45} /><span>让每一片水域<br />都被温柔照看。</span></div>
      <div className="sidebar-bottom"><div className="demo-side"><span className="pulse-dot" /><strong>{staticDemo ? "访客演示空间" : "模拟演示空间"}</strong><small>{staticDemo ? "仅当前浏览器保存" : "独立数据 · 可重复演示"}</small></div><button onClick={() => navigate("settings")} className="profile"><span className="avatar">{staticDemo ? "访" : "管"}</span><span>{staticDemo ? "访客演示" : "已授权管理员"}<small>{staticDemo ? "仅当前浏览器保存" : localRuntime ? "本地工作空间" : "云端管理空间"}</small></span><Settings2 size={17} /></button><div className="admin-account-links">{staticDemo ? <><a href="./public.html">项目总览</a><a href="./boat.html">整船 3D</a><a href="./lake.html">柳湖观察</a></> : <><a href={publicHref} target="_blank" rel="noopener noreferrer">公众首页</a><a href="/signout-with-chatgpt?return_to=%2F" target="_top">退出登录</a></>}</div></div>
    </aside>
    <div className="main-shell">
      <header className="topbar global-topbar">
        <div className="topbar-left">
          <button className="icon-button mobile-menu" aria-label="打开导航" onClick={() => setMenuOpen(true)}><Menu size={22} /></button>
          <div className="global-water-control">
            <span className="global-water-icon"><MapPin size={20} /></span>
            <label><span>管理水域 · 全局切换</span><select aria-label="选择管理水域" aria-describedby="global-water-help" value={waterId} disabled={!loaded} onChange={e => selectWater(e.target.value)}>{WATER_BODIES.map(w => <option key={w.id} value={w.id}>{w.organization ? `${w.organization} · ${w.name}` : `${w.name} · ${w.type}示例`}</option>)}</select></label>
            <ChevronDown size={16} />
          </div>
          <span id="global-water-help" className="sr-only">此选择应用于水域总览、垃圾观察、清理任务、管理建议和公众提示，并在刷新后保留。</span>
          <div className="breadcrumb"><span className="breadcrumb-slash">/</span><strong>{NAV.find(n => n.id === page)?.label}</strong></div>
        </div>
        <div className="topbar-right">{staticDemo ? <><a className="admin-public-link is-secondary" href="./public.html">项目总览</a><a className="admin-public-link is-3d" href="./boat.html"><Box size={14} />整船 3D</a><a className="admin-public-link is-secondary" href="./lake.html">柳湖观察</a></> : <a className="admin-public-link" href={publicHref} target="_blank" rel="noopener noreferrer">公众首页</a>}<span className="demo-pill"><Droplets size={14} />模拟业务数据</span><span className="top-date number">2026.11.28</span><span className="top-avatar">{staticDemo ? "访" : "管"}</span></div>
      </header>
      <main id="main-content" className="main-content">
        <div className="page-heading"><div><h1>{NAV.find(n => n.id === page)?.label}</h1><p>{({ overview: "从观察到行动，掌握水域的每一点变化。", observations: "让每条观察可追溯，让每次判断有依据。", tasks: "连接观察与行动，记录每一次模拟清理。", advice: "依据当前观察生成建议，把发现变成下一步行动。", notices: "把守护水域的心意，变成人人可做的小事。", settings: "可复现的演示数据，为每一次展示做好准备。" })[page]}</p></div><button className="button secondary" disabled={!loaded} onClick={exportReport}><ArrowDownToLine size={17} />导出模拟报告</button></div>
        <div className="filter-bar water-scope-bar">
          <div className="water-context-summary" aria-live="polite" aria-atomic="true"><strong>{waterTitle}</strong><span>{water.profile === "real_pending" ? `校园实际水域 · ${mapConfirmed ? "底图已确认 · 三个管理分区" : water.mapStatus === "reference_draft" ? "参考平面图待核实" : "平面图待补充"}` : `${water.type}示例水域`}<span className="context-separator">/</span>{areaLabel}</span></div>
          <div className="period-select"><span>统计时段</span><select aria-label="统计时段" value={days} onChange={e => setDays(Number(e.target.value))}><option value={1}>当日</option><option value={3}>近 3 天</option><option value={7}>近 7 天</option></select><ChevronDown size={15} /></div>
        </div>
        <p className="water-scope-note">{page === "settings" ? `回放与观察导出使用${water.name}；完整备份、恢复与操作历史覆盖全部水域。` : `当前页面仅展示${water.name}的${page === "overview" ? "水域概况与管理数据" : NAV.find(n => n.id === page)?.label}；切换顶部管理水域，各功能同步切换。`}</p>
        <section className={`storage-bar storage-${storage.status}`} aria-label="数据保存状态">
          <div className="storage-copy"><Database size={19} aria-hidden="true" /><div><div className="storage-heading"><strong>{staticDemo ? "仅当前浏览器保存" : localRuntime ? "本地 D1 数据存储" : "数据存储"}</strong><span>{storageStatusLabel}</span>{storage.status === "ready" && storage.updatedAt && <small>更新于 {formatTime(storage.updatedAt)}</small>}</div><p role="status" aria-live="polite">{storage.message}</p></div></div>
          <div className="storage-actions">
            {!staticDemo && storage.status === "unauthorized" && <a className="button primary" href="/signin-with-chatgpt?return_to=%2Fadmin" target="_top">登录并连接数据存储</a>}
            {(storage.status === "error" || storage.status === "unauthorized" || storage.status === "pending") && <button className="button secondary" onClick={() => void storage.retry()}>{loaded ? "重试保存" : "重新连接"}</button>}
            {!staticDemo && storage.status === "conflict" && <button className="button secondary" onClick={() => setLoadDatabaseOpen(true)}>载入数据库版本</button>}
            {(storage.hasPending || storage.status === "conflict" || (loaded && storage.status === "error")) && <button className="button secondary" onClick={exportPageBackup}><ArrowDownToLine size={16} />导出本页备份</button>}
          </div>
        </section>
        {!loaded ? <div className="loading-state" role="status">{storage.status === "unauthorized" ? "登录后载入你的演示数据；原有浏览器备份会保留。" : storage.status === "loading" ? "正在载入演示空间…" : "数据尚未载入。请使用上方的重试或恢复操作。"}</div> : <>
        {page === "overview" && <>
          <div className="stats-grid">
            <Stat label="观察记录" value={stats.total} unit="条" icon={<Search />} foot={`近 ${days} 天 · 按事件 ID 去重`} color="blue" />
            <Stat label="待人工复核" value={stats.pendingReview} unit="条" icon={<ShieldCheck />} foot="确认类别，让统计更可靠" color="orange" onClick={() => { setFilter("review"); setCategoryFilter("all"); setZone(null); navigate("observations"); }} />
            <Stat label="已确认模拟清理" value={stats.collected} unit="条" icon={<CheckCheck />} foot="清理独立确认 · 历史记录保留" color="teal" />
            <Stat label="待处理记录" value={stats.pending} unit="条" icon={<ClipboardCheck />} foot="包含待复核与待清理记录" color="violet" />
          </div>
          <div className="overview-primary"><section className="panel map-panel"><div className="panel-header"><div><h2><MapPin size={19} />水域巡查地图</h2><p>{mapDescription}</p></div><span className="badge blue">{mapLabel}</span></div><WaterMap water={water} observations={observations} selectedZone={zone} onSelectZone={id => setZone(id === zone ? null : id)} />
            <div className="map-bottom">{selectedZone ? <><div><strong>{selectedZone.name}</strong><span>{!selectedZone.observed ? "尚未观察 · 状况未知" : zoneRecords.length ? `${zoneRecords.length} 条观察 · ${zoneRecords.filter(o => !o.collected).length} 条待处理` : "本时段无目标记录，详见巡查覆盖口径"}</span></div><button className="text-button" onClick={() => { setFilter("all"); setCategoryFilter("all"); navigate("observations"); }}>查看分区记录</button></> : <><div><span className="map-foot-dot" /><span>{mapConfirmed ? "底图已确认 · 三个管理分区；观察记录为模拟数据" : water.mapStatus === "reference_draft" ? "参考底图待核实 · 分区位置为演示" : water.mapStatus === "pending" ? `演示分区待与${water.name}真实平面图对应` : "分区级观察示意，不表示垃圾精确位置"}</span></div><span className="muted">{mapConfirmed || water.mapStatus === "reference_draft" ? "非测绘成果" : water.mapStatus === "pending" ? "资料待补充" : "非实测地图"}</span></>}</div>
          </section><aside className="overview-aside"><section className="panel action-panel"><div className="panel-header"><h2>待办事项 <span className="count-label">{stats.pendingReview > 0 ? pendingTasks.length + 1 : pendingTasks.length}</span></h2><ClipboardCheck size={19} className="muted" /></div>{stats.pendingReview > 0 && <button className="action-item" onClick={() => { setFilter("review"); setCategoryFilter("all"); setZone(null); navigate("observations"); }}><span className="action-icon orange"><ShieldCheck size={20} /></span><span><strong>复核疑似观察目标</strong><small>{stats.pendingReview} 条记录等待确认类别</small><span className="mini-tag orange">待复核</span></span></button>}{pendingTasks.slice(0,2).map(t => <button className="action-item" key={t.id} onClick={() => navigate("tasks")}><span className="action-icon teal"><ClipboardCheck size={20} /></span><span><strong>{t.title}</strong><small>{t.observationIds.length} 条关联观察记录</small><span className="mini-tag teal">待模拟清理</span></span></button>)}{!pendingTasks.length && !stats.pendingReview && <Empty text="当前待办已完成" />}<button className="all-tasks" onClick={() => navigate("tasks")}>查看全部清理任务</button></section><section className="boat-card"><div className="boat-head"><span className="boat-icon"><Ship size={22} /></span><div><strong>{water.boat.name}</strong><small>{water.id === "campus" ? `360mm 双体无人船 · ${water.boat.id}` : `模拟船只 · ${water.boat.id}`}</small></div><span className={`badge ${water.boat.status === "离线" ? "neutral" : "green"}`}>{water.boat.status}</span></div>{water.id === "campus" && <><button type="button" className="boat-preview boat-preview-btn" onClick={() => { setBoatView("3d"); setBoatArchiveOpen(true); }} aria-label="打开碧水 01 号 3D 交互模型与实船档案"><img src="./boat/defense-boat.jpg" alt="碧水 01 号双泡沫浮体清洁船三维装配预览" /><span className="boat-preview-tag"><Box size={13} />点击旋转查看 3D 整船</span></button><div className="boat-specs-pills"><span>K230 视觉</span><span>3×AJ-SR04M</span><span>MPU6050 保护</span><span>被动滤网</span></div></>}<div className="boat-details"><span>示例电量 <strong>{water.boat.battery === null ? "未知" : `${water.boat.battery}%`}</strong></span><span>定位方式 <strong>人工分区</strong></span></div>{water.boat.battery !== null && <div className="boat-battery-track" aria-hidden="true"><div className="boat-battery-fill" style={{ width: `${water.boat.battery}%` }} /></div>}<div className="boat-foot"><span><Radio size={14} />{water.boat.status === "离线" ? "离线不代表水域没有垃圾" : "状态为模拟值，未连接真实设备"}</span>{water.id === "campus" && <div className="boat-foot-actions"><button type="button" className="boat-action-btn" onClick={() => { setBoatView("3d"); setBoatArchiveOpen(true); }}><Box size={13} />3D 档案</button>{staticDemo && <a className="boat-action-link" href="./boat.html">全屏展厅</a>}</div>}</div></section></aside></div>
          <div className="analytics-grid"><section className="panel trend-panel"><div className="panel-header"><div><h2>观察与清理趋势</h2><p>固定模拟巡查样本 · 单位：条</p></div><div className="chart-legend"><span><i className="legend-teal" />观察记录</span><span><i className="legend-blue" />已模拟清理</span></div></div><TrendChart observations={observations} days={days} /></section><section className="panel category-panel"><div className="panel-header"><div><h2>已复核目标分类</h2><p>样本量 {stats.reviewed} 条 · 当前统计时段</p></div></div>{stats.reviewed ? <div className="category-content category-content-expanded">
            <div className="donut" style={{ background: `conic-gradient(${categoryGradient})` }} role="img" aria-label={`已复核 ${stats.reviewed} 条；${categorySummary}`}><div><strong className="number">{stats.reviewed}</strong><span>已复核 / 条</span></div></div>
            <div className="category-key">{CATEGORIES.map(category => <div key={category}><i style={{ background: CATEGORY_COLORS[category] }} /><span>{LABEL[category]}</span><strong className="number">{stats.byCategory[category]}</strong><small>{Math.round(stats.byCategory[category] / stats.reviewed * 100)}%</small></div>)}</div>
          </div> : <Empty text="无有效分类样本" detail="完成目标复核后，六类数量与占比会同步显示。" />}<p className="category-note">仅统计已复核记录，六类合计等于样本量。</p></section></div>
          <section className="panel records-panel"><div className="panel-header"><div><h2>最近观察记录</h2><p>支持类别复核与独立清理确认</p></div><button className="text-button" onClick={() => { setZone(null); setFilter("all"); setCategoryFilter("all"); navigate("observations"); }}>全部记录</button></div>{recordTable(observations, true)}</section>
        </>}
        {page === "observations" && <section className="panel"><div className="panel-header"><div><h2>观察记录 <span className="count-label">{visibleRecords.length}</span></h2><p>K230 机载视觉优先识别瓶/杯目标，其余类别由人工巡检复核补充</p></div><div className="panel-header-actions"><button type="button" className="button secondary" disabled={state.observations.length >= DEMO_MAX_OBSERVATIONS} onClick={openUartImport}><Terminal size={16} />导入 K230 串口日志</button><button className="button primary" disabled={state.observations.length >= DEMO_MAX_OBSERVATIONS} title={state.observations.length >= DEMO_MAX_OBSERVATIONS ? "演示记录已达到容量上限，请导出备份后重置" : undefined} onClick={() => { setState(s => s.observations.length >= DEMO_MAX_OBSERVATIONS ? s : addSimulation(s, waterId)); setToast(staticDemo ? "模拟观察已添加（保存在当前浏览器）" : "观察已更新，等待保存"); }}><Plus size={17} />添加模拟观察</button></div></div><div className="record-filters record-filters-expanded">
            <div className="segmented" role="group" aria-label="筛选处理状态">{[["all", "全部状态"], ["review", "待复核"], ["pending", "待清理"], ["collected", "已清理"]].map(([id, label]) => <button key={id} className={filter === id ? "selected" : ""} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}</div>
            <label className="record-select"><span>目标类别</span><select className="plain-select" aria-label="筛选目标类别" value={categoryFilter} onChange={e => setCategoryFilter(e.target.value as Category | "all")}><option value="all">全部类别</option>{CATEGORIES.map(category => <option key={category} value={category}>{LABEL[category]}</option>)}</select></label>
            <label className="record-select"><span>巡查分区</span><select className="plain-select" aria-label="筛选分区" value={zone ?? ""} onChange={e => setZone(e.target.value || null)}><option value="">全部分区</option>{water.zones.map(z => <option value={z.id} key={z.id}>{z.name}</option>)}</select></label>
            <label className="search-box"><Search size={17} /><input aria-label="搜索观察记录" placeholder="搜索编号、类别或分区" value={search} onChange={e => setSearch(e.target.value)} /></label>
          </div>{recordTable(visibleRecords)}<div className="panel-foot">目标类别与复核、清理状态分别筛选。观察时间统一使用北京时间。</div></section>}
        {page !== "overview" && page !== "observations" && <WorkPages page={page} state={state} setState={setState} water={water} observations={observations} days={days} notify={setToast} navigate={navigate} onRestore={restored => setState(restored)} onReset={() => setResetOpen(true)} staticDemo={staticDemo} />}
        {!staticDemo && (page === "notices" || page === "settings") && <PublicationPanel state={state} sourceRevision={storage.revision} workspaceId={storage.workspaceId} ready={storage.status === "ready" && !storage.hasPending} />}
        {staticDemo && (page === "notices" || page === "settings") && <p className="work-footnote">演示操作只影响当前浏览器；云端不保存。公众首页展示固定示例内容。</p>}
        </>}
        <footer className="workspace-footer"><span><Waves size={16} />智护碧水 · 守护身边的每一片清澈</span><span>{water.profile === "real_pending" ? `校园水域名称已确认；${mapConfirmed ? "底图已确认 · 三个管理分区；面积待补充" : water.mapStatus === "reference_draft" ? "平面图据参考资料重绘、待核实；面积待补充" : "面积、平面图待补充"}；业务记录与船只状态为模拟数据` : "当前水域、面积、观察及船只状态均为示例数据"}</span></footer>
      </main>
    </div>
    {toast && <div className="toast" role="status"><Check size={18} /><span>{toast}</span><button aria-label="关闭提示" onClick={() => setToast("")}><X size={16} /></button></div>}
    {reviewing && <Modal title="观察记录复核" onClose={() => setReviewId(null)}><div className="review-evidence"><span><CategoryIcon category={reviewing.category} /></span><strong>模拟目标示意</strong><small>K230 机载视觉优先识别瓶/杯 · 当前未上传实拍帧</small></div><div className="review-meta"><span>事件编号</span><code>{reviewing.id}</code><span>当前类别</span><strong>{LABEL[reviewing.category]}</strong><span>模拟置信度</span><strong>{(reviewing.confidence * 100).toFixed(0)}%</strong><span>观察时间</span><strong>{formatTime(reviewing.observedAt)}</strong><span>当前状态</span><strong>{reviewing.collected ? "已确认模拟清理" : reviewing.reviewed ? "已复核" : "待复核"}</strong></div><label className="field-label" htmlFor="review-category">确认目标类别</label><select className="review-select" id="review-category" value={reviewCategory} onChange={e => setReviewCategory(e.target.value as Category)}>{CATEGORIES.map(category => <option key={category} value={category}>{LABEL[category]}{category === "unknown" ? " / 仍需核实" : ""}</option>)}</select><p className="muted review-note">复核更改会保存中文操作记录，并重新计算分类统计。</p><div className="modal-actions"><button className="button secondary" onClick={() => setReviewId(null)}>取消</button><button className="button primary" onClick={() => {setState(s => reviewObservation(s,reviewing.id,reviewCategory)); setReviewId(null); setToast(staticDemo ? "复核结果已保存并更新统计" : "复核已更新，统计已重新计算；等待保存");}}>保存复核结果</button></div></Modal>}
    {boatArchiveOpen && <Modal title="碧水 01 号 · 实船结构与感知档案" onClose={() => setBoatArchiveOpen(false)}>
      <div className="boat-archive-tabs" role="tablist" aria-label="切换实船视图">
        <button type="button" role="tab" aria-selected={boatView === "3d"} className={boatView === "3d" ? "active" : ""} onClick={() => setBoatView("3d")}>3D 交互模型</button>
        <button type="button" role="tab" aria-selected={boatView === "perspective"} className={boatView === "perspective" ? "active" : ""} onClick={() => setBoatView("perspective")}>整船透视装配</button>
        <button type="button" role="tab" aria-selected={boatView === "exploded"} className={boatView === "exploded" ? "active" : ""} onClick={() => setBoatView("exploded")}>核心舱爆炸视图</button>
      </div>
      {boatView === "3d" ? (
        <div className="boat-archive-3d">
          <BoatModelViewer compact initialAutoRotate={false} />
        </div>
      ) : (
        <figure className="boat-archive-figure">
          <img src={boatView === "perspective" ? "./boat/bishui-01-perspective.jpg" : "./boat/bishui-01-exploded.jpg"} alt={boatView === "perspective" ? "碧水 01 号整船船头透视装配图" : "碧水 01 号双体船体与防水核心舱爆炸分解图"} />
          <figcaption>{boatView === "perspective" ? "360 mm 双泡沫浮体 + 防水核心舱 + 双推进器 + 船底被动滤网" : "模块化跨浮体横梁、成品防水盒核心舱、K230 视觉与主控栈"}</figcaption>
        </figure>
      )}
      <div className="boat-archive-specs">
        <div className="boat-archive-spec"><span>主控与姿态保护</span><strong>STM32F103C8T6 + MPU6050 倾角限推力停机 + 0.96″ OLED</strong></div>
        <div className="boat-archive-spec"><span>视觉识别链路</span><strong>WonderMK K230 (YOLOv8) · 瓶/杯目标 ≤10Hz 输出 TRASH,&lt;x&gt;,&lt;y&gt;</strong></div>
        <div className="boat-archive-spec"><span>近岸避障与收集</span><strong>前/左/右 3×AJ-SR04M 超声波 + 船底可拆卸被动滤网</strong></div>
        <div className="boat-archive-spec"><span>定位与作业闭环</span><strong>无机载 GPS · 岸边按 A/B/C 分区投放、回收并导出核录</strong></div>
      </div>
      <div className="boat-archive-disclaimer">说明：以上结构与传感规格对应 RubbishShip 实船当前工程方案；工作台中的电量（{water.boat.battery ?? 0}%）与“巡查中”状态仍为演示模拟值，未直连无线图传或云端遥测。</div>
      <div className="modal-actions">{staticDemo && <a className="button secondary" href="./boat.html"><Box size={15} />打开全屏 3D 展厅</a>}<button type="button" className="button primary" onClick={() => setBoatArchiveOpen(false)}>关闭档案</button></div>
    </Modal>}
    {uartOpen && <Modal title="导入 K230 串口识别日志" onClose={() => setUartOpen(false)}>
      <p className="muted" style={{ marginBottom: "14px", fontSize: "0.875rem" }}>支持解析实船 <code>trash_detect_uart.py</code> 输出的 <code>TRASH,&lt;x&gt;,&lt;y&gt;</code> 串口帧，自动汇总为当前水域的待复核观察记录。</p>
      <div className="uart-form-grid">
        <label className="uart-form-field"><span>投放巡查分区</span><select className="plain-select" value={uartZone} onChange={e => setUartZone(e.target.value)}>{water.zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}<option value="">暂不标注分区</option></select></label>
        <label className="uart-form-field"><span>默认识别类别</span><select className="plain-select" value={uartCategory} onChange={e => setUartCategory(e.target.value as "bottle" | "cup")}><option value="bottle">瓶子（bottle）</option><option value="cup">杯子（cup）</option></select></label>
      </div>
      <label className="uart-checkbox"><input type="checkbox" checked={uartDedupe} onChange={e => setUartDedupe(e.target.checked)} />合并连续追踪帧（自动去重 10Hz 相邻坐标漂浮目标）</label>
      <div className="uart-textarea-head">
        <label className="field-label" htmlFor="uart-log-input" style={{ marginBottom: 0 }}>粘贴或上传串口日志</label>
        <div className="uart-textarea-actions">
          <button type="button" className="text-button" onClick={fillSampleUart}>填入实船串口示例</button>
          <button type="button" className="text-button" onClick={() => uartFileRef.current?.click()}><Upload size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: "4px" }} />读取文本文件</button>
          <input ref={uartFileRef} type="file" accept=".txt,.log,.csv,text/plain" hidden onChange={async e => { const f = e.target.files?.[0]; if (f) { setUartError(""); setUartText(await f.text()); } e.target.value = ""; }} />
        </div>
      </div>
      <textarea id="uart-log-input" className="uart-textarea" placeholder={"TRASH,162,118\nTRASH,168,121\nTRASH,285,146,cup,0.91"} value={uartText} onChange={e => setUartText(e.target.value)} />
      {uartError && <div className="uart-error" role="alert">{uartError}</div>}
      <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setUartOpen(false)}>取消</button><button type="button" className="button primary" onClick={submitUartImport}>解析并导入观察</button></div>
    </Modal>}
    {loadDatabaseOpen && <Modal title="载入数据库版本？" onClose={() => setLoadDatabaseOpen(false)}><p>这会放弃本页尚未保存的修改，并载入当前登录工作空间的数据库内容。建议先导出本页完整备份；读取失败时，本页内容仍会保留。</p><div className="modal-actions"><button className="button secondary" onClick={exportPageBackup}>先导出本页备份</button><button className="button secondary" onClick={() => setLoadDatabaseOpen(false)}>取消</button><button className="button primary" onClick={() => { setLoadDatabaseOpen(false); setReviewId(null); void storage.loadDatabaseVersion(); }}>确认载入数据库版本</button></div></Modal>}
    {resetOpen && <Modal title="恢复初始演示数据？" onClose={() => setResetOpen(false)}><p>{staticDemo ? "当前浏览器中的模拟观察、清理结果和提示语将恢复初始示例。需要留存时，请先导出完整备份。" : "当前工作空间的模拟观察、清理结果和提示语将恢复初始状态，并排队保存到数据库。需要留存时，请先导出完整备份。"}</p><div className="modal-actions"><button className="button secondary" onClick={() => setResetOpen(false)}>保留当前数据</button><button className="button danger" onClick={() => { setState(staticDemo && initialState ? initialState : createInitialState()); setResetOpen(false); setZone(null); setToast(staticDemo ? "初始示例已载入（保存在当前浏览器）" : "初始演示数据已载入，等待保存到数据库"); }}>确认恢复</button></div></Modal>}
  </div>;
}

function Stat({ label, value, unit, icon, foot, color, onClick }: { label:string; value:number; unit:string; icon:React.ReactNode; foot:string; color:string; onClick?:()=>void }) { return <div className={`stat-card ${onClick ? "clickable" : ""}`} data-accent={color}>{onClick && <button className="stat-hit" onClick={onClick} aria-label={`查看${label}`} />}<div className="stat-top"><span>{label}</span><span className={`stat-icon ${color}`}>{icon}</span></div><div className="stat-value"><strong className="number">{value.toString().padStart(2,"0")}</strong><span>{unit}</span></div><div className="stat-foot">{foot}</div></div>; }
function Empty({text,detail}:{text:string;detail?:string}) { return <div className="empty-state"><Droplets size={28} /><strong>{text}</strong>{detail && <p>{detail}</p>}</div>; }
function BottleIcon(){return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M9 3h6M10 3v5l-3 4v8c0 1 1 2 2 2h6c1 0 2-1 2-2v-8l-3-4V3M7 14h10M7 18h10" /></svg>;}
function CupIcon(){return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M5 7h14l-2 14H7L5 7ZM4 4h16M8 4l1-2h6l1 2M6 11h12" /></svg>;}
function CategoryIcon({ category }: { category: Category }) {
  if (category === "bottle") return <BottleIcon />;
  if (category === "cup") return <CupIcon />;
  if (category === "leaf") return <Leaf size={22} strokeWidth={1.6} aria-hidden="true" />;
  if (category === "plastic") return <Package size={22} strokeWidth={1.6} aria-hidden="true" />;
  if (category === "paper") return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="m8 3 7 1 5 5-1 9-6 4-8-4-3-7 6-8Z" /><path d="m8 3 2 7 7-2-4 7 6 3M2 11l8-1-5 8m5-8 3 5-1 7" /></svg>;
  return <CircleHelp size={22} strokeWidth={1.6} aria-hidden="true" />;
}
function TrendChart({observations,days}:{observations:Observation[];days:number}) {
  const values = trend(observations, days);
  const max = Math.max(4, ...values.map(v => v.total));
  return <div className="trend-chart">
    <div className="trend-bars-grid" style={{ gridTemplateColumns: `repeat(${values.length}, minmax(0, 1fr))` }} role="img" aria-label={values.map(v => `${v.label}观察${v.total}条，已模拟清理${v.collected}条`).join("；")}>
      {values.map(v => <div className="trend-bar-col" key={v.date} title={`${v.label}：观察 ${v.total} 条，已模拟清理 ${v.collected} 条`}>
        <span className="trend-bar-value">{v.total}</span>
        <div className="trend-bar-pair" aria-hidden="true">
          <i className="trend-bar-total" style={{ height: `${Math.max(4, Math.round(v.total / max * 100))}%` }} />
          <i className="trend-bar-collected" style={{ height: `${v.collected > 0 ? Math.max(4, Math.round(v.collected / max * 100)) : 0}%` }} />
        </div>
        <span className="trend-bar-date">{v.label}</span>
        <span className="trend-bar-sub">已清 {v.collected}</span>
      </div>)}
    </div>
    <p>清理数按原观察日期归组，表示这些记录当前已确认清理的数量。</p>
  </div>;
}
function Modal({title,onClose,children}:{title:string;onClose:()=>void;children:React.ReactNode}) { const ref=useRef<HTMLDialogElement>(null); useEffect(()=>{const dialog=ref.current; dialog?.showModal(); return ()=>dialog?.close();},[]);return <dialog ref={ref} className="modal" aria-label={title} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===ref.current)onClose();}}><div className="modal-heading"><h2>{title}</h2><button className="icon-button" aria-label="关闭对话框" onClick={onClose}><X size={20}/></button></div><div className="modal-body">{children}</div></dialog>;}
