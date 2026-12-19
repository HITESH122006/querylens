import { useState } from "react";
import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import type { Results } from "../types/api";

export function series({ summary: s, pairs }: Results) {
  const stats = (
    key: "median" | "minimum" | "maximum" | "iqr",
    name: string,
  ) => ({
    name,
    baseline: s?.baseline?.[key] ?? null,
    candidate: s?.candidate?.[key] ?? null,
  });
  const trials = (key: keyof Omit<Results["pairs"][number][number], "error">) =>
    pairs.map(([a, b], i) => ({
      name: String(i + 1),
      baseline: a?.[key] ?? null,
      candidate: b?.[key] ?? null,
    }));
  return {
    Median: [stats("median", "Execution")],
    Pairs: trials("execution_ms"),
    Variability: [
      stats("minimum", "Minimum"),
      stats("maximum", "Maximum"),
      stats("iqr", "IQR"),
    ],
    "Shared hit blocks": trials("shared_hits"),
    "Shared read blocks": trials("shared_reads"),
    "Temp read blocks": trials("temp_reads"),
    "Temp written blocks": trials("temp_writes"),
  };
}

export default function Charts({ results }: { results: Results }) {
  const sets = series(results);
  const [view, show] = useState<keyof typeof sets>(
    results.summary ? "Median" : "Pairs",
  );
  const rows = sets[view];
  const units = view.includes("blocks") ? "blocks" : "ms";
  const paired = units === "blocks" || view === "Pairs";
  return (
    <div className="charts">
      <div className="chart-head">
        <h3>
          {units === "ms" ? "Execution time" : "Root buffers"} ({units})
          {paired ? " by pair" : ""}
        </h3>
        <label>
          <select
            aria-label="Chart metric"
            value={view}
            onChange={(e) => show(e.target.value as keyof typeof sets)}
          >
            {Object.keys(sets).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="legend">
        <span>Baseline series</span>
        <span>Candidate series</span>
      </p>
      {rows.some((r) => r.baseline != null || r.candidate != null) ? (
        <ResponsiveContainer width="100%" height={218} minWidth={0}>
          <BarChart
            data={rows}
            margin={{ top: 24, right: 8, bottom: 0, left: 0 }}
            title={view + " · " + units}
          >
            <CartesianGrid stroke="#303546" vertical={false} />
            <XAxis
              dataKey="name"
              tickLine={false}
              stroke="#abb3c8"
              fontSize={12}
            />
            <YAxis
              domain={[0, "auto"]}
              tickLine={false}
              tick={{ fill: "#abb3c8", fontSize: 11 }}
              axisLine={false}
              width={50}
            />
            <Tooltip
              cursor={{ fill: "#ffffff09" }}
              contentStyle={{
                background: "#151a26",
                borderColor: "#41475a",
                borderRadius: 8,
              }}
              labelFormatter={(v) => (paired ? "Pair " + v : v)}
            />
            {(["baseline", "candidate"] as const).map((key) => (
              <Bar
                key={key}
                dataKey={key}
                name={key === "baseline" ? "Baseline" : "Candidate"}
                unit={" " + units}
                fill={key === "baseline" ? "#a699ff" : "#4ed9be"}
                label={
                  view === "Median"
                    ? {
                        position: "top",
                        fill: "#e2e6f7",
                        fontSize: 12,
                        formatter: (v: unknown) =>
                          typeof v === "number"
                            ? Number(v.toFixed(5)) + " ms"
                            : "",
                      }
                    : false
                }
                radius={[2, 2, 0, 0]}
                maxBarSize={86}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <p>No measurements available for this metric.</p>
      )}
      <small>
        Missing measurements have no bar. See the tables below for exact trials.
      </small>
    </div>
  );
}
