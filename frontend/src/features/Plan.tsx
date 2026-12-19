import { useMemo, useState, useEffect } from "react";
import {
  useReactFlow,
  useStore,
  Background,
  Controls,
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
} from "lucide-react";
import type { Analysis, PlanNode } from "../types/api";
import "@xyflow/react/dist/style.css";

type Operator = Node<{ plan: PlanNode }, "operator">;
export const metric = (value: number | null, unit = "") =>
  value == null
    ? "—"
    : value.toLocaleString("en-US", { maximumFractionDigits: 5 }) + unit;

// Allocate one lane per leaf, then center each parent over its children.
export function layout(root: PlanNode) {
  const nodes: Operator[] = [];
  const edges: Edge[] = [];
  let leaf = 0;
  function visit(plan: PlanNode, level: number): number {
    const child = plan.children.map((n) => visit(n, level + 1));
    const x = child.length
      ? (child[0] + child[child.length - 1]) / 2
      : leaf++ * 236;
    nodes.push({
      type: "operator",
      position: { x, y: level * 117 },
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
        style: { stroke: "#95a7ba", strokeWidth: 1.6 },
      });
    return x;
  }
  visit(root, 0);
  return { nodes, edges };
}
function symbol(name: string) {
  if (name.includes("Scan"))
    return (
      <i className="scan">
        <ScanLine />
      </i>
    );
  if (name.includes("Join") || name === "Nested Loop")
    return (
      <i className="join">
        <Waypoints />
      </i>
    );
  if (name === "Hash")
    return (
      <i className="hash">
        <Hash />
      </i>
    );
  return (
    <i className="other">
      <Layers />
    </i>
  );
}
export function OperatorCard({ data }: { data: Operator["data"] }) {
  const n = data.plan;
  return (
    <>
      <div className="operator-title">
        {symbol(n["Node Type"])}
        <strong>{n["Node Type"]}</strong>
      </div>
      <div className="operator-info">
        {n["Relation Name"] && <b>{n["Relation Name"]} · </b>}
        {metric(n["Plan Rows"])} est. rows
      </div>
    </>
  );
}
function GraphNode({ data }: NodeProps<Operator>) {
  return (
    <>
      {data.plan.parent !== null && (
        <Handle type="target" position={Position.Top} />
      )}
      <OperatorCard data={data} />
      {data.plan.children.length > 0 && (
        <Handle type="source" position={Position.Bottom} />
      )}
    </>
  );
}
const nodeTypes = { operator: GraphNode };
function Inspector({ node: n }: { node: PlanNode }) {
  const condition = n.Filter ?? n["Hash Cond"] ?? n["Index Cond"];
  return (
    <aside className="inspector">
      <div className="eyebrow">
        <PanelRight size={14} />
        Node inspector
      </div>
      <h3>
        {symbol(n["Node Type"])}
        {n["Node Type"]}
      </h3>
      {(n["Relation Name"] || n["Index Name"]) && (
        <code>{n["Index Name"] ?? n["Relation Name"]}</code>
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
        <dt>Time per loop</dt>
        <dd>{metric(n["Actual Total Time"], " ms")}</dd>
        <dt>Shared hits / reads</dt>
        <dd>
          {metric(n["Shared Hit Blocks"])} / {metric(n["Shared Read Blocks"])}
        </dd>
        <dt>Temp reads / writes</dt>
        <dd>
          {metric(n["Temp Read Blocks"])} / {metric(n["Temp Written Blocks"])}
        </dd>
      </dl>
      {condition && (
        <>
          <h4>Condition</h4>
          <code>{condition}</code>
        </>
      )}
    </aside>
  );
}
function FitOnResize() {
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);
  const { fitView } = useReactFlow();
  useEffect(() => {
    if (!width || !height) return;
    const frame = requestAnimationFrame(() => {
      void fitView({ padding: 0.13, maxZoom: 1.1 });
    });
    return () => cancelAnimationFrame(frame);
  }, [width, height, fitView]);
  return null;
}
export function Plan({
  result,
  review,
}: {
  result: Analysis;
  review?: (rule: string) => void;
}) {
  const { root, execution_ms, planning_ms } = result.normalized;
  const graph = useMemo(() => layout(root), [root]);
  const [selected, select] = useState(root);
  const [tab, switchTab] = useState("Execution plan");
  const actual = result.mode === "actual";
  return (
    <section className="panel results">
      <div className="result-bar">
        <div className="tabs">
          {[
            [ListTree, "Execution plan"],
            [Lightbulb, "Recommendations"],
            [Braces, "Raw JSON"],
          ].map(([Icon, name]) => {
            const label = String(name);
            return (
              <button
                key={label}
                className={tab === label ? "chosen" : ""}
                onClick={() => switchTab(label)}
              >
                <Icon size={16} />
                {label}
                {label === "Recommendations" && (
                  <span className="count">{result.recommendations.length}</span>
                )}
              </button>
            );
          })}
        </div>
        <span className={"source-badge " + (actual ? "actual" : "")}>
          <Database size={13} />
          {result.source} · {actual ? "Actual" : "Estimated"}
        </span>
      </div>
      {tab === "Execution plan" ? (
        <>
          <div className="summary flex items-center gap-x-6 gap-y-2 flex-wrap">
            <span>
              <GitFork size={14} />
              <b>{graph.nodes.length}</b> nodes
            </span>
            <span>
              Total cost <b>{metric(root["Total Cost"])}</b>
            </span>
            <span>
              Planning <b>{metric(planning_ms, " ms")}</b>
            </span>
            <span>
              Execution <b>{metric(execution_ms, " ms")}</b>
            </span>
            {!actual && <small>Run actual to measure time and buffers</small>}
          </div>
          <div className="plan-grid">
            <div className="canvas">
              <ReactFlow
                nodes={graph.nodes.map((n) => ({
                  ...n,
                  selected: n.id === selected.id,
                }))}
                edges={graph.edges}
                nodeTypes={nodeTypes}
                onNodeClick={(_, node) => select(node.data.plan)}
                fitView
                fitViewOptions={{ padding: 0.13, maxZoom: 1.1 }}
                minZoom={0.05}
                maxZoom={2}
                nodesDraggable={false}
                nodesConnectable={false}
                deleteKeyCode={null}
                zoomOnScroll={false}
                panOnScroll={false}
              >
                <FitOnResize />
                <Background color="#cad5e1" gap={17} size={1.1} />
                <Controls showInteractive={false} />
              </ReactFlow>
            </div>
            <Inspector node={selected} />
          </div>
        </>
      ) : tab === "Raw JSON" ? (
        <pre>{JSON.stringify(result.raw, null, 2)}</pre>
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
                    select(graph.nodes.find((n) => n.id === f.node)!.data.plan);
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
