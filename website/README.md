<div align="center">

# 🌊 智护碧水 · Bishui-01 网站工程说明

**Bishui-01 Water Surface Management & 3D Interactive Showcase (`website/`)**

[![React](https://img.shields.io/badge/React-19.2-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-0.172-000000?style=flat-square&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Tests](https://img.shields.io/badge/Tests-58%20Passed-16a34a?style=flat-square)](#检查与构建)

[开发日志 (READFIRST.md)](READFIRST.md) · [数据口径 (DATA.md)](DATA.md) · [视觉规范 (DESIGN.md)](DESIGN.md) · [验证记录 (VERIFICATION.md)](VERIFICATION.md)

</div>

本目录是 **智护碧水（Bishui-01）** 的独立网站工程，按照 [网站搭建路线图](../docs/网站搭建路线图.md) 实施。使用 React 19、TypeScript、Three.js 与 Vinext（Cloudflare Workers / D1），同时支持**零后端静态展示/答辩包**与**本地 D1 全栈服务版**。

> **English Summary**: This directory contains the web application for BUCT's **Bishui-01** dual-thruster surface-cleaning boat. It builds into both a zero-backend 4-page static showcase (`public.html`, `boat.html`, `lake.html`, `index.html` with a custom Three.js exploded-view & silhouette-outline viewer and K230 `TRASH,x,y` log lab) and a full-stack Vinext + Drizzle D1 server (`/` and `/admin`). See [READFIRST.md](READFIRST.md) for the chronological work log.

网站已完成路线图阶段 1—3 的本地原型、阶段 4 的本地 D1 保存与管理流程、阶段 6A 的公众页面/管理员发布，以及最新四页联动 UI 与 Three.js 3D 交互拆解升级。公开静态入口：[六页演示工作台](https://s-gj0BjR35.html2.link)、[固定公众展示页](https://s-gj0BjR35.html2.link/public.html)（`index.html` 操作仅保存于访客当前浏览器）。

## ⚡ 快速复现方案 / Reproduction Guide

> 环境要求：**Node.js `>= 22.13.0`**（含 `npm`）及支持 WebGL 的现代浏览器。

### 方式一：静态构建与本地预览（推荐，免数据库）

```bash
cd website
npm ci
npm run build:static
npx serve outputs/html2link-site -l 4175
```

浏览器打开：
- 项目总览与 K230 日志实验室：`http://127.0.0.1:4175/public.html`
- 整船 3D 交互爆炸视图：`http://127.0.0.1:4175/boat.html`
- 柳湖固定展示页：`http://127.0.0.1:4175/lake.html`
- 六页管理工作台：`http://127.0.0.1:4175/index.html`

### 方式二：本地全栈服务版（含 Drizzle D1 数据库）

```bash
cd website
npm ci
npm run dev
```

默认访问 `http://localhost:5173/`（公众页）与 `http://localhost:5173/admin`（管理端）。

---

## 静态演示构建

本地答辩入口是 `public.html`，支持读取 K230 控制台日志和串口帧。`boat.html` 展示可交互的整船装配模型。原来的固定柳湖展示放在 `lake.html`，浏览器工作台入口是 `index.html`。日志和 3D 模型均可通过本地静态服务使用。

已有依赖时，在 `website` 目录执行：

```powershell
npm run build:static
```

当前环境若 `npm` 不在 PATH，可直接执行 `node scripts/build-static.mjs`。独立配置 `vite.static.config.ts` 输出到 `outputs/html2link-site/`，包含四个静态入口、JS、CSS、SVG 地图及整船 GLB 模型。将该目录中的内容打包为 `outputs/bishui-html2link.zip`，ZIP 根目录应直接包含 `index.html`，不要再套一层目录。发布只使用这个静态产物，不上传源码、`.env`、`.dev.vars`、数据库或 `node_modules`。

静态初始状态包含 197 条模拟观察和 6 个清理任务，保留柳湖三个分区与六种垃圾类别。`bishui-static-demo-v1` 是独立的浏览器存档键；复核、清理、提示预览及导入恢复只改变此演示存档。清除站点存储会移除修改，其他浏览器或设备不会自动同步，可在“演示设置”导出完整备份。固定公众页不读取访客存档，其统计随下一次网站构建与更新而改变。

原有本地服务与 D1 仍可按下节启动，二者分别使用自己的保存流程。静态包不需要 Sites 项目 ID、管理员邮箱或自购服务器、域名。

## 本地服务版启动

需要 Node.js `>=22.13.0`，并确保 `node`、`npm` 可在终端使用。在项目根目录执行：

```powershell
cd website
npm ci
npm run dev
```

开发服务默认使用 [http://localhost:5173](http://localhost:5173)，以终端输出的实际地址为准。停止服务时在运行终端按 `Ctrl+C`。

`npm run dev` 会先执行本地数据库迁移，再启动网站；首次启动无需先构建。迁移文件由 Drizzle 生成并放在 `drizzle/`，已执行的迁移由 Wrangler 记录，后续启动不会重复执行同一份 SQL。数据库内容保存在项目的 `.wrangler/state/`，重启服务会继续使用该目录。

首页 `/` 为免登录公众页面，读取管理员已经发布的公共快照；尚未发布时显示空状态。管理入口为 `/admin`，需要登录且账号获得服务端管理员授权。开发环境使用 Sites 提供的本地模拟登录身份，不是学校账号登录；本地身份不能代替生产管理员配置，云端身份链路尚未部署验收。

需要指定端口时：

```powershell
npm run dev -- --port 5173
```

依赖安装完成、`node` 可用后，Windows 可以双击本目录的 `start.cmd` 启动，保持终端窗口打开即可。当前工作区已经安装依赖；即使全局 `npm` 暂不可用，也可以在 `website` 目录运行：

```powershell
node scripts/run-framework.mjs dev
```

此命令应用本地迁移并启动服务，不能替代首次依赖安装。在其他电脑首次运行时，仍需先准备 Node.js/npm 并执行 `npm ci`。

需要单独应用本地迁移时，运行 `npm run db:migrate`，或直接执行 `node scripts/migrate-db.mjs`。该脚本使用 `.sites-runtime/` 中生成的本地配置，不要求已有生产构建。不要删除 `.wrangler/state/` 来修复普通启动错误；迁移到其他电脑前先在网页导出完整备份。

## 页面与演示功能

| 页面 | 用途与模式 |
| --- | --- |
| 静态柳湖展示 `lake.html` | 免登录切换水域、查看随构建固定的地图与模拟统计 |
| 静态工作台 `index.html` | 免登录进入下列六页，演示操作仅保存于当前浏览器 |
| 服务版公众首页 `/` | 读取由管理员发布的地图、统计和选定提示语 |
| 服务版管理入口 `/admin` | 登录并通过服务端管理员授权后进入六个管理页面 |
| 水域总览 | 切换本校柳湖与公园、社区示例水域；查看资料状态、分区、统计、趋势和模拟船只状态 |
| 垃圾观察 | 查看与筛选记录，复核瓶子、杯子、树叶、纸团、塑料包装和未知目标六类观察 |
| 清理任务 | 查看任务和关联记录，确认模拟清理并重算待处理与已清理数量 |
| 管理建议 | 根据当前水域与时段计算规则建议，查看统计依据并编辑文字 |
| 公众提示 | 静态版编辑草稿并更新本地提示预览；服务版另有管理员发布与撤下面板 |
| 演示设置 | JSON 观察记录导入/导出、完整备份与恢复、恢复初始演示数据 |

校园水域为用户确认的 **北京化工大学 · 柳湖**。平面图依据地图截图、校园插画和用户后续标注重绘，当前底图已确认，包含校史馆、不规则植被小岛、静心亭、沿岸动物投喂木平台和环湖道路。底图是网站展示与分区操作的参考平面图，不是测绘成果，面积仍待补充。底图见 [SVG](public/maps/liuhu-plan.svg) 与 [PNG](public/maps/liuhu-plan.png)。公园“望月潭”和社区“邻里湾”继续作为示例水域，使用示例面积和平面图。

三个水域的观察记录、清理记录、船位、电量及船只运行状态**仍全部是模拟数据**。柳湖名称真实、底图已确认，不代表已接入本校实船或取得实测结果。柳湖地图默认显示三个彩色分区，可关闭覆盖层查看纯底图。

柳湖当前使用“校史馆侧湖面”“北侧湖湾”“投喂平台与小岛周边”三个分区，分区颜色用于区分操作范围，不表示污染程度或实测边界。公园、社区各保留四个示例分区。点击分区可查看当前时段的观察并进入复核、清理流程。

顶部“选择水域”是总览、垃圾观察、清理任务、管理建议和公众提示共用的全局选择。切换水域会同步切换对应内容，并清除旧水域的分区和搜索条件；刷新页面会恢复上次选择。

公园、社区地图上的点代表人工定义的示例分区，不是垃圾精确坐标。分区数字表示当前时段待处理记录；“—”表示该时段没有观察记录，“？”表示未观察，不能据此推断水面没有垃圾。没有分区的记录保留在统计和列表中，不放置伪造点位。

## 固定时间与统计口径

初始样例时间范围为北京时间 **2026-11-22 至 2026-11-28**，演示时钟截止 **2026-11-28 18:00**。页面切换时段始终使用这个固定时间窗口，不会因电脑日期变化而让初始记录消失。

服务版 `createInitialState()` 仍生成 194 条模拟观察，其中柳湖 64 条。静态版 `createStaticDemoState()` 在该样例上加入树叶、纸团、塑料包装各一条，合计 197 条、柳湖 67 条；静态“恢复初始演示数据”回到这 197 条与 6 个任务。旧服务存档保留原有数量和类别。完整字段、统计口径、导入规则和接口边界见 [数据说明](DATA.md)。

- 所有事件来源为 `simulation`，每条事件保留事件 ID、水域 ID、任务 ID、船只 ID、采集与接收时间。
- 观察记录数、已确认清理数、待处理数分别计算，清理后不删除历史发现。
- 类别统计以已复核记录为口径；待复核记录单独展示。
- 六类观察用于网站功能演示。树叶单独记录，按积聚情况安排清理；树叶和人工复核后的未知目标均可进入清理任务。新增纸团、塑料包装等类别不代表真实视觉模型已具备相应识别能力。
- 重复事件按事件 ID 去重，错误字段、未知水域与非模拟来源不能直接混入演示数据。
- 不将记录数量称为全水域唯一垃圾件数，也不从垃圾记录推断水质等级。

## 服务版数据保存与恢复

本节说明保留的 D1 服务版；当前静态部署使用上文的独立浏览器存档，不执行迁入、服务端保存或公共发布。

本地服务使用兼容 SQLite 的 D1 存储，按登录用户保存一份完整演示状态。每次成功写入递增 `revision`，数据库是成功保存数据的权威来源；浏览器的本地缓存不再作为主数据库。当前结构是演示状态文档存储，还没有拆成设备、观察和任务独立数据库表。

首次连接且该用户数据库为空时，页面会备份并校验旧 `bishui-demo-v1` 浏览器存档，再迁入数据库；没有可迁移旧存档时创建固定演示样例。迁移绑定首次接收该存档的用户空间，不向另一个新登录用户重复导入。数据库已有数据时，以数据库为准，不用陈旧浏览器存档覆盖。

页面上方显示“待保存”“保存中”“已保存”“保存失败”或“版本冲突”。修改先保留本地待保存稿，再按顺序提交；前一批正在保存时，后续修改排队。只有服务端确认成功才显示“已保存”。未写完就关闭页面可能留下待保存稿，因此应查看状态后再结束演示。

已载入页面断网或服务停止后，修改保留为当前用户空间的本地待保存稿，可导出“本页备份”，恢复连接后重试。浏览器禁止本地存储时会停止提交并提示导出，不把只存在于内存的修改冒充已保存。首次打开或刷新仍需连接服务确认登录空间后恢复草稿，这不是完全离线的网站。

如果另一页面已更新数据库，旧版本提交会被拒绝，页面保留本地稿并暂停自动提交。可以先“导出本页备份”，再明确确认“载入数据库版本”；这会放弃本页未保存修改并载入最新数据库内容，不自动合并双方记录。读取失败时仍保留原稿。

当前水域选择仍单独保存在 `bishui-selected-water-v1`，属于当前浏览器偏好。业务数据从本地服务读取，其他浏览器在同一服务、同一登录身份下可读取已保存版本；各页面不会实时自动同步，后续冲突通过版本检查处理。清除浏览器缓存不会删除 D1 已保存数据，但会丢失尚未提交的本地稿。

“演示设置”支持 JSON 观察记录导入/导出和完整备份。恢复备份或恢复初始样例会替换当前登录空间的演示状态，并排队保存到数据库；不会修改其他用户空间。建议先导出完整备份。TXT 报告继续使用当前页面的筛选数据，待保存状态下导出的内容可能尚未提交数据库。

“公众提示”将草稿与选定文案分别保存。点击“采用此提示语”，等待管理数据保存成功，再通过“公众页面发布”面板确认发布；公众首页读取独立公共快照，包含近 7 天汇总统计与选定提示语。管理草稿、内部记录与账号信息不会进入快照，后续管理修改也不会自动公开。撤下后公众首页显示暂无已发布内容，旧版本请求不能恢复该内容；再次展示需由管理员明确重新发布。当前流程在本地服务可用，实际互联网公开访问仍待云端部署。

从旧版进入时保留 `campus` 水域 ID、事件 ID、既有类别、复核与清理结果。校园旧西岸分区映射到“校史馆侧湖面”，旧北侧分区映射到“北侧湖湾”，旧东岸和南侧分区合并映射到“投喂平台与小岛周边”；关联任务随同迁移，保留任务与观察的关系。提示语草稿和已发布内容原样保留；只有精确匹配旧初始模板的任务标题随分区名称更新，用户编辑过的标题保持原样，无需清空存档。

## 静态版五步演示脚本

1. 打开 `index.html`，无需登录；在“水域总览”选择“北京化工大学 · 柳湖”，保留“近 7 天”。说明底图已确认、面积尚未确认，三个彩色分区与业务观察用于演示；关闭再打开分区覆盖层，比较底图与管理范围。
2. 选择“投喂平台与小岛周边”，进入“垃圾观察”，找到待复核记录，从六类观察中确认类别；回到总览检查当前分区及分类统计。旧存档里未出现的新类别可以为零，不自动更改历史类别。
3. 保持全局选择为柳湖，打开“清理任务”，查看关联记录并确认一次模拟清理；检查已清理数增加、待处理数减少，历史观察仍然保留。
4. 打开“管理建议”说明当前水域与时段的统计依据；进入“公众提示”，编辑校园提示语并点击“更新本地提示预览”。再打开 `lake.html`，说明此页展示固定版本，当前浏览器的修改不会影响公众页或其他访客。
5. 确认浏览器保存状态后刷新，检查记录与水域选择；导出 TXT 报告及完整备份。切到“邻里湾”展示离线与空时段。需要重演时恢复初始样例，回到 197 条观察与 6 个任务。实际已执行的检查以 [验证记录](VERIFICATION.md) 为准。

## 检查与构建

```powershell
npm test
npm run typecheck
npm run build
npm run build:static
```

本轮全量 58 项测试（`tests/*.test.ts`）、TypeScript 检查（`npm run typecheck`）、静态构建（`npm run build:static`）和服务端构建均通过，本地桌面与手机端检查已完成。前一轮服务版 47 项测试及 1440px/390px 检查作为历史记录保留。平台已确认静态站点发布与审核通过；公网复核及校园网、移动网络的实际结果以 [验证记录](VERIFICATION.md) 为准。Node.js 22 较早版本如不能直接执行 TypeScript，可使用 `node --experimental-strip-types --test tests/*.test.ts`，或升级到较新的 Node.js 22/24。

`npm run build` 生成构建产物，不会部署网站。构建后可使用 `npm start` 在本地预览 Worker；首次使用该方式前先运行 `npm run db:migrate`，以终端输出地址为准。构建后的 Worker 不提供开发环境的模拟登录，正式登录由 Sites 托管入口提供；日常本地演示请使用 `npm run dev` 或 `start.cmd`。

## 代码位置

地图源文件是 `public/maps/liuhu-plan.svg`；分区覆盖范围定义在 `lib/liuhu-zones.ts`。修改底图或分区后，运行 `node scripts/render-liuhu-map.mjs`，同步生成湖面裁切路径、网站底图和独立分区 SVG/PNG，避免地图与交互覆盖层错位。

| 路径 | 内容 |
| --- | --- |
| `static/index.html`、`static/dashboard-entry.tsx` | 免登录静态工作台入口 |
| `static/public.html`、`static/defense-entry.tsx` | 项目总览与 K230 识别日志实验室入口 |
| `static/boat.html`、`static/boat-entry.tsx` | 整船 Three.js 3D 交互拆解展示入口 |
| `static/lake.html`、`static/public-entry.tsx` | 固定柳湖展示入口 |
| `static/defense-header.tsx`、`static/defense.css` | 四页联动导航栏与静态展示主题样式 |
| `components/boat-model-viewer.tsx`、`types/three-shims.d.ts` | Three.js 3D 爆炸分解、橙色轮廓高亮与镜头聚焦引擎 |
| `lib/k230-log.ts`、`tests/k230-log.test.ts` | K230 `TRASH,x,y` 串口帧解析与单元测试 |
| `READFIRST.md` | 每次开发与迭代的详细工作日志（Work Log） |
| `static/demo-seed.ts` | 197 条静态模拟样例 |
| `hooks/use-browser-demo-storage.ts` | 独立浏览器演示存档，不连接业务 API |
| `vite.static.config.ts`、`scripts/build-static.mjs` | 静态构建配置与产物准备 |
| `app/page.tsx`、`components/public-site.tsx` | 免登录公众首页、地图与统计展示 |
| `app/admin/page.tsx`、`app/dashboard.tsx` | 管理入口授权、总览与观察交互 |
| `app/dashboard.css` | 工作台样式与响应式布局 |
| `components/work-pages.tsx` | 任务、建议、提示语与设置页面 |
| `components/water-map.tsx` | SVG 水域示意图、分区选择及缩放 |
| `components/liuhu-map.tsx` | 柳湖参考底图、三个彩色分区与地图交互 |
| `lib/demo.ts` | 数据定义、固定样例、统计、校验与规则建议 |
| `lib/server/demo-store.ts`、`lib/server/demo-api.ts` | 用户状态存储、压缩、版本校验与请求处理 |
| `app/api/v1/demo-state/route.ts` | 管理状态 GET/PUT 接口 |
| `lib/server/admin-access.ts` | 服务端管理员名单检查 |
| `lib/public-snapshot.ts`、`lib/server/publication-store.ts` | 公共字段投影、快照存储、源空间与并发版本检查 |
| `app/api/v1/public-site/route.ts`、`app/api/v1/publication/route.ts` | 匿名读取与管理员发布接口 |
| `components/publication-panel.tsx` | 发布确认、状态刷新与撤下操作 |
| `lib/demo-storage-client.ts`、`hooks/use-demo-storage.ts` | 顺序保存、本地待保存稿与冲突恢复 |
| `db/schema.ts`、`drizzle/` | D1 表定义与生成的数据库迁移 |
| `scripts/migrate-db.mjs` | 本地 D1 迁移入口 |
| `tests/demo.test.ts` | 业务规则测试 |
| `DESIGN.md` | 视觉方向与设计约定 |
| `DATA.md` | 数据字段、统计定义、导入与接口边界 |
| `start.cmd` | Windows 本地启动入口，需已安装依赖 |
| `.openai/hosting.json` | D1 绑定为 `DB`，R2 尚未启用 |

## 后续阶段

`/api/v1/demo-state` 是按已授权管理员身份隔离的管理状态保存接口，不是路线图阶段 6 的设备上报接口。公众页面、服务端管理员检查和公共快照发布撤下已完成本地验收；R2 图片存储、独立设备身份、设备观测上报、实船联调、PyTRIO 与全功能云端管理部署尚未完成。本次静态发布不代表云端鉴权已经部署验收。

静态适配与阶段 8 的 html2.link 发布已完成，继续复核公开访问并交付二维码；校园网及移动网络待用户实测。全功能云端管理、阶段 5 建议草稿及依据快照持久化、阶段 6 设备接口、阶段 7 扩展验收后续继续。模型凭据仅在实际接入时通过服务端秘密配置提供，不写入前端或仓库。本轮不购买服务器或域名，不操作 GitHub 协作申请和推送。

阶段 6A 已实现由指定管理员从受控管理数据源明确发布独立公共快照，公众页面沿用已确认地图并读取统计摘要及选定提示语，保留模拟标识、统计时间范围和发布时间。发布请求绑定当前管理空间身份，并检查源数据和公共版本，防止身份切换或并发修改导致误发布。公众只读接口不开放每用户演示状态；内部草稿、管理记录和身份信息不公开。普通登录账号不自动获得管理权限，管理页面和接口均由服务端校验授权。

阶段 8 本轮交付可匿名访问的静态 HTTPS 网址和二维码，不依赖开发电脑持续开机。生产身份、服务端授权、共享数据库持久化和云端回退待恢复全功能管理时单独部署验收；不再将 Sites 连接恢复或管理员邮箱作为本次静态发布的前置条件。详细范围以 [网站搭建路线图](../docs/网站搭建路线图.md) 为准。

## 获得公开网址与二维码

2026-11-28 21:42（北京时间）已正式发布：

- 工作台：[https://s-gj0BjR35.html2.link](https://s-gj0BjR35.html2.link)
- 固定公众页：[public.html](https://s-gj0BjR35.html2.link/public.html)
- 二维码文件：`outputs/liuhu-website-qr.png`、`outputs/liuhu-website-qr.svg`，指向工作台正式网址。
- 平台状态：API确认 `published=true`、`auditStatus=passed`，`contentVersion` 与本次提交的产物匹配。
- 托管计费：10 个文件、解压后 601,362 字节，S 档每天 2 积分，auto 自动续期。平台当时显示免费账户每日赠 5 积分；持续有效仍以账户积分和平台续期状态为准，不承诺永久免费。
- 验证进度：本地桌面与手机检查完成，本机公网HTTP与浏览器访问验证通过；校园网和移动网络待用户实测。

本次发布及后续更新按以下流程执行：

1. 构建并检查 `outputs/html2link-site/`，将目录内容打包为 `outputs/bishui-html2link.zip`。本地验证两个入口、六页操作、地图加载、手机布局与浏览器存档，确认不依赖业务 API。
2. 登录 [html2.link 站点发布](https://html2.link/sites/new)，上传 ZIP，按平台预检核对入口、文件数、体积、积分费用、有效期和续期方式。ZIP 发布需要平台账号和积分；不承诺长期免费，发布设置以实际页面为准。[官方说明](https://html2.link/guide/site-publish/index.md)
3. 发布后等待审核并核对最终状态；只有网站确已发布、未过期且实际链接可访问，才登记公开网址。上传待审或超时不代表上线，先查询同一次提交，避免重复创建与重复扣费。
4. 使用无痕浏览器和未登录手机访问实际 HTTPS 地址，检查首页工作台、`public.html`、地图与资源；再用校园网和移动网络分别验证。关闭开发服务或开发电脑后，托管页面仍应能访问；浏览器操作不应影响另一访客。
5. 根据已核验的实际网址生成可下载 PNG/SVG 二维码。默认二维码进入首页演示工作台；固定公众展示可使用 `public.html?water=campus`，另两个水域使用 `park`、`community`。扫码检查实际页面，网址改变时重新生成。
6. 后续更新先重建静态产物、保留上一版 ZIP，再对同一站点更新内容并核验原网址。记录平台有效期和续期状态；浏览器演示修改不会自动进入下一次网站构建或其他访客的数据。

后续更新保持同一站点地址，并记录平台续期与实际访问结果。原有服务版代码及本地 D1 保留，后续云端管理部署另行安排。
