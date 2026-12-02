import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { LIUHU_ZONE_AREAS, LIUHU_ZONE_DIVIDERS } from "../lib/liuhu-zones.ts";

const root = new URL("../", import.meta.url);
const source = await readFile(new URL("public/maps/liuhu-plan.svg", root), "utf8");
const outline = source.match(/<path id="lake" d="([^"]+)"/);
if (!outline) throw new Error("柳湖底图缺少 lake 岸线，无法生成分区裁切路径。");
await writeFile(new URL("lib/liuhu-outline.ts", root), `// 由 scripts/render-liuhu-map.mjs 从已确认底图生成，修改底图后重新运行。\nexport const LIUHU_OUTLINE = ${JSON.stringify(outline[1])};\n`, "utf8");
await sharp(Buffer.from(source), { density: 160 }).png().toFile(fileURLToPath(new URL("public/maps/liuhu-plan.png", root)));
const managementBase = source.replace(/    <text x="537" y="311"[^>]*>.*?<\/text>\r?\n/, "").replace(/    <text x="533" y="337"[^>]*>.*?<\/text>\r?\n/, "");
await writeFile(new URL("public/maps/liuhu-management-base.svg", root), managementBase, "utf8");
const overlay = `<g clip-path="url(#lake-clip)">${LIUHU_ZONE_AREAS.map((area) => `<path d="${area.path}" fill="${area.color}" fill-opacity=".2"/>`).join("")}<path d="${LIUHU_ZONE_DIVIDERS}" fill="none" stroke="#fff" stroke-width="4"/><path d="${LIUHU_ZONE_DIVIDERS}" fill="none" stroke="#48716f" stroke-width="1.5" stroke-dasharray="7 6"/></g>`;
const labels = [[340, 400, "A · 校史馆侧湖面"], [700, 185, "B · 北侧湖湾"], [650, 395, "C · 投喂平台与小岛周边"]];
const caption = `<g font-family="Microsoft YaHei UI, Microsoft YaHei, sans-serif" text-anchor="middle" font-size="16" font-weight="600">${labels.map(([x, y, text], index) => `<g transform="translate(${x} ${y})"><rect x="${-String(text).length * 8 - 12}" y="-21" width="${String(text).length * 16 + 24}" height="34" rx="7" fill="#fff" fill-opacity=".94" stroke="${LIUHU_ZONE_AREAS[index].color}"/><text y="2" fill="${LIUHU_ZONE_AREAS[index].color}">${text}</text></g>`).join("")}</g>`;
const zoned = managementBase.replace('<g clip-path="url(#lake-clip)" fill="none">', `${overlay}\n  <g clip-path="url(#lake-clip)" fill="none">`).replace("柳湖平面图</text>", "柳湖管理分区</text>").replace("底图已确认 · 参考图重绘", "三个管理分区 · 示意边界").replace("</svg>", `${caption}\n</svg>`);
await writeFile(new URL("public/maps/liuhu-zones.svg", root), zoned, "utf8");
await sharp(Buffer.from(zoned), { density: 160 }).png().toFile(fileURLToPath(new URL("public/maps/liuhu-zones.png", root)));
