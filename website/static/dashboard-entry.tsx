import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { DashboardView } from "../app/dashboard";
import { useBrowserDemoStorage } from "../hooks/use-browser-demo-storage";
import { createStaticDemoState } from "./demo-seed";
import "../app/globals.css";

const initialState = createStaticDemoState();

function StaticDashboard() {
  const storage = useBrowserDemoStorage(initialState);
  return <DashboardView storage={storage} staticDemo initialState={initialState} />;
}

createRoot(document.getElementById("root")!).render(<StrictMode><StaticDashboard /></StrictMode>);
