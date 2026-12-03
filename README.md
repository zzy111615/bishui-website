<div align="center">

# 🌊 智护碧水 · Bishui-01 水域监测与双动力清洁船展示平台

**BUCT Liuhu Lake Water Surface Management & Dual-Thruster Autonomous Cleaning Boat Showcase**

[![React](https://img.shields.io/badge/React-19.2-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-0.172-000000?style=flat-square&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.13.0-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Static Build](https://img.shields.io/badge/Tests-58%20Passed-16a34a?style=flat-square)](#3-验证与构建--verification--build)

[中文文档](#-中文概览) · [English Overview](#-english-overview) · [本地复现方案](#-本地复现与运行方案--reproduction-guide) · [更新日志 (READFIRST)](website/READFIRST.md)

</div>

---

## 📖 中文概览

**智护碧水（Bishui-01）** 是北京化工大学针对**柳湖校园水域**研发的双动力自主巡检与漂浮物清理船配套可视化与管理演示平台。项目结合 **K230 机载视觉识别**、**STM32 差速双推进与倾角保护**、**Three.js 交互式 3D 爆炸拆解模型**以及 **六页水域管理工作台**，同时提供零后端依赖的纯静态答辩/部署版本与基于 Cloudflare D1 的本地全栈服务版本。

### 四大核心页面入口

| 入口文件 | 页面定位 | 核心功能 |
| :--- | :--- | :--- |
| `public.html` | **项目总览 & K230 识别实验室** | 首屏实时 3D 船体预览、四大硬件规格卡片、四步工作流、K230 `TRASH,x,y` 日志一键载入 / 拖拽解析 / SVG 视口叠加 / CSV 导出 |
| `boat.html` | **整船 3D 交互拆解展示** | 基于 Three.js WebGL 渲染，点击五大子系统卡片或直接点击 3D 模型部件即可触发**平滑爆炸分解 + 橙色轮廓高亮 (`#ff6a00`) + 镜头聚焦**，附带 Cycles 工程对比图 |
| `lake.html` | **柳湖观察（固定公众展示页）** | 校园柳湖矢量底图与三色分区（校史馆侧湖面 / 北侧湖湾 / 投喂平台与小岛周边）、模拟统计数据与多水域切换 |
| `index.html` | **六页管理工作台（静态演示版）** | 水域总览、垃圾观察复核、清理任务调度、规则管理建议、公众提示编辑、JSON 备份恢复（`localStorage` 独立存档） |

> 💡 每次迭代的详细改动记录请查看 [website/READFIRST.md](website/READFIRST.md)；完整技术细节与 D1/静态部署规范见 [website/README.md](website/README.md)。

---

## 🌐 English Overview

**Bishui-01 (智护碧水)** is the web visualization, telemetry replay, and water-management showcase platform for Beijing University of Chemical Technology (BUCT)'s dual-thruster surface-cleaning boat on **Liuhu Lake**. It integrates **WonderMV K230 YOLOv8** detection logs, **STM32F103C8T6 + MPU6050** propulsion/tilt protection specs, a custom **Three.js interactive 3D exploded-view & silhouette-outline viewer**, and a **6-tab lake management workspace**.

### Four Static Entry Pages

| Entry | Role | Highlights |
| :--- | :--- | :--- |
| `public.html` | **Project Overview & K230 Log Lab** | Interactive 3D Hero boat, 4 hardware spec cards, 4-step workflow, 1-click K230 `TRASH,x,y` log parser with drag-and-drop upload, SVG camera viewfinder overlay, and CSV export |
| `boat.html` | **Interactive 3D Boat & Exploded View** | Custom Three.js (`GLTFLoader` + `OrbitControls` + `OutlinePass` with `NormalBlending`) engine supporting click-to-explode, `#ff6a00` silhouette highlight, camera fly-to, and Cycles engineering renders |
| `lake.html` | **Liuhu Lake Public View** | Verified BUCT Liuhu Lake vector map with 3 color-coded zones, simulated observation metrics, and demo water-body switcher |
| `index.html` | **6-Tab Management Workspace** | Overview, Trash Observations, Cleanup Tasks, Rule-Based Advisories, Public Notice Editor, and JSON Backup/Restore (persisted locally in `localStorage`) |

---

## 🛠️ 本地复现与运行方案 / Reproduction Guide

### 环境要求 / Prerequisites

- **Node.js**: `>= 22.13.0`（推荐 Node.js 22 LTS 或 24）
- **npm**: 随 Node.js 自带
- **Git** & 现代浏览器（Chrome / Edge / Safari，需支持 WebGL）

### 方案 A：一键静态构建与本地预览（推荐，答辩 / 演示最快方式）

静态模式不依赖数据库或登录服务，直接生成纯前端产物（含 4 个 HTML 入口、JS/CSS、SVG 地图与 `defense-boat.glb`）。

```bash
# 1. 克隆仓库 / Clone repository
git clone https://github.com/zzy111615/bishui-website.git
cd bishui-website/website

# 2. 安装依赖 / Install dependencies
npm ci

# 3. 构建静态站点 / Build static bundle -> outputs/html2link-site/
npm run build:static

# 4. 启动本地静态预览服务器 / Serve static output locally
npx serve outputs/html2link-site -l 4175
# 或者使用 Python / Or with Python:
# python3 -m http.server 4175 --directory outputs/html2link-site
```

启动后在浏览器访问：
- 项目总览：`http://127.0.0.1:4175/public.html`
- 整船 3D 拆解：`http://127.0.0.1:4175/boat.html`
- 柳湖观察：`http://127.0.0.1:4175/lake.html`
- 管理工作台：`http://127.0.0.1:4175/index.html`

> **一键部署静态站点**：将 `website/outputs/html2link-site/` 目录下的全部内容打包为 ZIP（根目录直接包含 `index.html`），即可直接上传至 `html2.link`、GitHub Pages、Cloudflare Pages 或 Vercel。

### 方案 B：全栈本地服务版（含 Drizzle + 本地 Cloudflare D1 数据库）

如需体验服务端管理员鉴权、D1 状态持久化与公共快照发布流程：

```bash
cd bishui-website/website
npm ci

# 自动执行 Drizzle D1 本地迁移并启动开发服务器（默认端口 5173）
npm run dev
```

- 公众首页：`http://localhost:5173/`
- 管理后台：`http://localhost:5173/admin`
- 如需单独执行数据库迁移：`npm run db:migrate`

### 3. 验证与构建 / Verification & Build

在 `website/` 目录下运行以下命令验证全部单元测试、类型检查与构建产物：

```bash
npm test          # 运行单元测试（当前 58/58 通过）
npm run typecheck # TypeScript 静态类型检查
npm run build:static  # 静态展示站构建（输出至 outputs/html2link-site/）
npm run build         # 全栈 Vinext / Worker 构建
```

---

## 📂 仓库结构 / Repository Structure

```text
bishui-website/
├── README.md                     # 仓库总览与中英双语复现指南（本文件）
├── docs/                         # 网站功能方案与搭建路线图
│   ├── 网站功能与实施方案.md
│   └── 网站搭建路线图.md
└── website/                      # 网站核心工程（React + TypeScript + Three.js + Vinext）
    ├── READFIRST.md              # 📋 每次开发与迭代的详细工作日志
    ├── README.md                 # 📘 详细技术说明、数据口径与部署流程
    ├── DATA.md / DESIGN.md / VERIFICATION.md
    ├── static/                   # 4 个静态入口（public.html / boat.html / lake.html / index.html）
    ├── components/               # Three.js 3D 查看器、柳湖地图、工作台与公众页组件
    ├── app/                      # Next/Vinext 页面路由与服务端接口
    ├── lib/                      # 数据模型、K230 日志解析器、D1 存储与状态管理
    ├── public/boat/              # defense-boat.glb 3D 模型与 Cycles 渲染工程图
    ├── public/maps/              # 柳湖矢量底图与分区图（SVG / PNG）
    └── tests/                    # 58 项单元测试（demo.test.ts、k230-log.test.ts 等）
```

---

## 🔗 相关文档 / Documentation Index

- **[website/READFIRST.md](website/READFIRST.md)** — 每次改动记录与版本演进摘要（Work Log）
- **[website/README.md](website/README.md)** — 网站完整技术文档、数据口径与 html2.link 部署细节
- **[website/DESIGN.md](website/DESIGN.md)** — 视觉规范与界面设计约定
- **[website/DATA.md](website/DATA.md)** — 模拟数据结构、K230 串口协议与统计口径
- **[docs/网站搭建路线图.md](docs/网站搭建路线图.md)** — 项目分阶段建设规划
