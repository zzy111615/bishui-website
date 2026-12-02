"use client";

import { useId, useRef, useState } from "react";
import type { Observation, WaterBody } from "../lib/demo";
import { LIUHU_OUTLINE } from "../lib/liuhu-outline";
import { LIUHU_ZONE_AREAS, LIUHU_ZONE_DIVIDERS } from "../lib/liuhu-zones";

type LiuhuMapProps = {
  water: WaterBody;
  observations: Observation[];
  zoneSummaries?: Record<string, { total: number; pending: number }>;
  unplacedCount?: number;
  selectedZone: string | null;
  onSelectZone: (id: string) => void;
};

export function LiuhuMap({ water, observations, zoneSummaries, unplacedCount, selectedZone, onSelectZone }: LiuhuMapProps) {
  const confirmed = water.mapStatus === "reference_confirmed";
  const [showZones, setShowZones] = useState(confirmed);
  const [zoom, setZoom] = useState(1);
  const clipId = `liuhu-zones-${useId().replaceAll(":", "")}`;
  const viewport = useRef<HTMLDivElement>(null);
  const scoped = observations.filter((event) => event.waterId === water.id);
  const zones = water.zones.map((zone) => {
    const records = scoped.filter((event) => event.zoneId === zone.id);
    const total = zoneSummaries?.[zone.id]?.total ?? records.length;
    const pending = zoneSummaries?.[zone.id]?.pending ?? records.filter((event) => !event.collected).length;
    const label = total > 0 ? `${pending} 条待处理` : zone.observed ? "本时段无记录" : "未观察";
    const count = total > 0 ? String(pending) : zone.observed ? "—" : "?";
    const status = total === 0 ? "unknown" : pending > 0 ? "pending" : "observed";
    return { ...zone, count, label, status, area: LIUHU_ZONE_AREAS.find((area) => area.id === zone.id) };
  });
  const unplaced = unplacedCount ?? scoped.filter((event) => event.zoneId === null).length;

  const changeZoom = (next: number) => {
    const value = Math.min(2, Math.max(1, next));
    if (value === zoom) return;
    const current = viewport.current;
    const centerX = current ? (current.scrollLeft + current.clientWidth / 2) / current.scrollWidth : 0.5;
    const centerY = current ? (current.scrollTop + current.clientHeight / 2) / current.scrollHeight : 0.5;
    setZoom(value);
    requestAnimationFrame(() => {
      const element = viewport.current;
      if (!element) return;
      element.scrollTo({ left: centerX * element.scrollWidth - element.clientWidth / 2, top: centerY * element.scrollHeight - element.clientHeight / 2 });
    });
  };

  const resetView = () => {
    setZoom(1);
    viewport.current?.scrollTo({ left: 0, top: 0 });
  };

  return (
    <section className="liuhu-map" aria-label={`${water.name}参考平面图`}>
      <style>{`
        .liuhu-map{overflow:hidden;border:1px solid #dce7e5;border-radius:12px;background:#f3f7f3;color:#234f51}
        .liuhu-map-toolbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-bottom:1px solid #dce7e5;background:#fbfdfc}
        .liuhu-map-source{font-size:14px;font-weight:500;color:#567176}
        .liuhu-map-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
        .liuhu-map-toggle{display:inline-flex;align-items:center;gap:7px;min-height:36px;padding:7px 10px;border:1px solid #cadcda;border-radius:6px;background:#fff;color:#34696b;font-family:inherit;font-size:14px;font-weight:500;cursor:pointer}
        .liuhu-map-toggle[aria-pressed="true"]{border-color:#257f83;background:#e8f3f1;color:#165c60}
        .liuhu-map-toggle svg{flex-shrink:0}.liuhu-map-toggle:hover{background:#edf6f3}
        .liuhu-map-zoom{display:flex;overflow:hidden;border:1px solid #cadcda;border-radius:6px;background:#fff}
        .liuhu-map-zoom button{display:grid;place-items:center;width:35px;min-height:34px;padding:0;border:0;background:#fff;color:#3a6567;font:500 20px system-ui;cursor:pointer}
        .liuhu-map-zoom button+button{border-left:1px solid #e0e9e6}.liuhu-map-zoom button:hover{background:#edf6f3}.liuhu-map-zoom button:disabled{color:#afc0bd;cursor:default;background:#f8faf9}
        .liuhu-map button:focus-visible{outline:2px solid #257f83;outline-offset:3px}.liuhu-map-zoom button:focus-visible{outline-offset:-3px}
        .liuhu-map-viewport{position:relative;overflow:auto;width:100%;aspect-ratio:1000/660;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#a2beb9 #e5eeea;background:#eef4ee}
        .liuhu-map-viewport:focus-visible{outline:2px solid #257f83;outline-offset:-3px}
        .liuhu-map-scene{position:relative;min-width:100%;aspect-ratio:1000/660}
        .liuhu-map-image{display:block;width:100%;height:auto;max-width:none;user-select:none}
        .liuhu-map-areas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
        .liuhu-map-area{pointer-events:visiblePainted;cursor:pointer;transition:fill-opacity .15s}.liuhu-map-area:hover{fill-opacity:.34}
        .liuhu-map-marker{position:absolute;display:grid;place-items:center;transform:translate(-50%,-50%);width:36px;height:36px;padding:0;border:3px solid #fff;border-radius:50%;background:#b97536;color:#fff;font-family:inherit;font-size:14px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1;box-shadow:0 0 0 5px #b9753620;cursor:pointer}
        .liuhu-map-marker[data-status="observed"]{background:#257f83;box-shadow:0 0 0 5px #257f8320}.liuhu-map-marker[data-status="unknown"]{background:#768f8e;box-shadow:0 0 0 5px #768f8e20}
        .liuhu-map-marker[aria-pressed="true"]{outline:3px solid #164f4d;outline-offset:3px}.liuhu-map-marker:hover{outline:2px solid #164f4d;outline-offset:3px}
        .liuhu-map-marker.managed{width:68px;height:35px;display:flex;justify-content:center;gap:9px;border:1px solid;border-radius:7px;background:#fffffff2;box-shadow:0 2px 7px #214f4917;color:#234f51;font-size:12px}.liuhu-map-marker.managed strong{font-size:17px}.liuhu-map-marker.managed[aria-pressed="true"]{background:#fff}
        .liuhu-map-zones{padding:14px;border-top:1px solid #dce7e5;background:#fff}
        .liuhu-map-zone-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px;color:#557176;font-size:14px;line-height:1.6}
        .liuhu-map-zone-heading span:last-child{font-size:12px;color:#708487}
        .liuhu-map-zone-list{display:grid;grid-template-columns:1fr;gap:8px}
        .liuhu-map-zone{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px;padding:10px 12px;border:1px solid #dce7e5;border-radius:6px;background:#fafcfb;color:#3d6669;font-family:inherit;font-size:14px;text-align:left;cursor:pointer}
        .liuhu-map-zone:hover{background:#f0f7f4;border-color:#9bbfbb}.liuhu-map-zone[aria-pressed="true"]{background:#eaf4f2;border-color:#257f83;color:#165c60}
        .liuhu-map-zone small{flex-shrink:0;color:#708487;font-size:12px;font-variant-numeric:tabular-nums}
        .liuhu-map-zone-name{display:flex;gap:9px;align-items:center}.liuhu-map-zone-code{display:grid;place-items:center;flex:none;width:23px;height:23px;border-radius:5px;color:#fff;font-size:12px;font-style:normal}.liuhu-map-zone-note{margin:10px 0 0;color:#708487;font-size:12px;line-height:1.7}
        .liuhu-map-help{padding:8px 14px;border-top:1px solid #dce7e5;background:#f8fbf9;color:#617e80;font-size:13px;line-height:1.6}
        @media(max-width:600px){.liuhu-map-toolbar{padding:10px;gap:8px}.liuhu-map-source{font-size:13px}.liuhu-map-actions{width:100%;justify-content:space-between}.liuhu-map-viewport{min-height:210px}.liuhu-map-zones{padding:12px}.liuhu-map-zone-list{grid-template-columns:1fr}.liuhu-map-zone-heading{flex-wrap:wrap;gap:2px}.liuhu-map-marker{width:32px;height:32px;font-size:13px}}
      `}</style>
      <div className="liuhu-map-toolbar">
        <span className="liuhu-map-source">{confirmed ? "底图已确认 · 三个管理分区" : "参考图重绘 · 待核对"}</span>
        <div className="liuhu-map-actions">
          <button type="button" className="liuhu-map-toggle" aria-pressed={showZones} onClick={() => setShowZones((value) => !value)}>
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m10 2 8 4-8 4-8-4Zm-8 8 8 4 8-4M2 14l8 4 8-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {showZones ? "隐藏管理分区" : "显示管理分区"}
          </button>
          <div className="liuhu-map-zoom" aria-label="平面图缩放">
            <button type="button" aria-label="放大柳湖平面图" disabled={zoom >= 2} onClick={() => changeZoom(zoom + 0.25)}>+</button>
            <button type="button" aria-label="缩小柳湖平面图" disabled={zoom <= 1} onClick={() => changeZoom(zoom - 0.25)}>−</button>
            <button type="button" aria-label="还原柳湖平面图视图" onClick={resetView}>
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M7 3H3v4m10-4h4v4M3 13v4h4m10-4v4h-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
            </button>
          </div>
        </div>
      </div>
      <div className="liuhu-map-viewport" ref={viewport} role="region" aria-label={`${water.name}平面图，放大后可滚动查看`} tabIndex={0}>
        <div className="liuhu-map-scene" style={{ width: `${zoom * 100}%` }}>
          <img className="liuhu-map-image" src={showZones && confirmed ? "./maps/liuhu-management-base.svg" : "./maps/liuhu-plan.svg"} width="1000" height="660" alt={`${water.organization ? `${water.organization} ` : ""}${water.name}平面图，包含校史馆、静心亭、植被小岛和沿湖投喂木平台。${confirmed ? "底图已确认，分区边界为管理示意。" : "轮廓与标注位置待核对。"}`} draggable={false} />
          {showZones && confirmed && <svg className="liuhu-map-areas" viewBox="0 0 1000 660" aria-hidden="true">
            <defs><clipPath id={clipId}><path d={LIUHU_OUTLINE} /></clipPath></defs>
            <g clipPath={`url(#${clipId})`}>
              {zones.map((zone) => zone.area && <path key={zone.id} className="liuhu-map-area" d={zone.area.path} fill={zone.area.color} fillOpacity={selectedZone === zone.id ? .33 : .17} onClick={() => onSelectZone(zone.id)} />)}
              <path d={LIUHU_ZONE_DIVIDERS} fill="none" stroke="#fff" strokeWidth="4" />
              <path d={LIUHU_ZONE_DIVIDERS} fill="none" stroke="#48716f" strokeWidth="1.5" strokeDasharray="7 6" />
            </g>
          </svg>}
          {showZones && zones.map((zone) => (
            <button key={zone.id} type="button" className={`liuhu-map-marker${zone.area ? " managed" : ""}`} data-status={zone.status} style={{ left: `${zone.x}%`, top: `${zone.y}%`, ...(zone.area ? { borderColor: zone.area.color, color: zone.area.color } : {}) }} title={`${zone.name} · ${zone.label}`} aria-label={`${zone.area ? `${zone.area.code}区，` : ""}${zone.name}，${zone.label}，模拟观察`} aria-pressed={selectedZone === zone.id} onClick={() => onSelectZone(zone.id)}>{zone.area ? <><span>{zone.area.code}区</span><strong>{zone.count}</strong></> : zone.count}</button>
          ))}
        </div>
      </div>
      {zoom > 1 && <div className="liuhu-map-help" role="status">已放大至 {Math.round(zoom * 100)}%，可滚动或滑动查看其他区域。</div>}
      {showZones && <div className="liuhu-map-zones">
        <div className="liuhu-map-zone-heading"><span>管理范围 · 点击色块或下方分区</span><span>数字为待处理模拟记录</span></div>
        <div className="liuhu-map-zone-list" aria-label="柳湖管理分区">
          {zones.map((zone) => <button key={zone.id} type="button" className="liuhu-map-zone" aria-pressed={selectedZone === zone.id} onClick={() => onSelectZone(zone.id)}><span className="liuhu-map-zone-name">{zone.area && <i className="liuhu-map-zone-code" style={{ background: zone.area.color }}>{zone.area.code}</i>}{zone.name}</span><small>{zone.label}</small></button>)}
        </div>
        <p className="liuhu-map-zone-note">色块表示管理分区，不表示垃圾分布或水质。{unplaced > 0 ? `另有 ${unplaced} 条未分区记录计入总览。` : ""}</p>
      </div>}
    </section>
  );
}

export default LiuhuMap;
