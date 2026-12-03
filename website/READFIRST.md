# READFIRST · 开发与迭代工作日志 (Work Log)

> 本文档按时间线记录 `bishui-website/website` 每次迭代的核心改动、解决的问题与验证状态，便于答辩回顾、团队协作与版本溯源。

---

## 📅 版本演进总览

| 阶段 / Commit | 日期 | 主题 | 关键产出 |
| :--- | :--- | :--- | :--- |
| **Phase 0** (`db20230`) | 2026-11-28 | 网站首版与双模式架构落地 | 6 页管理工作台、本地 D1 持久化、柳湖底图与 3 分区、静态导出与 `html2.link` 发布 |
| **Phase 1** (`e2f3c6c`) | 2026-12-01 | 前端 UI 美化与实船遥测集成 | 响应式布局优化、玻璃拟态与品牌视觉升级、`Bishui-01` 硬件参数与 `TRASH,x,y` 解析整合 |
| **Phase 2** (本地迭代) | 2026-12-02 | 静态答辩页拆分与 3D 模型引入 | 新增 `defense-boat.glb`、`k230-log.ts`、`boat.html`、`lake.html` 与初步静态答辩入口 |
| **Phase 3** (`08d802d`) | 2026-12-03 | 4 页 UI 重构、Three.js 3D 爆炸高亮与最终渲染 | 自定义 Three.js 爆炸分解 + `#ff6a00` 轮廓高亮引擎、4 页导航统一、K230 实验室、Cycles 最终渲染图、58 项测试通过 |
| **Phase 4** (当前) | 2026-12-03 | 双语 README、复现方案与工作日志归档 | 根目录 & `website/README.md` 美化（中英双语 + 复现指南）、新增 `READFIRST.md` |

---

## 详细迭代记录

### 1. Phase 0 (`db20230`) — 网站首版与基础架构

- **完成内容**：
  - 基于 React + TypeScript + Vinext + Drizzle ORM (Cloudflare D1) 搭建全栈工程。
  - 实现 6 个核心工作台页面：**水域总览、垃圾观察、清理任务、管理建议、公众提示、演示设置**。
  - 绘制定稿北京化工大学 **柳湖参考底图**（`public/maps/liuhu-plan.svg` / `.png`）及三个彩色分区（校史馆侧湖面、北侧湖湾、投喂平台与小岛周边）。
  - 完成静态导出管线（`vite.static.config.ts` + `scripts/build-static.mjs`），生成纯浏览器存档演示版并发布至 `html2.link`。

### 2. Phase 1 (`e2f3c6c`) — UI 视觉升级与硬件遥测接入

- **完成内容**：
  - 优化 `app/dashboard.css` 与 `components/public-site.css` 的桌面/移动端响应式布局、卡片层级与色彩系统。
  - 在前端集成 **Bishui-01 实船硬件参数**：`STM32F103C8T6` 主控、`WonderMV K230`（YOLOv8 瓶/杯检测 `<=10Hz`）、`MPU6050` 倾角限推保护、`3xAJ-SR04M` 超声避障、`0.96" OLED`、`360x40x35mm` 双泡沫浮体。
  - 扩展 `lib/demo.ts` 中的 `importUartLog` 以支持 K230 串口帧格式。

### 3. Phase 2 — 静态答辩页拆分与 GLB 模型接入

- **完成内容**：
  - 新增 `public/boat/defense-boat.glb`（整船 3D 模型）及 `public/boat/defense-boat.jpg`。
  - 新增 `lib/k230-log.ts` 与 `tests/k230-log.test.ts`，独立解析 K230 `TX,TRASH,x,y,category,score=...` 帧数据。
  - 拆分出 `boat.html`（整船展示）与 `lake.html`（固定柳湖展示），`public.html` 转为答辩展示页。

### 4. Phase 3 (`08d802d`) — 四页联动重设计、Three.js 3D 爆炸高亮与最终渲染

- **解决的问题**：
  1. 修复上一版静态页面 UI 过于简陋、信息被过度精简以及 3D 模型入口藏得过深的问题。
  2. 修复 `public.html` 四大硬件卡片图标错位（`.spec-tile > div span` CSS 优先级覆盖导致 `.spec-icon` 未居中）、按钮文字对比度（`.public-site .public-boat-primary`）与 390px 移动端导航换行问题。
  3. 替换原生 `@google/model-viewer`，自研基于 Three.js 的交互式 3D 引擎（`components/boat-model-viewer.tsx` + `boat-model-viewer.css` + `types/three-shims.d.ts`）。
  4. 解决 Three.js `GLTFLoader` 自动将节点名空格转为下划线导致部件匹配失败的问题——改用 2 位前缀（`"01"`–`"12"`）精准匹配部件。
  5. 解决原生 `OutlinePass` 使用 `AdditiveBlending` 在浅色背景（`#e8f2f0`）上发白消失的问题——覆写 `overlayMaterial.blending = THREE.NormalBlending` 与自定义 `smoothstep` 着色器，实现粗实线橙色（`#ff6a00`）外轮廓高亮。
  6. 从最终建模文件 `视频实物版_盒盖K230_双动力清洁船.blend` 通过 Blender 5.2.3 Cycles 重新渲染整船透视图与分层爆炸分解图（`public/boat/bishui-01-perspective.jpg`、`bishui-01-exploded.jpg`）。
- **新增与升级功能**：
  - `static/defense-header.tsx`：统一四页顶部导航（`项目总览` / `整船 3D` / `柳湖观察` / `管理工作台`）。
  - `public.html`（`static/defense-entry.tsx`）：首屏直接嵌入 3D 船体、4 张硬件规格卡、4 步工作流、K230 日志实验室（一键载入示例、拖拽上传、SVG 相机视口叠加、CSV 导出）与柳湖预览。
  - `boat.html`（`static/boat-entry.tsx`）：5 大子系统卡片（浮体、视觉避障、双推进与姿态、船底滤网、防水核心舱）点击或直接点击 3D 模型即可平滑爆炸拆解 + `#ff6a00` 高亮 + 镜头聚焦，再次点击或点击“合拢复原”恢复装配。
  - `app/dashboard.tsx`：工作台船只弹窗升级，新增 `3D 交互模型` 标签页。
  - `lib/demo.ts` & `tests/demo.test.ts`：兼容 `[timestamp] TX,TRASH,x,y,category,score=...` 日志格式。
- **验证结果**：
  - `npm run typecheck` 通过；
  - `npm test` 58/58 全部通过；
  - `npm run build:static` 成功生成 38 个静态文件（5.54 MiB）；
  - 浏览器实测 0 控制台报错、0 网络错误，3D 爆炸与橙色轮廓高亮验证通过。

### 5. Phase 4 — 文档美化、英文说明与复现方案完善

- **完成内容**：
  - 重构仓库根目录 `README.md` 与 `website/README.md`，补充英文概览、清晰的本地复现与静态/D1 启动步骤、更新测试计数（58 项）与代码目录索引。
  - 新增本文件 `website/READFIRST.md`，系统记录每次开发动作与验证里程碑。
