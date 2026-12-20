import Editor, { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor/editor/editor.api";
import "monaco-editor/languages/definitions/pgsql/register";
import EditorWorker from "monaco-editor/editor/editor.worker.js?worker";

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco: monaco as typeof import("monaco-editor") });
monaco.editor.defineTheme("querylens", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "BF9CFF", fontStyle: "" },
    { token: "number", foreground: "FFBC79" },
    { token: "string", foreground: "88E3BC" },
    { token: "identifier", foreground: "B6DAFF" },
  ],
  colors: {
    "editor.background": "#11141D",
    "editor.foreground": "#E1E6F1",
    "editorLineNumber.foreground": "#79859E",
    "editor.lineHighlightBackground": "#161A26",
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
      height={expanded ? "45vh" : "var(--editor-height)"}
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
        tabFocusMode: true,
        tabSize: 2,
        overviewRulerLanes: 0,
        hideCursorInOverviewRuler: true,
        scrollbar: { verticalScrollbarSize: 7, alwaysConsumeMouseWheel: false },
      }}
    />
  );
}
