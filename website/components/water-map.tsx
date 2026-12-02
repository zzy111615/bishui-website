"use client";

import { useId, useState } from "react";
import type { Observation, WaterBody } from "../lib/demo";
import { LiuhuMap } from "./liuhu-map";

type WaterMapProps = {
  water: WaterBody;
  observations: Observation[];
  zoneSummaries?: Record<string, { total: number; pending: number }>;
  unplacedCount?: number;
  publicView?: boolean;
  selectedZone: string | null;
  onSelectZone: (id: string) => void;
};

const lakeShapes: Record<WaterBody["type"], string> = {
  校园: "M199 173C214 122 268 101 320 108C365 115 383 75 436 80C487 82 506 113 554 116C607 120 658 166 655 213C652 253 621 265 599 295C573 330 530 356 477 350C435 346 417 320 373 329C324 340 283 323 254 292C224 259 179 226 199 173Z",
  公园: "M184 191C185 145 226 106 281 110C327 113 338 75 394 78C443 80 465 110 508 101C557 91 614 113 644 154C674 196 653 226 636 261C613 309 565 342 515 344C472 345 448 369 408 350C372 332 354 311 311 319C259 330 228 304 211 268C197 238 181 225 184 191Z",
  社区: "M201 174C226 126 268 102 318 110C357 117 376 91 419 89C466 87 492 111 533 119C581 127 625 147 643 189C663 235 629 267 598 293C561 325 522 347 475 343C430 339 409 323 367 329C324 336 283 327 254 297C221 262 179 215 201 174Z",
};

const trees = [
  [99, 114, 17], [127, 126, 12], [112, 151, 15], [145, 157, 12],
  [156, 91, 10], [174, 76, 14], [239, 64, 12], [270, 59, 15],
  [303, 61, 10], [580, 55, 13], [608, 69, 16], [635, 63, 11],
  [704, 139, 13], [726, 158, 16], [703, 182, 12], [722, 207, 10],
  [676, 321, 16], [700, 341, 11], [654, 347, 12], [624, 373, 10],
  [132, 314, 17], [155, 339, 13], [184, 342, 11], [203, 365, 15],
  [269, 375, 13], [292, 388, 10], [554, 390, 13],
];

function Tree({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <g aria-hidden="true">
      <ellipse cx={x + 3} cy={y + 5} rx={size} ry={size * 0.83} fill="#6c9379" opacity=".1" />
      <circle cx={x} cy={y} r={size} fill="#d7e8d7" />
      <circle cx={x - 3} cy={y - 3} r={size * 0.68} fill="#e3efdf" />
      <path d={`M${x} ${y + 6}v-10m0 5-4-3m4 5 4-3`} stroke="#a2bba0" strokeWidth="1.1" fill="none" strokeLinecap="round" />
    </g>
  );
}

export function WaterMap({ water, observations, zoneSummaries, unplacedCount, publicView = false, selectedZone, onSelectZone }: WaterMapProps) {
  const [zoom, setZoom] = useState(1);
  const uniqueId = useId().replaceAll(":", "");
  const shape = lakeShapes[water.type];
  const width = 800 / zoom;
  const height = 430 / zoom;
  const viewBox = `${(800 - width) / 2} ${(430 - height) / 2} ${width} ${height}`;
  const mapObservations = observations.filter((event) => event.waterId === water.id);
  const unplaced = unplacedCount ?? mapObservations.filter((event) => event.zoneId === null).length;

  if (water.mapStatus === "reference_draft" || water.mapStatus === "reference_confirmed") {
    return <LiuhuMap water={water} observations={observations} zoneSummaries={zoneSummaries} unplacedCount={unplacedCount} selectedZone={selectedZone} onSelectZone={onSelectZone} />;
  }

  if (water.mapStatus === "pending") {
    return (
      <section className="water-map-pending" aria-label={`${water.name}平面图待提供`}>
        <style>{`
          .water-map-pending{overflow:hidden;border:1px solid #dce8e9;border-radius:12px;background:#f0f6f7;color:#123f43}
          .water-map-pending-main{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:295px;padding:44px 28px 32px;text-align:center}
          .water-map-pending-badge{position:absolute;left:18px;top:16px;display:inline-flex;border:1px solid #d5e4e5;border-radius:5px;padding:4px 8px;background:#ffffffb3;color:#547479;font-size:12px}
          .water-map-pending-icon{display:grid;place-items:center;width:68px;height:68px;margin-bottom:17px;border:1px dashed #a6c5c9;border-radius:14px;background:#ffffff80;color:#56898f}
          .water-map-pending-main h3{margin:0;font-size:21px;line-height:1.5;font-weight:600;letter-spacing:.02em}
          .water-map-pending-main p{max-width:440px;margin:10px 0 0;color:#617c80;font-size:15px;line-height:1.8}
          .water-map-pending-status{display:flex;flex-wrap:wrap;justify-content:center;gap:8px 18px;margin-top:18px;color:#648087;font-size:13px}
          .water-map-pending-status span{padding-left:10px;border-left:2px solid #b9d4d7}
          .water-map-pending-zones{border-top:1px solid #dce8e9;padding:17px 20px 20px;background:#ffffffb3}
          .water-map-pending-zones h4{margin:0 0 11px;color:#41686d;font-size:14px;line-height:1.6;font-weight:500}
          .water-map-pending-zone-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
          .water-map-pending-zone{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:43px;padding:10px 12px;border:1px solid #dce7e8;border-radius:7px;background:#fff;color:#42696d;font-family:inherit;font-size:14px;text-align:left;cursor:pointer}
          .water-map-pending-zone:hover{border-color:#8cb8bd;background:#f4f9f9}.water-map-pending-zone[aria-pressed="true"]{border-color:#257f83;background:#eaf4f4;color:#195e63}.water-map-pending-zone:focus-visible{outline:2px solid #257f83;outline-offset:2px}
          .water-map-pending-zone-count{flex-shrink:0;color:#6d8588;font-size:12px;white-space:nowrap}.water-map-pending-zone-count strong{margin-right:4px;font-size:15px;font-variant-numeric:tabular-nums;font-weight:600;color:#b36c32}
          .water-map-pending-footnote{margin:11px 0 0;color:#6d8588;font-size:12px;line-height:1.7}
          @media(max-width:600px){.water-map-pending-main{min-height:280px;padding:48px 18px 28px}.water-map-pending-main h3{font-size:19px}.water-map-pending-main p{font-size:14px}.water-map-pending-zones{padding:15px 14px}.water-map-pending-zone-list{grid-template-columns:1fr}.water-map-pending-badge{left:14px}}
        `}</style>
        <div className="water-map-pending-main">
          <span className="water-map-pending-badge">{water.organization ?? "本校水域资料"}</span>
          <div className="water-map-pending-icon" aria-hidden="true">
            <svg width="35" height="35" viewBox="0 0 36 36" fill="none">
              <path d="M10 4h12l7 7v20H10a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
              <path d="M22 4v7h7M13 17h10m-10 5h10m-10 5h5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </div>
          <h3>{water.name}平面图待补充</h3>
          <p>收到平面图后，将补充{water.name}的真实轮廓与巡查分区。</p>
          <div className="water-map-pending-status">
            <span>真实轮廓待提供</span>
            <span>面积待确认</span>
          </div>
        </div>
        <div className="water-map-pending-zones">
          <h4>演示分区，收到平面图后重新划分</h4>
          <div className="water-map-pending-zone-list" aria-label="选择演示分区">
            {water.zones.map((zone) => {
              const events = mapObservations.filter((event) => event.zoneId === zone.id);
              const total = zoneSummaries?.[zone.id]?.total ?? events.length;
              const pending = zoneSummaries?.[zone.id]?.pending ?? events.filter((event) => !event.collected).length;
              const detail = total > 0 ? `${pending} 条待处理模拟观察` : zone.observed ? "本时段无模拟观察" : "演示状态：未观察";
              return (
                <button key={zone.id} type="button" className="water-map-pending-zone" aria-pressed={selectedZone === zone.id} aria-label={`${zone.name}，演示分区，${detail}`} onClick={() => onSelectZone(zone.id)}>
                  <span>{zone.name}</span>
                  <span className="water-map-pending-zone-count">{total > 0 ? <><strong>{pending}</strong>待处理</> : zone.observed ? "本时段无记录" : "未观察"}</span>
                </button>
              );
            })}
          </div>
          <p className="water-map-pending-footnote">这些分区与观察仍为演示数据，不代表本校湖面的实际位置或环境状况。{unplaced > 0 ? `另有 ${unplaced} 条模拟观察尚未分配分区。` : ""}</p>
        </div>
      </section>
    );
  }

  return (
    <div className="water-map">
      <style>{`
        .water-map{position:relative;isolation:isolate;background:#f3f6f0;overflow:hidden;border-radius:12px;color:#294d49}
        .water-map-visual{display:block;width:100%;height:auto;min-height:300px;max-height:500px}
        .water-map-tools{position:absolute;z-index:2;top:18px;right:18px;display:flex;gap:1px;overflow:hidden;border:1px solid #d8e3dd;border-radius:9px;box-shadow:0 3px 10px #244f4510;background:#d8e3dd}
        .water-map-tools button{display:grid;place-items:center;width:36px;height:36px;border:0;background:#fff;color:#365951;font:500 21px system-ui;cursor:pointer;padding:0}
        .water-map-tools button:hover{background:#edf5ef}.water-map-tools button:disabled{color:#b6c6be;cursor:default}
        .water-map-tools button:focus-visible{outline:2px solid #087f75;outline-offset:-3px}
        .water-map-marker{cursor:pointer;outline:none}.water-map-marker .water-map-marker-ring{transition:stroke-width .15s,opacity .15s}
        .water-map-marker:hover .water-map-marker-ring,.water-map-marker:focus-visible .water-map-marker-ring{stroke-width:4;opacity:1}
        .water-map-note{position:absolute;left:18px;top:18px;display:flex;align-items:center;gap:6px;border:1px solid #dce5dc;background:#fffffff0;border-radius:6px;padding:6px 9px;font-size:12px;color:#60716c}
        .water-map-legend{display:flex;flex-wrap:wrap;align-items:center;gap:12px 20px;background:#ffffffd9;border-top:1px solid #dfe8df;padding:12px 18px;font-size:14px;color:#556c64}
        .water-map-legend span{display:inline-flex;align-items:center;gap:6px}.water-map-legend i{width:8px;height:8px;border-radius:50%;display:inline-block}.water-map-legend .map-caption{margin-left:auto;font-size:12px;color:#6e817a}
        @media(max-width:600px){.water-map-visual{min-height:260px}.water-map-note{font-size:10px;left:10px;top:10px}.water-map-tools{right:10px;top:10px}.water-map-tools button{width:30px;height:30px}.water-map-legend{gap:8px 14px;padding:10px 12px}.water-map-legend .map-caption{width:100%;margin-left:0}}
      `}</style>
      <div className="water-map-note">
        <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="m1 4 5-2 4 2 5-2v10l-5 2-4-2-5 2Zm5-2v10m4-8v10" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg>
        示例平面图 · 非地理定位
      </div>
      <div className="water-map-tools" aria-label="地图缩放">
        <button type="button" aria-label="放大地图" disabled={zoom >= 1.6} onClick={() => setZoom((value) => Math.min(1.6, +(value + 0.2).toFixed(1)))}>+</button>
        <button type="button" aria-label="缩小地图" disabled={zoom <= 1} onClick={() => setZoom((value) => Math.max(1, +(value - 0.2).toFixed(1)))}>−</button>
        <button type="button" aria-label="还原地图视图" onClick={() => setZoom(1)}>
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M7 3H3v4m10-4h4v4M3 13v4h4m10-4v4h-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        </button>
      </div>
      <svg className="water-map-visual" viewBox={viewBox} role="group" aria-label={`${water.name}示例分区图，点击分区查看观察记录。所有点位为分区示意，并非垃圾精确位置。`}>
        <defs>
          <linearGradient id={`${uniqueId}-water`} x1="0" y1="0" x2=".8" y2="1">
            <stop stopColor="#c4e8e6" /><stop offset="1" stopColor="#a8d7dc" />
          </linearGradient>
          <pattern id={`${uniqueId}-ripples`} width="42" height="30" patternUnits="userSpaceOnUse">
            <path d="M5 15c4-3 8-3 12 0s8 3 12 0" fill="none" stroke="#fff" strokeWidth="1" opacity=".3" />
          </pattern>
          <pattern id={`${uniqueId}-paving`} width="12" height="12" patternUnits="userSpaceOnUse"><path d="M0 12h12V0" fill="none" stroke="#d5ddd4" strokeWidth=".5" /></pattern>
          <clipPath id={`${uniqueId}-clip`}><path d={shape} /></clipPath>
        </defs>
        <rect width="800" height="430" fill="#f1f5ee" />
        <path d="M0 79 162 56 245 0H0ZM688 0 800 0 800 269 755 250 749 103ZM0 340 104 370 184 430H0Z" fill="#e8eee2" />
        <path d="M-30 239C106 238 87 78 220 54S391 65 458 36 619 54 681 118 671 284 737 321 829 339 842 352M83 450C86 367 172 295 160 225M211 351C350 389 460 403 580 375S684 331 757 401" fill="none" stroke="#dde5d7" strokeWidth="16" />
        <path d="M-30 239C106 238 87 78 220 54S391 65 458 36 619 54 681 118 671 284 737 321 829 339 842 352M83 450C86 367 172 295 160 225M211 351C350 389 460 403 580 375S684 331 757 401" fill="none" stroke="#fffdf6" strokeWidth="11" />
        <path d={shape} fill="none" stroke="#d5e4d2" strokeWidth="34" />
        <path d={shape} fill="none" stroke="#fffdf5" strokeWidth="19" />
        <path d={shape} fill="none" stroke="#bdd9cd" strokeWidth="3" />
        <path d={shape} fill={`url(#${uniqueId}-water)`} />
        <path d={shape} fill={`url(#${uniqueId}-ripples)`} />
        <g clipPath={`url(#${uniqueId}-clip)`}>
          <path d="M244 218C262 160 326 142 386 135S511 141 552 182 586 257 540 291 433 310 378 294 287 267 269 226" fill="none" stroke="#f3ffff" strokeWidth="11" opacity=".18" />
          <path d="M244 218C262 160 326 142 386 135S511 141 552 182 586 257 540 291 433 310 378 294 287 267 269 226" fill="none" stroke="#569eaa" strokeWidth="1.6" strokeDasharray="6 7" opacity=".6" />
          <path d="M330 193q45-12 91-4m-91 56q56-9 101-2M454 169q40-4 67 8M451 267q42 5 65-4" fill="none" stroke="#e8ffff" strokeWidth="1.5" opacity=".6" />
        </g>
        <g aria-hidden="true">
          <rect x="59" y="267" width="55" height="34" rx="3" fill="#d5ded5" />
          <rect x="59" y="263" width="55" height="32" rx="3" fill="#fdfdf9" stroke="#d2dcd2" />
          <path d="M66 271h41m-41 7h41m-41 7h41" stroke="#e4eae1" strokeWidth="2" />
          <rect x="663" y="80" width="58" height="29" rx="3" fill="#d5ded5" transform="rotate(27 692 94)" />
          <rect x="663" y="76" width="58" height="29" rx="3" fill="#fdfdf9" stroke="#d2dcd2" transform="rotate(27 692 90)" />
          <path d="M343 53h65v16h-65Z" fill={`url(#${uniqueId}-paving)`} stroke="#cedacf" />
          <path d="M346 50h59" stroke="#9eb3a2" strokeWidth="3" />
          <path d="M684 256h56v29h-56Z" fill={`url(#${uniqueId}-paving)`} stroke="#d5dfd2" transform="rotate(-16 712 270)" />
          <path d="M111 205h33m-30-5v10m8-10v10m8-10v10m8-10v10" stroke="#b5b7a3" strokeWidth="2" />
          <path d="M605 348l27 19m-24-24-5 8m12-4-5 8m12-4-5 8m12-4-5 8" stroke="#b5b7a3" strokeWidth="2" />
          {trees.map(([x, y, size], index) => <Tree key={index} x={x} y={y} size={size} />)}
        </g>
        <g fill="#869585" fontSize="12" textAnchor="middle" aria-hidden="true">
          <text x="86" y="320">{water.type === "校园" ? "教学区" : water.type === "公园" ? "游客中心" : "社区驿站"}</text>
          <text x="572" y="39">滨水绿地</text>
          <text x="712" y="305">亲水平台</text>
          <text x="349" y="394">环湖步道</text>
        </g>
        <g textAnchor="middle" pointerEvents="none">
          <text x="422" y="210" fill="#347d86" fontSize="23" fontWeight="600" letterSpacing="3">{water.name.replace(/（示例）|\(示例\)/g, "")}</text>
          <text x="422" y="234" fill="#5a9197" fontSize="12" letterSpacing="2">示 例 水 域</text>
        </g>
        {!publicView && <g transform="translate(338 278)" aria-label={`模拟船只${water.boat.name}，${water.boat.status}`}>
          <circle r="19" fill="#fff" opacity=".4" />
          <circle r="13" fill="#fff" stroke="#82b9bd" />
          <path d="m0-8 6 11-6 4-6-4Z" fill={water.boat.status === "离线" ? "#869b9e" : "#168d93"} />
          <path d="M-2 1h4" stroke="#efffff" strokeWidth="1.5" />
          <rect x="-33" y="22" width="66" height="20" rx="5" fill="#fff" opacity=".9" />
          <text y="36" textAnchor="middle" fontSize="10" fill="#567d80">{water.boat.status === "离线" ? "模拟离线" : "模拟船位"}</text>
        </g>}
        {water.zones.map((zone) => {
          const events = mapObservations.filter((event) => event.zoneId === zone.id);
          const total = zoneSummaries?.[zone.id]?.total ?? events.length;
          const pending = zoneSummaries?.[zone.id]?.pending ?? events.filter((event) => !event.collected).length;
          const observed = zone.observed || total > 0;
          const color = total === 0 ? "#879a96" : pending > 0 ? "#de9755" : "#3b9c91";
          const isSelected = selectedZone === zone.id;
          const labelWidth = Math.max(80, zone.name.length * 14 + 26);
          const detail = !observed ? "未观察，状况未知" : total === 0 ? "本时段无观察记录" : `${total}条观察，${pending}条待处理`;
          return (
            <g key={zone.id} className="water-map-marker" transform={`translate(${zone.x * 8} ${zone.y * 4.3})`} role="button" tabIndex={0} aria-label={`${zone.name}：${detail}`} aria-pressed={isSelected} onClick={() => onSelectZone(zone.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelectZone(zone.id); } }}>
              <title>{zone.name} · {detail}（分区示意点）</title>
              <circle className="water-map-marker-ring" r="24" fill={color} fillOpacity=".12" stroke={color} strokeWidth={isSelected ? 3 : 1} strokeOpacity={isSelected ? 1 : 0.15} />
              <circle r="16" fill={color} stroke="#fff" strokeWidth="3" />
              <text y="5" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="700" pointerEvents="none">{total > 0 ? pending : observed ? "—" : "?"}</text>
              <rect x={-labelWidth / 2} y="27" width={labelWidth} height="25" rx="6" fill={isSelected ? "#164f4d" : "#fffffff2"} stroke={isSelected ? "#164f4d" : "#d7e4df"} />
              <text y="44" textAnchor="middle" fill={isSelected ? "#fff" : "#4b6d65"} fontSize="14" fontWeight="500" pointerEvents="none">{zone.name}</text>
            </g>
          );
        })}
        <g transform="translate(755 373)" fill="#769084" aria-hidden="true"><text textAnchor="middle" y="-21" fontSize="11" fontWeight="600">N</text><path d="M0-14 5 3 0 0-5 3Z" fill="#719082" /><circle r="19" fill="none" stroke="#cbd9cc" strokeWidth="1" /></g>
      </svg>
      <div className="water-map-legend">
        <span><i style={{ background: "#de9755" }} />待处理</span>
        <span><i style={{ background: "#3b9c91" }} />已观察</span>
        <span><i style={{ background: "#879a96" }} />本时段无记录 (—) / 未观察 (?)</span>
        <span className="map-caption">分区数字为待处理记录 · 虚线为模拟路线{unplaced > 0 ? ` · ${unplaced}条无分区记录未上图` : ""}</span>
      </div>
    </div>
  );
}

export default WaterMap;
