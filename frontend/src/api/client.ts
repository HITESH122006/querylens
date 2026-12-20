import type {
  Analysis,
  RecordInfo,
  Saved,
  Proposals,
  Experiment,
  Catalog,
  Dataset,
  Mode,
  Validation,
  Capabilities,
} from "../types/api";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
  }
}

// Never forward SQL or visitor credentials to an arbitrary origin.
const base = import.meta.env.VITE_API_BASE || "/api/v1";
if (!/^\/(?:[a-zA-Z0-9_-]+\/)*api\/v1$/.test(base))
  throw new Error("Invalid same-origin API path.");
async function request<T>(
  path: string,
  signal: AbortSignal,
  body?: object,
  method = body ? "POST" : "GET",
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(base + path, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
      method: method === "GET" ? undefined : method,
      credentials: "same-origin",
      redirect: "error",
      headers: {
        "X-QueryLens": "1",
        ...(body && { "Content-Type": "application/json" }),
      },
      ...(body && {
        body: JSON.stringify(body),
      }),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError")
      throw new Error("The API did not respond in time.");
    throw new Error("Cannot reach the API. Check the connection and retry.");
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw new ApiError(
      data?.message ??
        (response.status === 429
          ? "Service busy. Wait a moment and retry."
          : response.status >= 500
            ? "Service unavailable. Check the API connection."
            : "The API returned an unexpected response."),
      data?.code ?? "unexpected",
    );
  return data;
}
export const api = {
  list: (signal: AbortSignal) => request<RecordInfo[]>("/history", signal),
  record: (id: string, signal: AbortSignal) =>
    request<Saved>("/history/" + encodeURIComponent(id), signal),
  save: (kind: RecordInfo["kind"], id: string) =>
    request<RecordInfo>(
      "/history/" +
        (kind === "analysis" ? "analyses" : "experiments") +
        "/" +
        encodeURIComponent(id),
      AbortSignal.timeout(12000),
      {},
    ),
  remove: (id: string) =>
    request<void>(
      "/history/" + encodeURIComponent(id),
      AbortSignal.timeout(12000),
      undefined,
      "DELETE",
    ),
  candidates: (dataset_id: string, sql: string, signal: AbortSignal) =>
    request<Proposals>("/optimization/candidates", signal, { dataset_id, sql }),
  start: (candidate_id: string) =>
    request<Experiment>("/experiments", AbortSignal.timeout(12000), {
      candidate_id,
    }),
  experiment: (id: string, signal: AbortSignal) =>
    request<Experiment>("/experiments/" + encodeURIComponent(id), signal),
  cancel: (id: string) =>
    request<Experiment>(
      "/experiments/" + encodeURIComponent(id) + "/cancel",
      AbortSignal.timeout(12000),
      {},
    ),
  datasets: (signal: AbortSignal) => request<Dataset[]>("/datasets", signal),
  capabilities: (signal: AbortSignal) =>
    request<Capabilities>("/capabilities", signal),
  schema: (id: string, signal: AbortSignal) =>
    request<Catalog>("/datasets/" + encodeURIComponent(id) + "/schema", signal),
  validate: (dataset_id: string, sql: string, signal: AbortSignal) =>
    request<Validation>("/queries/validate", signal, { dataset_id, sql }),
  analyze: (dataset_id: string, sql: string, mode: Mode, signal: AbortSignal) =>
    request<Analysis>("/analyses", signal, { dataset_id, sql, mode }),
};
