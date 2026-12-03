import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const projectPath = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  root: `${projectPath}static`,
  base: "./",
  plugins: [react()],
  publicDir: false,
  css: { postcss: projectPath },
  resolve: { alias: { "@": projectPath } },
  build: {
    outDir: `${projectPath}outputs/html2link-site`,
    emptyOutDir: true,
    sourcemap: false,
    cssMinify: "esbuild",
    rollupOptions: {
      input: {
        index: `${projectPath}static/index.html`,
        public: `${projectPath}static/public.html`,
        lake: `${projectPath}static/lake.html`,
        boat: `${projectPath}static/boat.html`,
      },
    },
  },
});
