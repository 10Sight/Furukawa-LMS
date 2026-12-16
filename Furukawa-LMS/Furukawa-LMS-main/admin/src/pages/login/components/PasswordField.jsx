import { useState } from "react";
import { ArrowBigUp, Eye, EyeOff } from "lucide-react";
import AuthField from "./AuthField.jsx";

/** AuthField for passwords: show/hide button and a Caps Lock warning. */
export default function PasswordField({
  id,
  onKeyDown,
  onKeyUp,
  onBlur,
  capsLockText = "Caps Lock is on",
  showLabel = "Show password",
  hideLabel = "Hide password",
  ...props
}) {
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  const checkCapsLock = (event) => {
    if (typeof event.getModifierState === "function") {
      setCapsLock(event.getModifierState("CapsLock"));
    }
  };

  return (
    <AuthField
      id={id}
      type={visible ? "text" : "password"}
      autoComplete="current-password"
      hint={
        capsLock ? (
          <>
            <ArrowBigUp aria-hidden="true" className="size-3.5 shrink-0" />
            {capsLockText}
          </>
        ) : null
      }
      onKeyDown={(event) => {
        checkCapsLock(event);
        onKeyDown?.(event);
      }}
      onKeyUp={(event) => {
        checkCapsLock(event);
        onKeyUp?.(event);
      }}
      onBlur={(event) => {
        setCapsLock(false);
        onBlur?.(event);
      }}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? hideLabel : showLabel}
          aria-controls={id}
          className="flex h-full cursor-pointer items-center px-3.5 text-auth-placeholder transition-colors duration-150 hover:text-auth-fg focus-visible:text-brand-text focus-visible:outline-none"
        >
          {visible ? (
            <EyeOff aria-hidden="true" className="size-[17px]" />
          ) : (
            <Eye aria-hidden="true" className="size-[17px]" />
          )}
        </button>
      }
      {...props}
    />
  );
}
