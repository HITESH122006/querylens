import {
  Handle,
  Position,
  ReactFlow,
  MarkerType,
  type Node,
  type Edge,
  type NodeProps,
} from "@xyflow/react";
import { Table2 } from "lucide-react";
import { DiagramTools, diagramOptions } from "../components/Diagram";
import type { Catalog } from "../types/api";

type Table = Catalog["tables"][number];
type Entity = Node<{ table: Table }, "entity">;
export function relationships(tables: Table[]) {
  const byName = new Map(tables.map((t) => [t.name, t]));
  const edges: Edge[] = [];
  function level(table: Table, path: string[]): number {
    if (path.includes(table.name)) return 0;
    return Math.max(
      0,
      ...table.foreign_keys.map((f) => {
        const ref = byName.get(f.target_table);
        return ref ? 1 + level(ref, [...path, table.name]) : 0;
      }),
    );
  }
  const lanes = new Map<number, number>();
  // Traverse references in column order to keep sibling edges apart.
  const ordered = new Set<Table>();
  function add(t: Table) {
    if (ordered.has(t)) return;
    ordered.add(t);
    for (const c of t.columns) {
      for (const f of t.foreign_keys) {
        const ref = byName.get(f.target_table);
        if (c.name === f.column && ref) add(ref);
      }
    }
  }
  for (const t of [...tables].sort((a, b) => level(b, []) - level(a, [])))
    add(t);
  const nodes: Entity[] = Array.from(ordered, (table) => {
    const x = level(table, []);
    const row = lanes.get(x) ?? 0;
    lanes.set(x, row + 1);
    for (const f of table.foreign_keys) {
      if (!byName.has(f.target_table)) continue;
      const id =
        table.name +
        "." +
        f.column +
        " → " +
        f.target_table +
        "." +
        f.target_column;
      edges.push({
        id,
        ariaLabel: id,
        source: table.name,
        target: f.target_table,
        sourceHandle: f.column,
        targetHandle: "ref-" + f.target_column,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: "#aba2ff",
          width: 16,
          height: 16,
        },
        style: { stroke: "#aba2ff", strokeWidth: 1.8 },
      });
    }
    return {
      id: table.name,
      type: "entity",
      data: { table },
      ariaLabel: table.name,
      position: { x: x * 284, y: row * 248 },
    };
  });
  const max = Math.max(...lanes.values());
  for (const n of nodes)
    n.position.y += (max - lanes.get(n.position.x / 284)!) * 124;
  return { nodes, edges };
}
function TableNode({ data: { table: t } }: NodeProps<Entity>) {
  return (
    <div className="entity">
      <strong>
        <Table2 size={16} />
        {t.name}
      </strong>
      {t.columns.map((c) => {
        const fk = t.foreign_keys.some((f) => f.column === c.name);
        return (
          <div key={c.name}>
            {fk && (
              <Handle id={c.name} type="source" position={Position.Left} />
            )}
            {c.name}
            <b>
              {c.primary_key ? "PK" : ""}
              {fk ? "FK" : ""}
            </b>
            <Handle
              id={"ref-" + c.name}
              type="target"
              position={Position.Right}
              style={{ opacity: c.primary_key ? 1 : 0 }}
            />
          </div>
        );
      })}
    </div>
  );
}
const nodeTypes = { entity: TableNode };
export function Relations({
  tables,
  current,
  select,
}: {
  tables: Table[];
  current: string;
  select: (name: string) => void;
}) {
  const { nodes, edges } = relationships(tables);
  return (
    <div className="canvas er">
      <ReactFlow
        {...diagramOptions}
        nodes={nodes.map((n) => ({ ...n, selected: n.id === current }))}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodeClick={(_, node) => select(node.id)}
        onNodesChange={(changes) => {
          for (const c of changes)
            if (c.type === "select" && c.selected) select(c.id);
        }}
      >
        <DiagramTools />
      </ReactFlow>
    </div>
  );
}
