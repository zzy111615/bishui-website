import { useState } from "react";
import { createRoot } from "react-dom/client";
import { LayoutDashboard, RotateCcw, Terminal, Waves } from "lucide-react";
import { BoatModelViewer, type BoatPartId, type BoatViewId } from "../components/boat-model-viewer";
import { DefenseHeader } from "./defense-header";
import "./defense.css";

const BOAT_PARTS: Array<{ id: BoatPartId; view: BoatViewId; tag: string; title: string; desc: string }> = [
  {
    id: "hull",
    view: "iso",
    tag: "船体结构",
    title: "360 mm 双泡沫浮体与跨体木架",
    desc: "采用高浮力蓝色双体泡沫与原木跨体结构，中间形成天然导流通道；整船轻量紧凑，单人即可沿柳湖岸边分区投放与回收。",
  },
  {
    id: "vision",
    view: "bow",
    tag: "视觉避障",
    title: "K230 机载视觉与前部黄蓝超声波",
    desc: "盒盖上方通过黄蓝双支架搭载 WonderMK K230 识别漂浮瓶/杯（≤10Hz 输出 TRASH,x,y），船头两侧配置黄蓝外壳超声波近岸防撞。",
  },
  {
    id: "propulsion",
    view: "stern",
    tag: "双动力系统",
    title: "船尾水下双推进器 + 双空气桨",
    desc: "船尾兼备水下 Ø30 双推进器与木平台双风力空气桨，支持差速趋近控制；配合 MPU6050 监测船体倾角并自动限推停机。",
  },
  {
    id: "net",
    view: "bottom",
    tag: "被动收集",
    title: "船底可拆卸尼龙网与回折六钩",
    desc: "采用盒底无斜撑回折六钩挂装菱形尼龙网与粉色管状网口，顺水流引入漂浮瓶/杯，回岸拆网即可倾倒维护。",
  },
  {
    id: "core",
    view: "top",
    tag: "核心电控",
    title: "透明防水核心舱与盒内主控栈",
    desc: "260×200×50 mm 透明防水盒封装 STM32 开发板、面包板、驱动模块、电池包与 OLED 屏，盒盖规整盘线并胶带压紧。",
  },
];

function BoatPage() {
  const [activeView, setActiveView] = useState<BoatViewId>("iso");
  const [selectedPart, setSelectedPart] = useState<BoatPartId | null>(null);
  const [exploded, setExploded] = useState(false);

  const handleClickPart = (part: (typeof BOAT_PARTS)[number]) => {
    if (selectedPart === part.id) {
      // Clicking active part again reassembles and clears highlight
      setSelectedPart(null);
      setExploded(false);
      setActiveView("iso");
    } else {
      // Explode model + apply thick glowing outline highlight + fly camera to part
      setSelectedPart(part.id);
      setExploded(true);
      setActiveView(part.view);
    }
  };

  return (
    <div className="defense-page">
      <DefenseHeader page="boat" />

      <main className="defense-width defense-main">
        <section className="boat-hero-bar" aria-labelledby="boat-title">
          <div>
            <span className="eyebrow">碧水 01 号 · 实船三维结构拆解</span>
            <h1 id="boat-title">整船 3D 交互展厅</h1>
            <p>
              点击右侧任意核心部件（或直接点击 3D 船体上的部件），模型将自动展开<strong>爆炸拆解视图</strong>并为选中部件叠加<strong>外圈粗线高光</strong>；再次点击即可合拢复原。
            </p>
          </div>
          <div className="heading-actions">
            <a className="defense-button is-secondary" href="./public.html#k230-lab">
              <Terminal size={16} aria-hidden="true" />
              核验 K230 识别日志
            </a>
            <a className="defense-button" href="./index.html">
              <LayoutDashboard size={16} aria-hidden="true" />
              进入管理工作台
            </a>
          </div>
        </section>

        <section className="boat-studio-grid" aria-label="三维装配模型与部件结构导览">
          <div className="boat-stage-card">
            <BoatModelViewer
              activeView={activeView}
              onSelectView={(v) => {
                setActiveView(v);
                setSelectedPart(null);
              }}
              highlightedPart={selectedPart}
              onSelectPart={(p) => {
                setSelectedPart(p);
                if (p) {
                  setExploded(true);
                  const found = BOAT_PARTS.find((item) => item.id === p);
                  if (found) setActiveView(found.view);
                }
              }}
              exploded={exploded}
              onToggleExploded={(next) => {
                setExploded(next);
                if (!next) setSelectedPart(null);
              }}
              initialAutoRotate={false}
              hint="拖动旋转 · 滚轮缩放 · 点击右侧部件或船身即可爆炸高光"
            />
          </div>

          <aside className="boat-parts-panel" aria-label="船体部件导览">
            <div className="boat-parts-head">
              <div>
                <h2 className="boat-parts-title">点击部件 · 爆炸拆解并高光标注</h2>
                <p className="boat-parts-sub">共 5 处核心子系统，再次点击选中卡片可合拢装配。</p>
              </div>
              {selectedPart && (
                <button
                  type="button"
                  className="defense-button is-secondary is-sm"
                  onClick={() => {
                    setSelectedPart(null);
                    setExploded(false);
                    setActiveView("iso");
                  }}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  合拢复原
                </button>
              )}
            </div>
            {BOAT_PARTS.map((part) => {
              const isActive = selectedPart === part.id;
              return (
                <button
                  key={part.id}
                  type="button"
                  className={`part-card ${isActive ? "is-active" : ""}`}
                  aria-pressed={isActive}
                  onClick={() => handleClickPart(part)}
                >
                  <div className="part-card-top">
                    <strong>{part.title}</strong>
                    <span className="part-view-tag">{isActive ? "高光拆解中" : part.tag}</span>
                  </div>
                  <p>{part.desc}</p>
                </button>
              );
            })}
          </aside>
        </section>

        <section aria-labelledby="cad-title">
          <div className="section-head">
            <div>
              <span className="eyebrow">最终版工程渲染对照</span>
              <h2 id="cad-title">视频实物版整船透视与分层爆炸视图</h2>
            </div>
            <p>基于最终版《视频实物版 · 盒盖 K230 双动力清洁船》模型渲染，直观展示双浮体、核心舱、双动力与挂网装配关系。</p>
          </div>
          <div className="cad-grid">
            <figure className="cad-card">
              <img src="./boat/bishui-01-perspective.jpg" alt="碧水 01 号最终版整船船头透视装配渲染图" />
              <figcaption>
                <strong>最终版整船船头透视装配图</strong>
                <span>展示蓝色双泡沫浮体、盒盖 K230 黄蓝双支架、前部双超声波、船尾双空气桨与水下双推进器完整装配。</span>
              </figcaption>
            </figure>
            <figure className="cad-card">
              <img src="./boat/bishui-01-exploded.jpg" alt="碧水 01 号最终版整船分层爆炸分解图" />
              <figcaption>
                <strong>最终版整船分层爆炸分解图</strong>
                <span>由上至下依次展开 K230 视觉、盒盖盘线、盒内 STM32/面包板、260×200 透明盒、双动力组件、回折六钩与尼龙网。</span>
              </figcaption>
            </figure>
          </div>
        </section>
      </main>

      <footer className="defense-footer">
        <div className="defense-width defense-footer-inner">
          <div className="footer-brand">
            <Waves size={18} aria-hidden="true" />
            <span>智护碧水 · 碧水 01 号整船 3D 展示</span>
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

createRoot(document.getElementById("root")!).render(<BoatPage />);
