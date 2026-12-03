import { useMemo, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ArrowUpRight,
  Box,
  CheckCircle2,
  Cpu,
  Crosshair,
  Download,
  FileText,
  Layers,
  LayoutDashboard,
  MapPin,
  Radio,
  ShieldAlert,
  Sparkles,
  Terminal,
  Upload,
  Waves,
} from "lucide-react";
import { BoatModelViewer } from "../components/boat-model-viewer";
import { parseK230Log, type K230Frame } from "../lib/k230-log.ts";
import { CATEGORY_LABELS, DEMO_END, WATER_BODIES } from "../lib/demo";
import { createPublicSnapshot } from "../lib/public-snapshot";
import { createStaticDemoState } from "./demo-seed";
import { DefenseHeader } from "./defense-header";
import "./defense.css";

const categoryLabels = { bottle: "塑料瓶 (bottle)", cup: "纸杯 / 饮品杯 (cup)" } as const;
const shortCategoryLabels = { bottle: "瓶子", cup: "杯子" } as const;

const SAMPLE_K230_LOG = [
  "# 碧水 01 号 · K230 UART3 (GPIO50/51 · 115200 8N1) 实船巡查样例",
  "[2026-12-03 14:28:12+08:00] TX,TRASH,138,142,bottle,score=0.91",
  "[2026-12-03 14:28:13+08:00] TX,TRASH,146,136,bottle,score=0.93",
  "[2026-12-03 14:28:14+08:00] TX,TRASH,158,124,bottle,score=0.95",
  "[2026-12-03 14:28:20+08:00] NO_TARGET (no UART frame sent)",
  "[2026-12-03 14:28:26+08:00] TX,TRASH,244,162,cup,score=0.87",
  "[2026-12-03 14:28:27+08:00] TX,TRASH,231,154,cup,score=0.89",
  "[2026-12-03 14:28:35+08:00] TX,TRASH,104,186,bottle,score=0.88",
].join("\n");

const HARDWARE_SPECS = [
  { icon: Layers, label: "船体结构", value: "360 mm 双泡沫浮体", detail: "防水核心舱 + 船底可拆卸被动滤网" },
  { icon: Cpu, label: "视觉感知", value: "K230 · YOLOv8", detail: "瓶/杯目标 ≤10Hz 输出 TRASH,x,y" },
  { icon: ShieldAlert, label: "主控保护", value: "STM32 + MPU6050", detail: "倾角限推力保护 + 0.96″ OLED 屏显" },
  { icon: Radio, label: "近岸避障", value: "3×AJ-SR04M 超声", detail: "前 / 左 / 右三向防撞，人工分区投放" },
] as const;

const WORKFLOW_STEPS = [
  { step: "01", title: "人工按区投放", desc: "无机载 GPS 依赖，沿北化柳湖 A/B/C 分区下水巡查，部署轻便低成本。" },
  { step: "02", title: "K230 视觉趋近", desc: "机载视觉识别漂浮瓶/杯输出坐标帧，STM32 结合三向超声完成趋近与避障。" },
  { step: "03", title: "被动滤网收拢", desc: "双浮体导流槽配合船底被动滤网顺势打捞，靠岸后一键拆网倾倒清理。" },
  { step: "04", title: "日志核录与公示", desc: "导入 K230 串口日志完成人工复核与任务闭环，向校内公众透明展示维护进展。" },
] as const;

const snapshot = createPublicSnapshot(createStaticDemoState(), DEMO_END);
const campusWater = WATER_BODIES.find((w) => w.id === "campus") ?? WATER_BODIES[0];
const campusSnapshot = snapshot.waters.find((w) => w.waterId === campusWater.id);

function DefensePage() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [log, setLog] = useState("");
  const [result, setResult] = useState<{ frames: K230Frame[]; source: string } | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  function readLog(text: string, source: string) {
    const frames = parseK230Log(text);
    if (frames.length > 0) {
      setResult({ frames, source });
      setSelectedIndex(frames.length - 1);
      setError("");
    } else {
      setResult(null);
      setError("未找到 K230 识别帧。请检查日志中是否有 TRASH,x,y 或 TX,TRASH,... 输出。");
    }
  }

  function submitLog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    readLog(log, "手动粘贴日志");
  }

  function loadSample() {
    setLog(SAMPLE_K230_LOG);
    readLog(SAMPLE_K230_LOG, "实船巡查样例日志（可替换为真机导出文件）");
  }

  async function processFile(file: File | undefined) {
    if (!file) return;
    try {
      const text = await file.text();
      setLog(text);
      readLog(text, file.name);
    } catch {
      setResult(null);
      setError("无法读取日志文件。可将文本复制到输入框后点击解析。");
    }
  }

  async function openLogFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    await processFile(file);
  }

  function onDropFile(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    void processFile(file);
  }

  function exportCsv() {
    if (!result) return;
    const header = "序号,类别,置信度,X坐标(px),Y坐标(px),采集时间,原始输出";
    const rows = result.frames.map((f, i) =>
      [
        i + 1,
        f.category ? shortCategoryLabels[f.category] : "未标注",
        f.confidence ?? "",
        f.x,
        f.y,
        f.timestamp ?? "",
        `"${f.raw.replaceAll('"', '""')}"`,
      ].join(","),
    );
    const blob = new Blob(["\uFEFF", [header, ...rows].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "bishui-01-k230-frames.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const activeFrame = result ? result.frames[Math.min(selectedIndex, result.frames.length - 1)] : null;

  const stats = useMemo(() => {
    if (!result) return null;
    const bottles = result.frames.filter((f) => f.category === "bottle").length;
    const cups = result.frames.filter((f) => f.category === "cup").length;
    const scores = result.frames.map((f) => (f.confidence ? Number(f.confidence) : NaN)).filter(Number.isFinite);
    const avgScore = scores.length ? `${(scores.reduce((a, b) => a + b, 0) / scores.length * 100).toFixed(1)}%` : "缺失";
    const maxX = Math.max(320, ...result.frames.map((f) => Number(f.x) || 0));
    const maxY = Math.max(240, ...result.frames.map((f) => Number(f.y) || 0));
    const canvasW = maxX > 320 ? 640 : 320;
    const canvasH = maxY > 240 ? 480 : 240;
    return { bottles, cups, avgScore, canvasW, canvasH };
  }, [result]);

  const topCategories = useMemo(() => {
    if (!campusSnapshot) return [];
    const byCat = campusSnapshot.summary.byCategory;
    return (Object.keys(byCat) as Array<keyof typeof byCat>)
      .map((key) => ({ key, label: CATEGORY_LABELS[key], count: byCat[key] }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);
  }, []);

  return (
    <div className="defense-page">
      <DefenseHeader page="logs" />

      {/* Hero Section: Direct 3D Showcase + Core Hardware Identity */}
      <section className="hero-band">
        <div className="defense-width hero-grid">
          <div className="hero-copy">
            <span className="hero-badge">
              <Sparkles size={14} aria-hidden="true" />
              北京化工大学 · 碧水 01 号实船答辩与监测平台
            </span>
            <h1>让每一片校园湖面，都有看得见的智能守护</h1>
            <p className="hero-lead">
              围绕 <strong>360 mm 双浮体水面清洁船「碧水 01 号」</strong> 构建的轻量化运维与答辩展示系统。
              集<strong>整船 3D 结构交互</strong>、<strong>K230 实船识别日志核验</strong>与<strong>北化柳湖巡查闭环</strong>于一体。
            </p>

            <div className="hero-actions">
              <a className="defense-button is-hero-primary" href="./index.html">
                <LayoutDashboard size={17} aria-hidden="true" />
                体验管理工作台
              </a>
              <a className="defense-button is-hero-secondary" href="./boat.html">
                <Box size={17} aria-hidden="true" />
                全屏 3D 结构拆解
              </a>
              <a className="defense-button is-hero-ghost" href="#k230-lab">
                <Terminal size={16} aria-hidden="true" />
                实船日志核验
              </a>
            </div>

            <div className="spec-grid" aria-label="碧水 01 号核心硬件规格">
              {HARDWARE_SPECS.map((spec) => (
                <div className="spec-tile" key={spec.label}>
                  <span className="spec-icon" aria-hidden="true">
                    <spec.icon size={17} />
                  </span>
                  <div>
                    <small>{spec.label}</small>
                    <strong>{spec.value}</strong>
                    <span>{spec.detail}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="hero-viewer-card">
            <div className="hero-viewer-head">
              <div>
                <span className="eyebrow">交互式三维整船模型</span>
                <h2>碧水 01 号 · 实船装配预览</h2>
              </div>
              <a className="inline-link" href="./boat.html">
                部件导览 <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            </div>
            <BoatModelViewer compact initialAutoRotate />
          </div>
        </div>
      </section>

      <main className="defense-width defense-main">
        {/* 4-Step Closed Loop */}
        <section className="workflow-section" aria-labelledby="workflow-title">
          <div className="section-head">
            <div>
              <span className="eyebrow">软硬件协同闭环</span>
              <h2 id="workflow-title">从水面发现到岸边清理的四步作业流</h2>
            </div>
            <p>紧贴实船当前无 GPS、被动滤网与 K230 串口输出的真实工程架构设计。</p>
          </div>
          <ol className="workflow-grid">
            {WORKFLOW_STEPS.map((item) => (
              <li className="workflow-card" key={item.step}>
                <span className="workflow-step">{item.step}</span>
                <h3>{item.title}</h3>
                <p>{item.desc}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Interactive K230 Log Verification Lab */}
        <section id="k230-lab" className="lab-section" aria-labelledby="lab-title">
          <div className="section-head">
            <div>
              <span className="eyebrow">实船数据真机核验</span>
              <h2 id="lab-title">K230 视觉识别日志解析与视野回放</h2>
            </div>
            <p>直接导入清洁船 K230 控制台或 UART 串口日志，实时核对类别、置信度与画面落点坐标。</p>
          </div>

          <div className="defense-columns">
            <section
              className={`defense-card ${dragging ? "is-dragging" : ""}`}
              aria-labelledby="log-title"
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDropFile}
            >
              <div className="defense-card-heading">
                <div>
                  <h3 id="log-title">导入 K230 串口 / 控制台日志</h3>
                  <p className="card-sub">支持拖拽 `.txt / .log / .csv` 文件到此处，或一键加载实船样例</p>
                </div>
                <div className="heading-actions">
                  <button className="defense-button is-tint" type="button" onClick={loadSample}>
                    <Sparkles size={15} aria-hidden="true" />
                    载入实船示例
                  </button>
                  <button className="defense-button is-secondary" type="button" onClick={() => fileInput.current?.click()}>
                    <Upload size={15} aria-hidden="true" />
                    打开文件
                  </button>
                  <input ref={fileInput} type="file" accept=".txt,.log,.csv,text/plain" aria-label="选择日志文件" hidden onChange={openLogFile} />
                </div>
              </div>

              <form onSubmit={submitLog}>
                <label className="defense-label" htmlFor="log-text">
                  原始串口或终端日志内容
                </label>
                <textarea
                  id="log-text"
                  spellCheck={false}
                  value={log}
                  placeholder={"[2026-12-03 14:28:12+08:00] TX,TRASH,162,118,bottle,score=0.91\nTRASH,244,162,cup,0.87"}
                  onChange={(event) => {
                    setLog(event.target.value);
                    setError("");
                  }}
                />
                <p className="defense-note">
                  自动过滤注释行与 <code>NO_TARGET</code>，兼容 <code>TX,TRASH,x,y,类别,score=置信度</code> 与精简 <code>TRASH,x,y</code> 串口帧。
                </p>
                <div className="defense-form-actions">
                  <button className="defense-button" type="submit" disabled={!log.trim()}>
                    <CheckCircle2 size={16} aria-hidden="true" />
                    解析识别帧
                  </button>
                  {log && (
                    <button
                      className="defense-button is-secondary"
                      type="button"
                      onClick={() => {
                        setLog("");
                        setResult(null);
                        setError("");
                      }}
                    >
                      清空重置
                    </button>
                  )}
                  <a className="defense-button is-ghost-link" href="./index.html">
                    去工作台归档派单 <ArrowRight size={15} aria-hidden="true" />
                  </a>
                </div>
                {error && (
                  <p className="defense-error" role="alert">
                    {error}
                  </p>
                )}
              </form>
            </section>

            <section className="defense-card defense-results" aria-labelledby="results-title">
              <div className="defense-card-heading">
                <div>
                  <h3 id="results-title">识别视野与帧级核验</h3>
                  <p className="card-sub">{result ? `来源：${result.source}` : "解析后可点选任意识别点查看原始帧"}</p>
                </div>
                {result && (
                  <div className="heading-actions">
                    <span className="defense-count" role="status">
                      共 {result.frames.length} 帧
                    </span>
                    <button type="button" className="defense-button is-secondary is-sm" onClick={exportCsv}>
                      <Download size={14} aria-hidden="true" />
                      导出 CSV
                    </button>
                  </div>
                )}
              </div>

              {activeFrame && result && stats ? (
                <>
                  <div className="lab-summary-strip">
                    <div>
                      <span>塑料瓶</span>
                      <strong>{stats.bottles} 帧</strong>
                    </div>
                    <div>
                      <span>纸杯</span>
                      <strong>{stats.cups} 帧</strong>
                    </div>
                    <div>
                      <span>平均置信度</span>
                      <strong>{stats.avgScore}</strong>
                    </div>
                    <div>
                      <span>画幅范围</span>
                      <strong>
                        {stats.canvasW}×{stats.canvasH}
                      </strong>
                    </div>
                  </div>

                  {/* Visual K230 Camera Viewfinder */}
                  <div className="viewfinder-box">
                    <div className="viewfinder-head">
                      <span>
                        <Crosshair size={14} aria-hidden="true" />
                        K230 识别视野落点图（点击光点切换帧）
                      </span>
                      <span className="viewfinder-legend">
                        <i className="dot-bottle" /> 瓶子
                        <i className="dot-cup" /> 杯子
                      </span>
                    </div>
                    <svg
                      className="viewfinder-svg"
                      viewBox={`0 0 ${stats.canvasW} ${stats.canvasH}`}
                      role="img"
                      aria-label={`K230 识别视野坐标图，共 ${result.frames.length} 帧`}
                    >
                      {/* Grid lines */}
                      <line x1={stats.canvasW / 2} y1={0} x2={stats.canvasW / 2} y2={stats.canvasH} className="vf-axis" />
                      <line x1={0} y1={stats.canvasH / 2} x2={stats.canvasW} y2={stats.canvasH / 2} className="vf-axis" />
                      <rect x={stats.canvasW * 0.35} y={12} width={stats.canvasW * 0.3} height={stats.canvasH - 24} rx={8} className="vf-deadzone" />
                      <text x={stats.canvasW / 2} y={26} textAnchor="middle" className="vf-label">
                        直行对准区
                      </text>
                      {result.frames.map((frame, index) => {
                        const cx = Math.min(stats.canvasW - 10, Math.max(10, Number(frame.x) || 0));
                        const cy = Math.min(stats.canvasH - 10, Math.max(10, Number(frame.y) || 0));
                        const isSelected = index === selectedIndex;
                        const isCup = frame.category === "cup";
                        return (
                          <g
                            key={`${index}-${frame.raw}`}
                            className={`vf-point ${isSelected ? "is-selected" : ""}`}
                            onClick={() => setSelectedIndex(index)}
                            style={{ cursor: "pointer" }}
                          >
                            {isSelected && <circle cx={cx} cy={cy} r={16} className={isCup ? "vf-ring-cup" : "vf-ring-bottle"} />}
                            <circle cx={cx} cy={cy} r={isSelected ? 7 : 5} className={isCup ? "vf-dot-cup" : "vf-dot-bottle"} />
                            <text x={cx + 10} y={cy - 6} className="vf-tag">
                              #{index + 1}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>

                  {/* Active Frame Detail Cards */}
                  <dl className="defense-readings" aria-label="当前选中识别帧">
                    <div>
                      <dt>第 #{selectedIndex + 1} 帧类别</dt>
                      <dd>{activeFrame.category ? categoryLabels[activeFrame.category] : "未标注"}</dd>
                    </div>
                    <div>
                      <dt>识别置信度</dt>
                      <dd>{activeFrame.confidence ? `${(Number(activeFrame.confidence) * 100).toFixed(0)}%` : "缺失"}</dd>
                    </div>
                    <div>
                      <dt>画面坐标（px）</dt>
                      <dd>
                        ({activeFrame.x}, {activeFrame.y})
                      </dd>
                    </div>
                  </dl>

                  <div className="defense-result-meta">
                    <p>
                      采集时间 <strong>{activeFrame.timestamp ?? "串口帧未附带时间戳"}</strong>
                    </p>
                  </div>

                  <pre className="defense-raw" aria-label="选中帧原始输出">
                    {activeFrame.raw}
                  </pre>

                  {result.frames.length > 1 && (
                    <div className="frame-pills" role="list" aria-label="切换识别帧">
                      {result.frames.map((frame, index) => (
                        <button
                          key={`${index}-${frame.x}-${frame.y}`}
                          type="button"
                          className={`frame-pill ${index === selectedIndex ? "is-active" : ""}`}
                          onClick={() => setSelectedIndex(index)}
                        >
                          #{index + 1} {frame.category ? shortCategoryLabels[frame.category] : "目标"} ({frame.x},{frame.y})
                        </button>
                      ))}
                    </div>
                  )}

                  <p className="defense-note">口径说明：帧数按 K230 输出行计数，同一漂浮目标在趋近过程中可能连续出现在多帧里。</p>
                </>
              ) : (
                <div className="defense-empty">
                  <span className="defense-empty-icon">
                    <FileText size={26} aria-hidden="true" />
                  </span>
                  <p>尚未载入 K230 识别日志</p>
                  <span>可点击左上角「载入实船示例」立即体验视野落点图，或拖入真机导出的串口日志文件。</span>
                  <button type="button" className="defense-button is-tint" onClick={loadSample}>
                    <Sparkles size={15} aria-hidden="true" />
                    一键载入示例日志体验
                  </button>
                </div>
              )}
            </section>
          </div>
        </section>

        {/* Liuhu Campus Application Preview — Keeping Richness from lake.html */}
        {campusSnapshot && (
          <section className="lake-preview-section" aria-labelledby="lake-preview-title">
            <div className="section-head">
              <div>
                <span className="eyebrow">典型应用场景 · 北京化工大学昌平校区</span>
                <h2 id="lake-preview-title">柳湖水域维护与公众透明展示</h2>
              </div>
              <a className="inline-link" href="./lake.html">
                打开完整柳湖公众页 <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            </div>

            <div className="lake-preview-card">
              <div className="lake-preview-map">
                <img src="./maps/liuhu-plan.svg" alt="北京化工大学昌平校区柳湖参考平面底图" />
                <span className="lake-map-badge">
                  <MapPin size={14} aria-hidden="true" />
                  参考底图已确认 · 3 个管理分区
                </span>
              </div>

              <div className="lake-preview-body">
                <div className="lake-kpi-grid">
                  <div className="lake-kpi">
                    <span>7 天模拟观察</span>
                    <strong>
                      {campusSnapshot.summary.total}
                      <small>条</small>
                    </strong>
                  </div>
                  <div className="lake-kpi is-teal">
                    <span>已确认模拟清理</span>
                    <strong>
                      {campusSnapshot.summary.collected}
                      <small>条</small>
                    </strong>
                  </div>
                  <div className="lake-kpi is-amber">
                    <span>待人工复核</span>
                    <strong>
                      {campusSnapshot.summary.pendingReview}
                      <small>条</small>
                    </strong>
                  </div>
                  <div className="lake-kpi">
                    <span>待处理记录</span>
                    <strong>
                      {campusSnapshot.summary.pending}
                      <small>条</small>
                    </strong>
                  </div>
                </div>

                <div className="lake-cat-row">
                  <span className="lake-cat-label">高频复核目标：</span>
                  {topCategories.map((cat) => (
                    <span className="lake-cat-pill" key={cat.key}>
                      {cat.label} <strong>{cat.count}</strong>
                    </span>
                  ))}
                </div>

                {campusSnapshot.notice && (
                  <blockquote className="lake-notice-quote">
                    <strong>岸边公众提示：</strong>
                    {campusSnapshot.notice.text}
                  </blockquote>
                )}

                <div className="lake-preview-actions">
                  <a className="defense-button" href="./lake.html">
                    <Waves size={16} aria-hidden="true" />
                    查看柳湖分区地图与 7 天趋势
                  </a>
                  <a className="defense-button is-secondary" href="./index.html">
                    <LayoutDashboard size={16} aria-hidden="true" />
                    进入工作台模拟复核与派单
                  </a>
                </div>
                <p className="defense-note">说明：柳湖水域底图采用已确认的参考底图，业务观察与清理统计为项目演示样例，不代表实测水质。</p>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="defense-footer">
        <div className="defense-width defense-footer-inner">
          <div className="footer-brand">
            <Waves size={18} aria-hidden="true" />
            <span>智护碧水 · 碧水 01 号水面清洁船答辩与运维平台</span>
          </div>
          <nav className="footer-links" aria-label="页脚快捷入口">
            <a href="./public.html">项目总览</a>
            <a href="./boat.html">整船 3D</a>
            <a href="./lake.html">柳湖观察</a>
            <a href="./index.html">管理工作台</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<DefensePage />);
