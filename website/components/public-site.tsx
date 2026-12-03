"use client";

import { useEffect, useRef, useState } from "react";
import { Box, ChevronDown, Compass, Droplets, Leaf, MapPin, RefreshCw, ShieldCheck, Terminal, Waves } from "lucide-react";
import { CATEGORIES, CATEGORY_LABELS, WATER_BODIES, type Category, type WaterBody } from "../lib/demo";
import type { PublicEnvelope, PublicSnapshot } from "../lib/public-snapshot";
import { WaterMap } from "./water-map";
import "./public-site.css";

const COLORS: Record<Category, string> = { bottle: "#228b80", cup: "#6ba8bb", leaf: "#7c9c54", paper: "#bd934c", plastic: "#9880b3", unknown: "#889b9e" };
const EMPTY_OBSERVATIONS: [] = [];
const dateFormat = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" });
const timeFormat = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
const waterName = (water: WaterBody) => water.organization ? `${water.organization} · ${water.name}` : water.name;

function requestedWater() {
  const id = new URL(window.location.href).searchParams.get("water");
  return WATER_BODIES.some(water => water.id === id) ? id! : WATER_BODIES[0].id;
}

type PublicSiteProps = { staticSnapshot?: PublicSnapshot; demoHref?: string };

export default function PublicSite({ staticSnapshot, demoHref }: PublicSiteProps = {}) {
  const [snapshot, setSnapshot] = useState<PublicSnapshot | null>(staticSnapshot ?? null);
  const [waterId, setWaterId] = useState(WATER_BODIES[0].id);
  const [zoneId, setZoneId] = useState<string | null>(null);
  const [loading, setLoading] = useState(!staticSnapshot);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const requestSequence = useRef(0);

  useEffect(() => {
    const sync = () => { setWaterId(requestedWater()); setZoneId(null); };
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  useEffect(() => {
    if (staticSnapshot) { setSnapshot(staticSnapshot); setLoading(false); return; }
    const controller = new AbortController();
    const sequence = ++requestSequence.current;
    let active = true;
    const timeout = setTimeout(() => controller.abort(), 15000);
    setLoading(true);
    setError("");
    void (async () => {
      try {
        const response = await fetch("/api/v1/public-site", { signal: controller.signal, cache: "no-store", credentials: "omit" });
        if (!response.ok) throw new Error("读取公开内容失败");
        const data = await response.json() as PublicEnvelope;
        if (!data || !Number.isSafeInteger(data.revision) || (data.snapshot !== null && (data.snapshot?.version !== 1 || !Array.isArray(data.snapshot.waters)))) throw new Error("公开内容格式无效");
        if (active && sequence === requestSequence.current) setSnapshot(data.snapshot);
      } catch {
        if (active && sequence === requestSequence.current) {
          setSnapshot(null);
          setError(controller.signal.aborted ? "连接超时，请检查网络后重试。" : "暂时无法读取公开内容，请稍后重试。");
        }
      } finally {
        clearTimeout(timeout);
        if (active && sequence === requestSequence.current) setLoading(false);
      }
    })();
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [refreshKey, staticSnapshot]);

  useEffect(() => {
    if (staticSnapshot) return;
    const refresh = () => { if (document.visibilityState === "visible") setRefreshKey(value => value + 1); };
    const interval = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(interval); document.removeEventListener("visibilitychange", refresh); };
  }, [staticSnapshot]);

  const selectWater = (id: string) => {
    if (!WATER_BODIES.some(water => water.id === id)) return;
    setWaterId(id);
    setZoneId(null);
    const url = new URL(window.location.href);
    url.searchParams.set("water", id);
    window.history.pushState(null, "", `${url.pathname}${url.search}${url.hash}`);
  };
  const water = WATER_BODIES.find(item => item.id === waterId)!;
  useEffect(() => {
    document.title = `智护碧水 · ${water.name}公众水域观察`;
  }, [water.name]);
  const publishedWater = snapshot?.waters.find(item => item.waterId === waterId);
  const selectedZone = water.zones.find(zone => zone.id === zoneId);
  const summary = (zoneId ? publishedWater?.zones.find(zone => zone.zoneId === zoneId)?.summary : publishedWater?.summary) ?? publishedWater?.summary;
  const zoneSummaries = Object.fromEntries((publishedWater?.zones ?? []).map(zone => [zone.zoneId, zone.summary]));
  const unplaced = Math.max(0, (publishedWater?.summary.total ?? 0) - (publishedWater?.zones ?? []).reduce((total, zone) => total + zone.summary.total, 0));
  const maxCategory = summary ? Math.max(1, ...CATEGORIES.map(category => summary.byCategory[category])) : 1;
  const maxTrend = Math.max(1, ...(publishedWater?.trend ?? []).map(day => day.total));

  return <div className="public-site">
    <a className="public-skip" href="#public-content">跳到主要内容</a>
    <header className="public-header">
      <a className="public-brand" href={staticSnapshot ? "./public.html" : "/"} aria-label="智护碧水项目总览"><span className="public-brand-mark"><Waves size={28} strokeWidth={1.6} /></span><span><strong>智护碧水</strong><small>水域环境观察与维护</small></span></a>
      <div className="public-header-actions">
        {staticSnapshot ? (
          <>
            <a className="public-nav-link" href="./public.html"><Compass size={16} />项目总览</a>
            <a className="public-nav-link" href="./boat.html"><Box size={16} />整船 3D</a>
          </>
        ) : (
          <span className="public-demo"><Leaf size={15} />模拟数据展示</span>
        )}
        <a className="public-admin-link" href={demoHref ?? "/admin"}><ShieldCheck size={17} />{demoHref ? "体验演示工作台" : "管理员入口"}</a>
      </div>
    </header>

    <main id="public-content" className="public-main">
      <div className="public-intro"><div><p className="public-intro-label">公众水域观察</p><h1>从一片湖面，看见日常守护</h1><p>查看身边水域的地图、观察统计与已发布提示。</p></div><div className="public-intro-note"><Droplets size={21} /><span>参考地图与模拟业务数据<br />用于项目展示，不代表实测水质</span></div></div>

      <nav className="public-water-tabs" aria-label="选择水域">{WATER_BODIES.map(item => <button type="button" key={item.id} aria-pressed={waterId === item.id} onClick={() => selectWater(item.id)}><span className="public-water-type">{item.type}</span><strong>{waterName(item)}</strong><span className="public-water-kind">{item.profile === "example" ? "示例水域" : "实际水域 · 参考底图"}</span></button>)}</nav>

      <div className="public-update"><span>{snapshot ? <>统计时段：{dateFormat.format(new Date(snapshot.period.start))} — {dateFormat.format(new Date(snapshot.period.end))}<span className="public-update-time">{staticSnapshot ? "静态演示版本 · 不连接云端数据库" : `发布于 ${timeFormat.format(new Date(snapshot.publishedAt))}（北京时间）`}</span></> : "公开内容由管理员确认后发布"}</span>{!staticSnapshot && <button type="button" className="public-refresh" disabled={loading} onClick={() => setRefreshKey(value => value + 1)}><RefreshCw size={15} className={loading ? "public-spinning" : ""} />{loading ? "正在读取" : "刷新内容"}</button>}</div>

      {!snapshot && <section className="public-empty" aria-live="polite"><Waves size={44} strokeWidth={1.2} /><h2>{error ? "暂时无法载入" : loading ? "正在读取水域信息" : "公开内容尚未发布"}</h2><p role={error ? "alert" : undefined}>{error || (loading ? "正在获取最新发布的地图与统计。" : "管理员发布后，这里将展示地图、统计和公众提示。")}</p>{error && <button type="button" className="public-primary-button" onClick={() => setRefreshKey(value => value + 1)}>重新加载</button>}</section>}

      {snapshot && !publishedWater && <section className="public-empty"><MapPin size={40} /><h2>{water.name}暂无已发布内容</h2><p>可切换其他水域查看，或稍后刷新。</p></section>}

      {snapshot && publishedWater && summary && <>
        <section className="public-lake-section" aria-labelledby="public-lake-title">
          <div className="public-lake-heading"><div><h2 id="public-lake-title">{waterName(water)}</h2><p>{water.profile === "example" ? `${water.type}示例水域 · 示例面积 ${water.area?.toLocaleString()} m²` : "北京化工大学昌平校区 · 参考底图已确认 · 面积待补充"}</p></div><span className="public-readonly">{staticSnapshot ? "演示展示" : "已发布内容"}</span></div>
          <div className="public-lake-grid">
            <div className="public-map-wrap"><WaterMap key={water.id} water={water} observations={EMPTY_OBSERVATIONS} zoneSummaries={zoneSummaries} unplacedCount={unplaced} publicView selectedZone={zoneId} onSelectZone={id => setZoneId(current => current === id ? null : id)} /><p className="public-map-caption">{water.profile === "example" ? "示例轮廓及分区，不用于真实定位。" : "依据参考资料重绘，三个分区为管理示意，不用于精确定位或面积测算。"}点击分区可查看对应统计。</p></div>
            <aside className="public-lake-aside">
              <div className="public-summary-heading"><div><span>观察与维护</span><h3>{selectedZone?.name ?? "全水域概况"}</h3></div>{selectedZone && <button type="button" className="public-text-button" onClick={() => setZoneId(null)}>查看全水域</button>}</div>
              <div className="public-stats" aria-live="polite">
                <div><span>模拟观察</span><strong>{summary.total.toLocaleString()}<small>条</small></strong></div>
                <div><span>已确认模拟清理</span><strong>{summary.collected.toLocaleString()}<small>条</small></strong></div>
                <div><span>待处理记录</span><strong>{summary.pending.toLocaleString()}<small>条</small></strong></div>
                <div><span>待人工复核</span><strong>{summary.pendingReview.toLocaleString()}<small>条</small></strong></div>
              </div>
              <p className="public-stat-note">每条观察按事件计数；清理后保留历史记录，不代表湖面唯一垃圾件数。{summary.total === 0 ? "本时段无记录，不能据此判断水域清洁。" : ""}</p>
              <section className="public-notice" aria-labelledby="public-notice-title"><div className="public-notice-title"><Leaf size={21} /><h3 id="public-notice-title">岸边公众提示</h3></div>{publishedWater.notice ? <><p className="public-notice-body">{publishedWater.notice.text}</p><small>提示发布于 {timeFormat.format(new Date(publishedWater.notice.publishedAt))}</small></> : <p className="public-notice-body public-muted">当前水域暂无已发布提示。</p>}</section>
            </aside>
          </div>
        </section>

        <div className="public-charts">
          <section className="public-category" aria-labelledby="public-category-title"><div className="public-section-heading"><h2 id="public-category-title">观察到了什么</h2><p>{selectedZone?.name ?? "全水域"} · 已复核 {summary.reviewed} 条</p></div><ul className="public-category-list">{CATEGORIES.map(category => <li key={category}><span className="public-category-name"><i style={{ background: COLORS[category] }} />{CATEGORY_LABELS[category]}</span><span className="public-category-track" aria-hidden="true"><span style={{ width: `${summary.byCategory[category] / maxCategory * 100}%`, background: COLORS[category] }} /></span><strong>{summary.byCategory[category]}<small>条</small></strong></li>)}</ul><p className="public-chart-note">分类以人工复核结果为准，树叶单独记录。未复核记录不进入分类统计。</p></section>
          <section className="public-trend" aria-labelledby="public-trend-title"><div className="public-section-heading"><h2 id="public-trend-title">七天观察记录</h2><p>{water.name}全水域 · 按观察日期归组</p></div><div className="public-trend-legend"><span><i />观察记录</span><span><i />其中已确认模拟清理</span></div><ol className="public-trend-chart">{publishedWater.trend.map(day => <li key={day.date} aria-label={`${day.date}：观察 ${day.total} 条，其中已确认模拟清理 ${day.collected} 条`}><span className="public-trend-value" aria-hidden="true">{day.total}</span><span className="public-trend-bars" aria-hidden="true"><i style={{ height: `${day.total / maxTrend * 100}%` }} /><i style={{ height: `${day.collected / maxTrend * 100}%` }} /></span><span aria-hidden="true">{day.label}</span></li>)}</ol><p className="public-chart-note">“已清理”指该日观察中已确认清理的记录，并非当天实际清理量。</p></section>
        </div>

        {staticSnapshot && (
          <section className="public-boat-banner" aria-labelledby="public-boat-banner-title">
            <div className="public-boat-thumb">
              <img src="./boat/defense-boat.jpg" alt="碧水 01 号双浮体水面清洁船三维装配预览" />
            </div>
            <div className="public-boat-copy">
              <span className="public-boat-eyebrow">执勤清洁船 · 实船硬件联动</span>
              <h2 id="public-boat-banner-title">碧水 01 号双浮体水面清洁船</h2>
              <p>360 mm 双泡沫浮体搭配 WonderMK K230 边缘视觉、3×AJ-SR04M 三向超声波防撞与船底被动滤网，适配校园小微水域人工分区投放作业。</p>
              <div className="public-boat-actions">
                <a className="public-boat-primary" href="./boat.html"><Box size={16} />360° 旋转查看整船 3D</a>
                <a className="public-boat-secondary" href="./public.html#k230-lab"><Terminal size={16} />核验 K230 识别日志</a>
              </div>
            </div>
          </section>
        )}

        <details className="public-method"><summary>了解数据口径与地图来源<ChevronDown size={17} /></summary><p>{staticSnapshot ? "本页面展示随网站打包的固定模拟统计。演示工作台的修改仅保存在当前浏览器，不会改变其他访客看到的内容。" : "本页面展示管理员发布时的模拟统计，时间范围与发布时间分别标注。管理端后续修改须重新发布才会更新本页。"}模拟观察不代表实时监测或水质评估。柳湖采用已确认的参考底图；公园、社区采用示例资料。分区色块表示管理范围，不表示污染程度。</p>{unplaced > 0 && <p>当前水域有 {unplaced} 条未分区观察，已计入全水域统计，不计入分区数字。</p>}</details>
      </>}
    </main>
    <footer className="public-footer"><span><Waves size={18} />智护碧水 · 小微水域环境管理演示</span><span>公众页面只读 · 业务数据为模拟示例</span></footer>
  </div>;
}
