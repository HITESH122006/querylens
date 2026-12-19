import Editor, { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor/editor/editor.api";
import "monaco-editor/languages/definitions/pgsql/register";
import EditorWorker from "monaco-editor/editor/editor.worker.js?worker";

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco: monaco as typeof import("monaco-editor") });
monaco.editor.defineTheme("querylens", {
  base: "vs",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "7341C3", fontStyle: "bold" },
    { token: "number", foreground: "B44B13" },
    { token: "string", foreground: "008264" },
    { token: "identifier", foreground: "204778" },
  ],
  colors: {
    "editor.background": "#ffffff",
    "editor.foreground": "#202942",
    "editorLineNumber.foreground": "#98a4b4",
    "editor.lineHighlightBackground": "#f7f9fc",
  },
});
export default function SqlEditor({
  value,
  onChange,
  expanded,
}: {
  value: string;
  onChange: (sql: string) => void;
  expanded: boolean;
}) {
  return (
    <Editor
      height={expanded ? "45vh" : 148}
      language="pgsql"
      theme="querylens"
      value={value}
      onChange={(v) => onChange(v ?? "")}
      options={{
        ariaLabel: "SQL query",
        fontFamily: '"JetBrains Mono Variable", monospace',
        fontSize: 14,
        lineHeight: 23,
        lineNumbersMinChars: 3,
        folding: false,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        padding: { top: 14, bottom: 12 },
        wordWrap: "on",
        automaticLayout: true,
        renderLineHighlight: "none",
        tabSize: 2,
        overviewRulerLanes: 0,
        hideCursorInOverviewRuler: true,
        scrollbar: { verticalScrollbarSize: 7, alwaysConsumeMouseWheel: false },
      }}
    />
  );
}
