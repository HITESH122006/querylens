import { useState, useEffect } from "react";
import { api, ApiError } from "../api/client";
import type { Dataset } from "../types/api";

type Snapshot = { data?: Dataset[]; error?: string; status: string };

const readerStatus: Record<string, string> = {
  benchmark_active: "Experiment active",
  busy: "Reader busy",
  catalog_unavailable: "Catalog unavailable",
  database_unavailable: "Database unavailable",
};

// /datasets opens the restricted reader and checks the baseline catalog.
// Preserve drafts and the latest catalog if a later check fails.
export function useConnection(path: string, tracking: boolean) {
  const [snapshot, set] = useState<Snapshot>({ status: "Connecting" });
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (tracking) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function check() {
      try {
        const data = await api.datasets(controller.signal);
        if (!controller.signal.aborted)
          set({ data, status: data.length ? "Connected" : "No dataset" });
      } catch (e) {
        if (!controller.signal.aborted)
          set((prev) => ({
            ...prev,
            error: (e as Error).message,
            status:
              (e instanceof ApiError && readerStatus[e.code]) ||
              "API unavailable",
          }));
      }
      if (!controller.signal.aborted) timer = setTimeout(check, 15000);
    }
    void check();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [attempt, path, tracking]);
  return { ...snapshot, retry: () => retry((n) => n + 1) };
}
