import { build } from "vite";
import { copyFile, mkdir, readdir, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
await build({ configFile: resolve(root, "vite.static.config.ts") });
const output = resolve(root, "outputs/html2link-site");
await mkdir(resolve(output, "maps"), { recursive: true });
await mkdir(resolve(output, "boat"), { recursive: true });
for (const name of ["liuhu-plan.svg", "liuhu-management-base.svg"]) {
  await copyFile(resolve(root, "public/maps", name), resolve(output, "maps", name));
}
for (const name of ["bishui-01-perspective.jpg", "bishui-01-exploded.jpg", "defense-boat.glb", "defense-boat.jpg"]) {
  await copyFile(resolve(root, "public/boat", name), resolve(output, "boat", name));
}
await copyFile(resolve(root, "public/favicon.svg"), resolve(output, "favicon.svg"));
const files = await readdir(output, { recursive: true, withFileTypes: true });
let bytes = 0;
let count = 0;
for (const file of files) {
  if (!file.isFile()) continue;
  count++;
  bytes += (await stat(resolve(file.parentPath, file.name))).size;
}
console.log(`Static artifact: ${output}`);
console.log(`Files: ${count}; uncompressed size: ${bytes} bytes (${(bytes / 1024 / 1024).toFixed(2)} MiB)`);
