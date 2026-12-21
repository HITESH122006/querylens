import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  optimizeDeps: { exclude: ["@electric-sql/pglite", "@supabase/pg-parser"] },
  worker: { format: "es" },
});
