import { cn } from "@/utils/classNames.js";
import useTranslate from "@/hooks/useTranslate.js";
import { PORTALS } from "@/components/gateway/constants.js";

/**
 * The four portal tags. On lg+ they are the wire sources for HarnessWires
 * (stacked); below lg they form a 2x2 grid with no wires. Hovering a tag
 * reports its index so the drawing can trace that tag's wire.
 */
export default function PortalTags({ tagRefs, label, activeIndex, onActiveChange }) {
  const { t } = useTranslate();

  return (
    <ul
      aria-label={label}
      onMouseLeave={() => onActiveChange?.(null)}
      className="grid grid-cols-2 gap-3 lg:flex lg:flex-col lg:gap-7"
    >
      {PORTALS.map((portal, i) => (
        <li
          key={portal.code}
          ref={(el) => {
            if (tagRefs) tagRefs.current[i] = el;
          }}
          onMouseEnter={() => onActiveChange?.(i)}
          className={cn(
            "flex h-9 items-center border border-auth-ink bg-auth-card text-[13px] font-semibold text-auth-fg transition-shadow duration-150 lg:w-fit",
            activeIndex === i && "shadow-[3px_3px_0_var(--auth-shadow)]",
          )}
        >
          <span
            className={cn(
              "flex h-full w-9 shrink-0 items-center justify-center font-plex-mono text-[11px] font-semibold",
              portal.badge,
            )}
          >
            0{i + 1}
          </span>
          <span className="whitespace-nowrap px-3.5">{t(portal.titleKey)}</span>
        </li>
      ))}
    </ul>
  );
}
