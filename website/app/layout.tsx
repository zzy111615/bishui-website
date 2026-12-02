import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "智护碧水 · 水域环境管理平台",
  description: "多水域巡查、观察复核与清洁维护的交互演示平台。所有数据均为模拟示例。",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">{children}</body>
    </html>
  );
}
