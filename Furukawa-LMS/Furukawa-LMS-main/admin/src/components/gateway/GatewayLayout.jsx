import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import "@fontsource/ibm-plex-sans-devanagari/400.css";
import "@fontsource/ibm-plex-sans-devanagari/500.css";
import "@fontsource/ibm-plex-sans-devanagari/600.css";
import "./gateway.css";
import brandLogoUrl from "@/assets/logos/fme-transparent.png";
import useTranslate from "@/hooks/useTranslate.js";
import ThemeScope from "@/components/common/ThemeScope.jsx";
import ThemeToggle from "@/components/common/ThemeToggle.jsx";
import LanguageSelect from "./LanguageSelect.jsx";
import { TOOL_CLASS } from "./constants.js";

/**
 * Digital Gateway page shell (login and portal landing): top bar with the
 * brand, language and theme controls plus any page `actions`, the page
 * content, and the bottom bar. Themed by the app's dark mode via ThemeScope.
 */
export default function GatewayLayout({ actions, children }) {
  const { t, language } = useTranslate();

  return (
    <ThemeScope
      lang={language}
      className="font-plex flex min-h-dvh flex-col bg-auth-bg text-auth-fg antialiased transition-colors duration-200"
    >
      <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-auth-rule px-5 sm:px-8 lg:px-10">
        <div className="flex min-w-0 items-center gap-3.5">
          {/* The logo PNG has wide transparent margins, so it is drawn larger and cropped. */}
          <span className="flex h-9 w-14 shrink-0 items-center justify-center overflow-hidden dark:bg-white">
            <img src={brandLogoUrl} alt="FME" className="h-14 w-14 max-w-none object-contain" />
          </span>
          <span aria-hidden="true" className="hidden h-5 w-px bg-auth-rule sm:block" />
          <span className="auth-tracked hidden truncate font-plex-mono text-[11.5px] uppercase tracking-[0.08em] text-auth-muted sm:block">
            Furukawa Minda Electric · {t("login.eyebrow")}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <LanguageSelect label={t("label.language")} className={`${TOOL_CLASS} focus-within:ring-offset-auth-bg`} />
          <ThemeToggle
            toLightLabel={t("login.toLight")}
            toDarkLabel={t("login.toDark")}
            className={`rounded-none ${TOOL_CLASS} focus-visible:ring-offset-auth-bg`}
          />
          {actions}
        </div>
      </header>

      <main className="flex flex-1 flex-col">{children}</main>

      <footer className="shrink-0 border-t border-auth-rule px-5 py-3.5 font-plex-mono text-[11px] text-auth-muted sm:px-8 lg:px-10">
        <div className="auth-tracked flex flex-col items-center gap-1 text-center uppercase tracking-[0.06em] sm:flex-row sm:justify-between sm:text-left">
          <span>© {new Date().getFullYear()} Furukawa Minda Electric</span>
          <span>{t("login.authorised")}</span>
        </div>
      </footer>
    </ThemeScope>
  );
}
