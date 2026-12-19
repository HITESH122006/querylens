import { readFileSync } from "node:fs";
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
  build: { assetsInlineLimit: 0 },
  plugins: [react(), tailwindcss()],
  server: { host: "127.0.0.1", port: 5173, strictPort: true, proxy },
  preview: { host: "127.0.0.1", port: 4173, strictPort: true, proxy },
  test: { environment: "jsdom", setupFiles: ["./tests/setup.ts"] },
});
