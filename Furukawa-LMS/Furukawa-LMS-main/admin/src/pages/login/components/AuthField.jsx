import { AlertCircle } from "lucide-react";
import { cn } from "@/utils/classNames.js";

/**
 * Square, ink-bordered input with a mono label, an error line and an
 * optional hint. Pass react-hook-form's register() result straight through
 * (ref included).
 */
export default function AuthField({
  ref,
  id,
  label,
  icon: Icon,
  error,
  hint,
  trailing,
  className,
  ...inputProps
}) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [error && errorId, hint && hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={className}>
      <label
        htmlFor={id}
        className="auth-tracked mb-1.5 block font-plex-mono text-[11px] uppercase tracking-[0.1em] text-auth-muted"
      >
        {label}
      </label>

      <div
        className={cn(
          "group relative flex h-12 items-center border-[1.5px] bg-auth-input transition-[border-color,box-shadow,background-color] duration-150",
          error
            ? "border-auth-danger shadow-[inset_0_0_0_1px_var(--auth-danger)]"
            : "border-auth-ink focus-within:border-brand-text focus-within:shadow-[inset_0_0_0_1px_var(--brand-text)]",
        )}
      >
        {Icon && (
          <Icon
            aria-hidden="true"
            className={cn(
              "ml-3.5 size-[17px] shrink-0",
              error ? "text-auth-danger" : "text-auth-placeholder group-focus-within:text-brand-text",
            )}
          />
        )}
        <input
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className="auth-input h-full min-w-0 flex-1 bg-transparent px-3.5 text-[15px] text-auth-fg outline-none placeholder:text-auth-placeholder read-only:cursor-default"
          {...inputProps}
        />
        {trailing}
      </div>

      {error && (
        <p id={errorId} className="auth-fade mt-1.5 flex items-center gap-1.5 text-[12.5px] text-auth-danger">
          <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
          {error}
        </p>
      )}
      {hint && (
        <p id={hintId} className="auth-fade mt-1.5 flex items-center gap-1.5 text-[12.5px] text-auth-warn">
          {hint}
        </p>
      )}
    </div>
  );
}
