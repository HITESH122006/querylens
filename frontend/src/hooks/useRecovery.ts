import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { Selection } from "../pages/Lab";

const key = "querylens.monitor.v1";
export function rememberJob(id?: string) {
  try {
    if (id) sessionStorage.setItem(key, id);
    else sessionStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
function pending() {
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

export function useRecovery(path: string) {
  const [selection, choose] = useState<Selection>();
  const [id, restore] = useState(pending);
  const [error, fail] = useState("");
  const [attempt, retry] = useState(0);
  const job = selection?.run?.job;
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    api
      .experiment(id, controller.signal)
      .then((job) => {
        if (controller.signal.aborted) return;
        const p = job.provenance;
        if (job.experiment_id !== id || !p?.proposal)
          throw new Error("Unexpected experiment response.");
        choose({
          sql: p.sql,
          recovered: true,
          run: { job, proposal: p.proposal },
        });
        restore("");
      })
      .catch((e: Error) => {
        if (controller.signal.aborted) return;
        if (
          e instanceof ApiError &&
          ["unknown_experiment", "session_expired"].includes(e.code)
        ) {
          rememberJob();
          restore("");
        }
        fail(e.message + " No experiment was restarted.");
      });
    return () => controller.abort();
  }, [id, attempt]);
  useEffect(() => {
    if (selection?.expired || (job?.completed_at && path !== "/lab"))
      rememberJob();
  }, [selection?.expired, job?.completed_at, path]);
  return {
    selection,
    choose,
    recovering: !!id,
    recoveryError: error,
    retryRecovery: () => {
      fail("");
      retry((n) => n + 1);
    },
    dismiss: () => {
      restore("");
      rememberJob();
      fail("");
    },
  };
}
