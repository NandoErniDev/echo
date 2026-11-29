import type { Toast } from "../game/types";

const LABELS: Record<Toast["kind"], string> = {
  info: "NOTICE",
  objective: "OBJECTIVE",
  scan: "SCAN",
  log: "AUDIO LOG",
  system: "SYSTEM",
  error: "DENIED",
};

export function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast-${toast.kind}`}>
          <span className="toast-kind">{LABELS[toast.kind]}</span>
          <strong>{toast.title}</strong>
          <p>{toast.message}</p>
        </div>
      ))}
    </div>
  );
}
