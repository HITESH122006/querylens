import { useState } from "react";
import { Copy, Check } from "lucide-react";

export function CopyJson({ data }: { data: unknown }) {
  const [label, set] = useState("Copy JSON");
  const text = JSON.stringify(data, null, 2);
  return (
    <div className="json">
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            set("Copied");
          } catch {
            set("Select text to copy");
          }
        }}
      >
        {label === "Copied" ? <Check /> : <Copy />}
        {label}
      </button>
      <pre tabIndex={0}>{text}</pre>
    </div>
  );
}
