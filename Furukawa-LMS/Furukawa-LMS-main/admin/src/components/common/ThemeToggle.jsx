import { Moon, Sun } from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import { toggleTheme } from "@/context/state/slices/ThemeSlice.js";
import { cn } from "@/utils/classNames.js";

const iconBase =
  "absolute size-[17px] motion-safe:transition-[transform,opacity] motion-safe:duration-150";

/** Square light/dark switch for the app's dark mode (Redux ThemeSlice). Colours come from the caller via className. */
export default function ThemeToggle({
  className,
  toLightLabel = "Switch to light theme",
  toDarkLabel = "Switch to dark theme",
}) {
  const dispatch = useDispatch();
  const isDark = useSelector((state) => state.theme.darkMode);
  const label = isDark ? toLightLabel : toDarkLabel;

  return (
    <button
      type="button"
      onClick={() => dispatch(toggleTheme())}
      aria-label={label}
      title={label}
      className={cn(
        "relative inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-text focus-visible:ring-offset-2",
        className,
      )}
    >
      <Sun
        aria-hidden="true"
        className={cn(iconBase, isDark ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-50 opacity-0")}
      />
      <Moon
        aria-hidden="true"
        className={cn(iconBase, isDark ? "rotate-90 scale-50 opacity-0" : "rotate-0 scale-100 opacity-100")}
      />
    </button>
  );
}
