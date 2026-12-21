// Optional test only. Resolve the existing React installation without adding it to the proof.
import { createElement } from "../../../frontend/node_modules/react";
import { createRoot } from "../../../frontend/node_modules/react-dom/client";
import { Plan } from "../../../frontend/src/features/Plan";
import type { Analysis } from "../../../frontend/src/types/api";

const root = createRoot(document.getElementById("root")!);
Object.assign(window, {
  show: (result: Analysis) =>
    root.render(createElement(Plan, { result, key: result.mode })),
});
