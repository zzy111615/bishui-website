"use client";

import { useEffect, useRef, useState } from "react";
import { Globe2, RefreshCw, Send, X } from "lucide-react";
import { WATER_BODIES, getObservations, summarize, type DemoState } from "../lib/demo";
import type { PublicEnvelope } from "../lib/public-snapshot";
import "./publication-panel.css";

type PublicationStatus = PublicEnvelope & { sourceRevision: number; sourceWorkspaceId: string };
type Props = { state: DemoState; sourceRevision: number; workspaceId: string | null; ready: boolean };
const formatDate = (value: string) => new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

export function PublicationPanel({ state, sourceRevision, workspaceId, ready }: Props) {
  const [publication, setPublication] = useState<PublicationStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [action, setAction] = useState<"publish" | "withdraw" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const mounted = useRef(false);
  const running = useRef(false);
  const request = useRef<AbortController | null>(null);
  const matchingWorkspace = publication?.sourceWorkspaceId === workspaceId;

  async function loadStatus() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch("/api/v1/publication", { cache: "no-store", signal: controller.signal });
      const result = await response.json() as PublicationStatus & { error?: string };
      if (!response.ok) throw new Error(result.error || "无法读取发布状态。");
      if (mounted.current && request.current === controller) { setPublication(result); setUncertain(false); }
    } catch (caught) {
      if (mounted.current && request.current === controller) setError(caught instanceof Error && caught.name !== "AbortError" ? caught.message : "读取发布状态超时，请重试。");
    } finally {
      clearTimeout(timer);
      if (request.current === controller) {
        running.current = false;
        if (mounted.current) setBusy(false);
      }
    }
  }

  useEffect(() => {
    mounted.current = true;
    void loadStatus();
    return () => { mounted.current = false; request.current?.abort(); request.current = null; running.current = false; };
  }, []);

  useEffect(() => {
    if (action) dialog.current?.showModal();
    else dialog.current?.close();
  }, [action]);

  async function submit() {
    if (!action || !publication || running.current || uncertain || (action === "publish" && (!ready || !workspaceId || !matchingWorkspace))) return;
    running.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    const selectedAction = action;
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch("/api/v1/publication", {
        method: "POST", signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: selectedAction, baseRevision: publication.revision, ...(selectedAction === "publish" ? { sourceRevision, workspaceId } : {}) }),
      });
      const result = await response.json() as PublicationStatus & { error?: string };
      if (!response.ok) {
        if (response.status === 409 && mounted.current) setUncertain(true);
        throw new Error(result.error || "操作未完成，请刷新发布状态后重试。");
      }
      if (mounted.current) {
        setPublication(result);
        setAction(null);
        setMessage(selectedAction === "publish" ? "已更新公众页面，所有水域使用本次发布的统计与选定提示语。" : "已撤下公开内容，公众页面将显示暂无已发布内容。");
      }
    } catch (caught) {
      if (mounted.current) {
        setAction(null);
        setUncertain(true);
        setError(caught instanceof Error && caught.name !== "AbortError" ? caught.message : "暂未确认操作结果，请刷新发布状态后查看，避免重复提交。");
      }
    } finally {
      clearTimeout(timer);
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return <section className="panel publication-panel" aria-labelledby="publication-heading">
    <div className="panel-header"><div><h2 id="publication-heading"><Globe2 size={20} aria-hidden="true" />公众页面发布</h2><p className="muted">发布全部水域的近 7 天汇总与选定提示语。</p></div><a href="/" className="button secondary" target="_blank" rel="noopener noreferrer">查看公众首页</a></div>
    <div className="publication-body">
      <div className="publication-status"><span className={`badge ${publication?.snapshot ? "green" : "neutral"}`}>{publication ? publication.snapshot ? "已有公开版本" : "尚无公开内容" : "正在连接"}</span>{publication?.snapshot && <span>最近发布：{formatDate(publication.snapshot.publishedAt)}</span>}</div>
      <p>管理记录保存后不会自动公开。发布时仅更新地图、汇总统计和已选定的提示语；提示语草稿与内部记录保留在管理端。</p>
      <div className="publication-water-list">{WATER_BODIES.map(water => {
        const summary = summarize(getObservations(state, water.id, 7));
        const notice = state.notices.find(item => item.waterId === water.id);
        return <div key={water.id}><strong>{water.name}</strong><span>{summary.total} 条观察 · {summary.collected} 条已清理</span><small>{notice?.published ? "包含选定提示语" : "暂无选定提示语"}</small></div>;
      })}</div>
      {!ready && <p className="publication-hint">请等待页面上方显示“已保存”，再发布当前数据。</p>}
      {publication && !matchingWorkspace && <p className="publication-error" role="alert">当前登录账号与已载入的数据空间不一致。请先保留未保存修改，再重新登录并载入对应数据。</p>}
      {message && <p className="publication-feedback" role="status">{message}</p>}
      {error && <p className="publication-error" role="alert">{error}{uncertain ? " 请先刷新发布状态。" : ""}</p>}
      <div className="publication-actions"><button type="button" className="button primary" disabled={!ready || busy || !publication || uncertain || !matchingWorkspace} onClick={() => setAction("publish")}><Send size={16} />{publication?.snapshot ? "更新公开内容" : "发布到公众页面"}</button><button type="button" className="button secondary" disabled={busy || !publication?.snapshot || uncertain} onClick={() => setAction("withdraw")}>撤下公开内容</button><button type="button" className="button secondary" disabled={busy} onClick={() => void loadStatus()}><RefreshCw size={16} />{busy ? "处理中…" : "刷新发布状态"}</button></div>
    </div>
    <dialog ref={dialog} className="publication-dialog" aria-labelledby="publication-confirm-heading" onCancel={event => { event.preventDefault(); if (!busy) setAction(null); }}>
      <div className="publication-dialog-heading"><h2 id="publication-confirm-heading">{action === "withdraw" ? "撤下全部公开内容" : "确认本次公开内容"}</h2><button type="button" className="icon-button" aria-label="关闭发布确认" disabled={busy} onClick={() => setAction(null)}><X size={20} /></button></div>
      <p>{action === "withdraw" ? "全部水域的公开统计和提示语将暂时不可见，管理数据继续保留。" : "柳湖、望月潭和邻里湾的地图、近 7 天模拟统计与选定提示语将展示在公众页面，任何打开网址的访客都能查看。"}</p>
      <p className="muted">{action === "withdraw" ? "之后可以重新发布已保存的管理数据。" : "统计时段固定截至 2026 年 11 月 28 日 18:00；未选定的提示语草稿不会公开。"}</p>
      <div className="publication-actions"><button type="button" className="button secondary" disabled={busy} onClick={() => setAction(null)}>取消</button><button type="button" className="button primary" disabled={busy || (action === "publish" && (!ready || !matchingWorkspace))} onClick={() => void submit()}>{busy ? "正在处理…" : action === "withdraw" ? "确认撤下" : "确认发布"}</button></div>
    </dialog>
  </section>;
}
