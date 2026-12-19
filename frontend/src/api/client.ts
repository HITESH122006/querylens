import type {
  Analysis,
  Catalog,
  Dataset,
  Mode,
  Validation,
  Capabilities,
} from "../types/api";

const base = "http://127.0.0.1:8000/api/v1";
async function request<T>(
  path: string,
  signal: AbortSignal,
  body?: object,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(base + path, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
      ...(body && {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError")
      throw new Error("The API did not respond in time.");
    throw new Error("Cannot reach the local API. Start scripts/api and retry.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw new Error(
      data?.message ?? "The API returned an unexpected response.",
    );
  return data;
}
export const api = {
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
