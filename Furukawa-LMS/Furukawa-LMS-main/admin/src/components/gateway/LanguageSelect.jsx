import { ChevronDown, Globe } from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import { languageOptions } from "@/constants/localization/translations.js";
import { selectLanguage, setLanguage } from "@/context/state/slices/LocalizationSlice.js";
import { cn } from "@/utils/classNames.js";

/**
 * Sharp language dropdown for the Digital Gateway top bar, sized to sit next to
 * ThemeToggle. Shares the app language (LocalizationSlice) with the navbar's
 * LanguageSelector. A native <select> keeps keyboard, screen-reader and
 * mobile pickers for free. Colours come from the caller via className.
 */
export default function LanguageSelect({ className, label = "Language" }) {
  const dispatch = useDispatch();
  const language = useSelector(selectLanguage);

  return (
    <div
      className={cn(
        "relative inline-flex h-9 items-center border transition-colors duration-200 focus-within:ring-2 focus-within:ring-brand-text focus-within:ring-offset-2",
        className,
      )}
    >
      <Globe aria-hidden="true" className="pointer-events-none absolute left-2.5 size-4" />
      <select
        value={language}
        onChange={(event) => dispatch(setLanguage(event.target.value))}
        aria-label={label}
        title={label}
        className="h-full cursor-pointer appearance-none bg-transparent pl-8 pr-8 font-plex-mono text-[12px] font-medium outline-none [&>option]:bg-auth-card [&>option]:text-auth-fg"
      >
        {languageOptions.map((lang) => (
          <option key={lang.code} value={lang.code} lang={lang.code}>
            {lang.label}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2.5 size-3.5 opacity-70" />
    </div>
  );
}
