import { CircleAlert, LoaderCircle, RotateCw } from "lucide-react";
export function Loading({ label }: { label: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2">
      <LoaderCircle size={16} className="animate-spin" />
      {label}
    </span>
  );
}
export function Problem({
  message,
  retry,
}: {
  message: string;
  retry?: () => void;
}) {
  return (
    <div role="alert" className="error flex items-center gap-2">
      <CircleAlert size={16} />
      {message}
      {retry && (
        <button onClick={retry}>
          <RotateCw size={14} />
          Retry
        </button>
      )}
    </div>
  );
}
