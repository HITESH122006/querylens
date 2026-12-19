import { createContext, useContext, useState } from "react";
import { Link } from "react-router-dom";
import { BookmarkPlus } from "lucide-react";
import { browserHistory, serverHistory } from "../api/history";
import type { Evidence } from "../types/api";
import { Problem } from "./Status";

export const Hosted = createContext(false);
export function useHistoryStore() {
  return useContext(Hosted) ? browserHistory : serverHistory;
}
export function Save({ value }: { value: Evidence }) {
  const hosted = useContext(Hosted);
  const store = useHistoryStore();
  const [saved, set] = useState("");
  const [error, fail] = useState("");
  const [pending, wait] = useState(false);
  async function save() {
    wait(true);
    fail("");
    try {
      set((await store.save(value)).record_id);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="save-row">
      {saved ? (
        <span role="status">
          Saved · <Link to={"/history/" + saved}>Open record</Link> ·{" "}
          <Link to={"/reports/" + saved}>View report →</Link>
        </span>
      ) : (
        <>
          <button onClick={save} disabled={pending}>
            <BookmarkPlus />
            {pending
              ? "Saving…"
              : "mode" in value
                ? "Save analysis"
                : "Save experiment"}
          </button>
          <small>
            Includes SQL and evidence ·{" "}
            {hosted ? "Copy on this browser only" : "Local SQLite history"}
          </small>
        </>
      )}
      {error && <Problem message={error} />}
    </div>
  );
}
