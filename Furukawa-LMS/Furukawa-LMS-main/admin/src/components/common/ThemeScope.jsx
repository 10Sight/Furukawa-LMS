import { useSelector } from "react-redux";
import { cn } from "@/utils/classNames.js";

/**
 * Applies the app's dark mode (Redux ThemeSlice) to this subtree as the
 * `dark` class, so screens styled with Tailwind `dark:` variants follow
 * the same toggle as the rest of the app.
 */
export default function ThemeScope({ className, style, children, ...props }) {
  const darkMode = useSelector((state) => state.theme.darkMode);

  return (
    <div
      className={cn(darkMode && "dark", className)}
      style={{ colorScheme: darkMode ? "dark" : "light", ...style }}
      {...props}
    >
      {children}
    </div>
  );
}
