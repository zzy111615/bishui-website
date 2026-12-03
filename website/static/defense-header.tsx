import { Box, Compass, LayoutDashboard, Waves } from "lucide-react";

export function DefenseHeader({ page }: { page: "logs" | "boat" }) {
  return (
    <header className="defense-header">
      <div className="defense-width defense-header-inner">
        <a href="./public.html" className="defense-brand">
          <span className="defense-brand-icon">
            <Waves size={22} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <span className="defense-brand-text">
            <strong>智护碧水</strong>
            <small>碧水 01 号 · 水面清洁与监测系统</small>
          </span>
        </a>
        <nav className="defense-nav" aria-label="站点导航">
          <a href="./public.html" aria-current={page === "logs" ? "page" : undefined}>
            <Compass size={16} aria-hidden="true" />
            <span>项目总览</span>
          </a>
          <a href="./boat.html" aria-current={page === "boat" ? "page" : undefined}>
            <Box size={16} aria-hidden="true" />
            <span>整船 3D</span>
          </a>
          <a href="./lake.html">
            <Waves size={16} aria-hidden="true" />
            <span>柳湖观察</span>
          </a>
          <a href="./index.html" className="defense-nav-cta">
            <LayoutDashboard size={16} aria-hidden="true" />
            <span>管理工作台</span>
          </a>
        </nav>
      </div>
    </header>
  );
}
