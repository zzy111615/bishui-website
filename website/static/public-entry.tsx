import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import PublicSite from "../components/public-site";
import { createPublicSnapshot } from "../lib/public-snapshot";
import { DEMO_END } from "../lib/demo";
import { createStaticDemoState } from "./demo-seed";
import "../app/globals.css";

const snapshot = createPublicSnapshot(createStaticDemoState(), DEMO_END);
createRoot(document.getElementById("root")!).render(<StrictMode><PublicSite staticSnapshot={snapshot} demoHref="./index.html" /></StrictMode>);
