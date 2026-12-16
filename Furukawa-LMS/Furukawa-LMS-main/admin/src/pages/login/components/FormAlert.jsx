import { AlertCircle } from "lucide-react";

/** Inline form-level error that stays put after the toast disappears. */
export default function FormAlert({ title, children }) {
  return (
    <div
      role="alert"
      className="auth-fade flex gap-2.5 border border-l-[3px] border-auth-danger-border border-l-auth-danger bg-auth-danger-bg px-3.5 py-3 text-[13px] leading-snug text-auth-danger-fg"
    >
      <AlertCircle aria-hidden="true" className="mt-px size-4 shrink-0 text-auth-danger" />
      <div>
        <p className="font-semibold">{title}</p>
        {children && <p className="mt-0.5 opacity-90">{children}</p>}
      </div>
    </div>
  );
}
