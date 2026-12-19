import { useMemo, useState } from "react";
import {
  Handle,
  Position,
  ReactFlow,
  type Node,
  type Edge,
  type NodeProps,
} from "@xyflow/react";
import {
  Braces,
  Database,
  GitFork,
  Hash,
  Layers,
  Lightbulb,
  ListTree,
  PanelRight,
  ScanLine,
  Waypoints,
  ArrowDownWideNarrow,
  Sigma,
  KeyRound,
  Table2,
  Network,
  ChartNoAxesCombined,
  Clock3,
  Timer,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import type { Analysis, PlanNode } from "../types/api";
import { DiagramTools, diagramOptions } from "../components/Diagram";
import { CopyJson } from "../components/CopyJson";
type Operator = Node<{ plan: PlanNode }, "operator">;
export const metric = (
  value: number | null | undefined,
  unit = "",
  digits = 5,
) =>
  value == null
    ? "—"
    : value.toLocaleString("en-US", { maximumFractionDigits: digits }) + unit;

// Allocate one lane per leaf, then center each parent over its children.
export function layout(root: PlanNode, collapsed = new Set<string>()) {
  const nodes: Operator[] = [];
  const edges: Edge[] = [];
  let leaf = 0;
  function visit(plan: PlanNode, level: number): number {
    const child = collapsed.has(plan.id)
      ? []
      : plan.children.map((n) => visit(n, level + 1));
    const x = child.length
      ? (child[0] + child[child.length - 1]) / 2
      : leaf++ * 226;
    nodes.push({
      type: "operator",
      position: { x, y: level * 111 },
      id: plan.id,
      data: { plan },
      ariaLabel: plan["Node Type"] + " " + (plan["Relation Name"] ?? ""),
    });
    if (plan.parent !== null)
      edges.push({
        id: plan.id,
        source: plan.parent,
        target: plan.id,
        type: "smoothstep",
        style: { stroke: "#737f9d", strokeWidth: 1.6 },
      });
    return x;
  }
  visit(root, 0);
  return { nodes, edges };
}
export function operation(name: string) {
  if (name.includes("Index")) return { group: "index", Icon: KeyRound };
  if (name.includes("Scan")) return { group: "scan", Icon: ScanLine };
  if (name.includes("Join") || name === "Nested Loop")
    return { group: "join", Icon: Waypoints };
  if (name.includes("Sort"))
    return { group: "sort", Icon: ArrowDownWideNarrow };
  if (name.includes("Aggregate") || name === "Group")
    return { group: "aggregate", Icon: Sigma };
  if (name === "Hash") return { group: "hash", Icon: Hash };
  return { group: "other", Icon: Layers };
}
function SymbolIcon({ name }: { name: string }) {
  const { group, Icon } = operation(name);
  return (
    <i className={"symbol " + group}>
      <Icon size={17} />
    </i>
  );
}
export function OperatorCard({ data }: { data: Operator["data"] }) {
  const n = data.plan;
  return (
    <>
      <SymbolIcon name={n["Node Type"]} />
      <div>
        <strong>{n["Node Type"]}</strong>
        <div className="operator-info">
          {n["Relation Name"] && <b>{n["Relation Name"]} · </b>}
          {metric(n["Plan Rows"])} est. rows
        </div>
      </div>
    </>
  );
}
function GraphNode({ data }: NodeProps<Operator>) {
  const plan = data.plan;
  return (
    <>
      {plan.parent !== null && <Handle type="target" position={Position.Top} />}
      <div className={"operator " + operation(plan["Node Type"]).group}>
        <OperatorCard data={data} />
      </div>
      {!!plan.children.length && (
        <Handle type="source" position={Position.Bottom} />
      )}
    </>
  );
}
const nodeTypes = { operator: GraphNode };
function Inspector({ node: n }: { node: PlanNode }) {
  const conditions = [
    "Filter",
    "Index Cond",
    "Recheck Cond",
    "Hash Cond",
    "Merge Cond",
    "Join Filter",
    "Sort Key",
    "Strategy",
  ] as const;
  return (
    <aside className="inspector" aria-label="Node inspector" tabIndex={0}>
      <div className="eyebrow">
        <PanelRight size={15} />
        Node inspector
      </div>
      <h3>
        <SymbolIcon name={n["Node Type"]} />
        {n["Node Type"]}
      </h3>
      {(n["Relation Name"] || n["Index Name"]) && (
        <dl>
          <dt>Relation</dt>
          <dd>{n["Relation Name"] ?? "—"}</dd>
          <dt>Index</dt>
          <dd>{n["Index Name"] ?? "—"}</dd>
        </dl>
      )}
      <h4>Estimated</h4>
      <dl>
        <dt>Startup cost</dt>
        <dd>{metric(n["Startup Cost"])}</dd>
        <dt>Total cost</dt>
        <dd>{metric(n["Total Cost"])}</dd>
        <dt>Rows per loop</dt>
        <dd>{metric(n["Plan Rows"])}</dd>
      </dl>
      <h4>Measured</h4>
      <dl>
        <dt>Rows per loop</dt>
        <dd>{metric(n["Actual Rows"])}</dd>
        <dt>Loops</dt>
        <dd>{metric(n["Actual Loops"])}</dd>
        <dt>Startup per loop</dt>
        <dd>{metric(n["Actual Startup Time"], " ms")}</dd>
        <dt>Total per loop</dt>
        <dd>{metric(n["Actual Total Time"], " ms")}</dd>
        <dt>Filtered / loop</dt>
        <dd>{metric(n["Rows Removed by Filter"])}</dd>
        <dt>Join filtered / loop</dt>
        <dd>{metric(n["Rows Removed by Join Filter"])}</dd>
        <dt>Shared hits / reads</dt>
        <dd>
          {metric(n["Shared Hit Blocks"])} / {metric(n["Shared Read Blocks"])}
        </dd>
        <dt>Temp reads / writes</dt>
        <dd>
          {metric(n["Temp Read Blocks"])} / {metric(n["Temp Written Blocks"])}
        </dd>
      </dl>
      {conditions.map(
        (key) =>
          n[key] != null && (
            <div key={key}>
              <h4>{key}</h4>
              <code>{Array.isArray(n[key]) ? n[key].join(", ") : n[key]}</code>
            </div>
          ),
      )}
      <p className="hint">
        — unavailable · Costs are planner units. Times and block counts include
        child operations.
      </p>
    </aside>
  );
}
export function flatten(n: PlanNode): PlanNode[] {
  return [n, ...n.children.flatMap(flatten)];
}
export function Plan({
  result,
  review,
}: {
  result: Analysis;
  review?: (rule: string) => void;
}) {
  const { root, execution_ms, planning_ms } = result.normalized;
  const [collapsed, collapse] = useState(new Set<string>());
  const graph = useMemo(() => layout(root, collapsed), [root, collapsed]);
  const all = flatten(root);
  const [selected, select] = useState(root);
  const [table, setTable] = useState(false);
  const [tab, switchTab] = useState("Execution plan");
  const actual = result.mode === "actual";
  const folded = collapsed.has(selected.id);
  function toggle() {
    const next = new Set(collapsed);
    if (folded) next.delete(selected.id);
    else next.add(selected.id);
    collapse(next);
  }
  const tabs = [
    [ListTree, "Execution plan"],
    [Lightbulb, "Recommendations"],
    [Braces, "Raw JSON"],
  ] as const;
  return (
    <section className="panel results">
      <div className="result-bar">
        <div className="tabs">
          {tabs.map(([Icon, name]) => (
            <button
              key={name}
              aria-pressed={tab === name}
              className={tab === name ? "chosen" : ""}
              onClick={() => switchTab(name)}
            >
              <Icon />
              {name}
              {name === "Recommendations" && (
                <span className="count">{result.recommendations.length}</span>
              )}
            </button>
          ))}
        </div>
        <span className={"source-badge " + (actual ? "actual" : "")}>
          <Database size={14} />
          {result.source} · {actual ? "Actual" : "Estimated"}
        </span>
      </div>
      {tab === "Execution plan" ? (
        <>
          <div className="summary" aria-label="Query summary">
            <span>
              <GitFork />
              {all.length} {all.length === 1 ? "node" : "nodes"}
            </span>
            <span>
              <ChartNoAxesCombined />
              Total cost <b>{metric(root["Total Cost"])}</b>
            </span>
            <span>
              <Timer />
              Planning <b>{metric(planning_ms, " ms")}</b>
            </span>
            <span>
              <Clock3 />
              Execution <b>{metric(execution_ms, " ms")}</b>
            </span>
            <div className="plan-tools">
              {!table && selected.children.length > 0 && (
                <button
                  className="fold"
                  aria-expanded={!folded}
                  onClick={toggle}
                >
                  {folded ? <ChevronDown /> : <ChevronUp />}
                  {folded ? "Expand" : "Collapse"} branch
                </button>
              )}
              <div className="switch">
                <button
                  className="icon"
                  aria-pressed={!table}
                  aria-label="Graph view"
                  title="Graph view"
                  onClick={() => setTable(false)}
                >
                  <Network />
                </button>
                <button
                  className="icon"
                  aria-pressed={table}
                  aria-label="Table view"
                  title="Table view"
                  onClick={() => setTable(true)}
                >
                  <Table2 />
                </button>
              </div>
            </div>
          </div>
          <div className="plan-grid">
            {table ? (
              <div className="scroll">
                <table aria-label="Plan operations">
                  <thead>
                    <tr>
                      {[
                        "Path",
                        "Operation",
                        "Relation",
                        "Est. rows",
                        "Rows / loop",
                        "Cost",
                      ].map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {all.map((n) => (
                      <tr key={n.id}>
                        <td>{n.id}</td>
                        <td>
                          <button
                            aria-pressed={selected.id === n.id}
                            onClick={() => {
                              select(n);
                              collapse(new Set());
                            }}
                          >
                            <SymbolIcon name={n["Node Type"]} />
                            {n["Node Type"]}
                          </button>
                        </td>
                        <td>{n["Relation Name"] ?? "—"}</td>
                        <td>{metric(n["Plan Rows"])}</td>
                        <td>{metric(n["Actual Rows"])}</td>
                        <td>{metric(n["Total Cost"])}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="hint">
                  Each path extends its parent’s ID by one position.
                </p>
              </div>
            ) : (
              <div className="canvas">
                <ReactFlow
                  {...diagramOptions}
                  nodes={graph.nodes.map((n) => ({
                    ...n,
                    selected: n.id === selected.id,
                  }))}
                  edges={graph.edges}
                  nodeTypes={nodeTypes}
                  onNodeClick={(_, node) => select(node.data.plan)}
                  onNodesChange={(changes) => {
                    for (const c of changes)
                      if (c.type === "select" && c.selected)
                        select(all.find((n) => n.id === c.id) ?? root);
                  }}
                >
                  <DiagramTools />
                </ReactFlow>
              </div>
            )}
            <Inspector key={selected.id} node={selected} />
          </div>
        </>
      ) : tab === "Raw JSON" ? (
        <CopyJson data={result.raw} />
      ) : (
        <div className="findings">
          {result.recommendations.length === 0 ? (
            <p>
              {actual
                ? "No rules matched this plan."
                : "Run actual analysis to check recommendations against measured rows."}
            </p>
          ) : (
            result.recommendations.map((f) => (
              <article key={f.node + f.rule}>
                <h3>
                  {f.rule}
                  <span className="source-badge">Untested candidate</span>
                </h3>
                <p>{f.explanation}</p>
                <strong>{f.action}</strong>
                <dl>
                  <dt>Preconditions</dt>
                  <dd>{f.preconditions}</dd>
                  <dt>Limitations</dt>
                  <dd>{f.limitations}</dd>
                  <dt>Trade-off</dt>
                  <dd>{f.tradeoff ?? "—"}</dd>
                </dl>
                <details>
                  <summary>Evidence · node {f.node}</summary>
                  <pre>{JSON.stringify(f.evidence, null, 2)}</pre>
                </details>
                <button
                  onClick={() => {
                    select(all.find((n) => n.id === f.node) ?? root);
                    collapse(new Set());
                    switchTab("Execution plan");
                  }}
                >
                  Inspect node
                </button>
                {review && ["SCAN01", "BROAD01"].includes(f.rule) && (
                  <button
                    className="primary ml-2"
                    onClick={() => review(f.rule)}
                  >
                    Review in Optimization Lab
                  </button>
                )}
              </article>
            ))
          )}
        </div>
      )}
    </section>
  );
}
