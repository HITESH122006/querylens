import { readdirSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
const proxy = {
  "/api/": { target: "http://127.0.0.1:8000", changeOrigin: true },
};
// Include only the two archived join profiles, never executable candidates.
const { queries, profiles, index, summary, equivalence } = JSON.parse(
  gunzipSync(
    readFileSync(
      new URL("../experiments/results/verified1.json.gz", import.meta.url),
    ),
  ).toString(),
).cases.D;
// Include licenses for the entire production dependency tree, even if shaken out.
function notices() {
  const root = new URL("./", import.meta.url);
  const lock = JSON.parse(
    readFileSync(new URL("package-lock.json", root), "utf8"),
  );
  const sections: string[] = [];
  for (const [path, pkg] of Object.entries<{ dev?: boolean; version: string }>(
    lock.packages,
  )) {
    if (!path || pkg.dev) continue;
    const dir = new URL(path + "/", root);
    const files = readdirSync(dir)
      .filter((name) => /licen[cs]e|notice/i.test(name))
      .sort();
    if (!files.length) throw new Error("Review missing license for " + path);
    sections.push(path.replace(/^node_modules\//, "") + "@" + pkg.version);
    for (const file of files)
      sections.push(file, readFileSync(new URL(file, dir), "utf8"));
  }
  return sections.join("\n\n");
}

export default defineConfig({
  define: {
    __JOIN__: JSON.stringify({
      queries,
      profiles,
      index,
      summary,
      equivalence,
    }),
  },
  build: {
    assetsInlineLimit: 0,
    rolldownOptions: {
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            {
              name: "diagrams",
              test: /node_modules\/(@xyflow|d3-drag|d3-zoom|classcat|zustand)\//,
            },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "querylens-notices",
      apply: "build",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "THIRD-PARTY-NOTICES.txt",
          source: notices(),
        });
      },
    },
  ],
  server: { host: "127.0.0.1", port: 5173, strictPort: true, proxy },
  preview: { host: "127.0.0.1", port: 4173, strictPort: true, proxy },
  test: { environment: "jsdom", setupFiles: ["./tests/setup.ts"] },
});
