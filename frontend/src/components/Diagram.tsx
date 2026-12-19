import { useEffect } from "react";
import {
  useReactFlow,
  useStore,
  Background,
  Controls,
  ControlButton,
} from "@xyflow/react";
import { RotateCcw } from "lucide-react";
import "@xyflow/react/dist/style.css";

export const framing = { padding: 0.16, maxZoom: 1.08 };
export const diagramOptions = {
  fitView: true,
  fitViewOptions: framing,
  minZoom: 0.02,
  maxZoom: 2,
  nodesDraggable: false,
  nodesConnectable: false,
  deleteKeyCode: null,
  zoomOnScroll: false,
  panOnScroll: false,
  edgesFocusable: false,
} as const;
export function DiagramTools() {
  const width = useStore((s) => s.width);
  const height = useStore((s) => s.height);
  const count = useStore((s) => s.nodes.length);
  const { fitView } = useReactFlow();
  useEffect(() => {
    if (!width || !height) return;
    const frame = requestAnimationFrame(() => {
      void fitView(framing);
    });
    return () => cancelAnimationFrame(frame);
  }, [width, height, fitView, count]);
  return (
    <>
      <Background color="#3b4053" gap={18} size={1.2} />
      <Controls
        showInteractive={false}
        fitViewOptions={{ padding: 0.04, maxZoom: 1.6 }}
        orientation="horizontal"
      >
        <ControlButton
          title="Reset view"
          aria-label="Reset view"
          onClick={() => void fitView(framing)}
        >
          <RotateCcw />
        </ControlButton>
      </Controls>
    </>
  );
}
