import { ArrowRight } from "lucide-react";
import { cn } from "@/utils/classNames.js";

/** Splits a "{count}" template so the number can be emphasised. */
function CountText({ template, count }) {
  const [before, after = ""] = template.split("{count}");
  return (
    <>
      {before}
      <span className="font-semibold text-auth-fg">{String(count).padStart(2, "0")}</span>
      {after}
    </>
  );
}

/**
 * One portal as a sharp card. On lg+ a connector sits on its top edge
 * (exposed via connectorRef) where PortalHarness lands the portal's wire.
 * The connector is outside the button so it stays put when the card lifts.
 */
export default function PortalCard({ portal, number, title, desc, pagesTemplate, pageCount, ctaLabel, connectorRef, onOpen, onActive }) {
  return (
    <li className="relative flex" onMouseEnter={() => onActive(true)} onMouseLeave={() => onActive(false)}>
      <span
        ref={connectorRef}
        aria-hidden="true"
        className="absolute -top-[18px] left-[72%] hidden h-[18px] w-8 -translate-x-1/2 bg-auth-ink lg:block"
      >
        <span className="absolute left-1/2 top-1.5 h-1.5 w-2.5 -translate-x-1/2" style={{ background: portal.wire }} />
      </span>

      <button
        type="button"
        onClick={onOpen}
        onFocus={() => onActive(true)}
        onBlur={() => onActive(false)}
        className="group flex w-full cursor-pointer flex-col border-[1.5px] border-auth-ink bg-auth-card text-left text-auth-fg shadow-[6px_6px_0_var(--auth-shadow)] transition-[transform,box-shadow] duration-150 hover:-translate-x-[3px] hover:-translate-y-[3px] hover:shadow-[9px_9px_0_var(--auth-shadow)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-text focus-visible:ring-offset-4 focus-visible:ring-offset-auth-bg motion-reduce:transition-none motion-reduce:hover:translate-x-0 motion-reduce:hover:translate-y-0"
      >
        <span
          aria-hidden="true"
          className="flex items-center justify-between border-b-[1.5px] border-auth-ink px-4 py-2.5"
        >
          <span className="auth-tracked font-plex-mono text-[11px] uppercase tracking-[0.1em]">
            PT-0{number} / {portal.code}
          </span>
          <span className="size-2.5" style={{ background: portal.wire }} />
        </span>

        <span className="flex flex-1 flex-col px-5 pt-5 sm:px-6">
          <span
            aria-hidden="true"
            className={cn("flex size-[34px] items-center justify-center font-plex-mono text-[13px] font-semibold", portal.badge)}
          >
            0{number}
          </span>
          <span className="mt-4 text-[22px] font-semibold leading-tight tracking-[-0.02em] sm:text-[24px]">{title}</span>
          <span className="mt-1.5 text-sm leading-normal text-auth-muted">{desc}</span>
          <span className="mt-auto pb-5 pt-5">
            <span className="auth-tracked block border-t border-dashed border-auth-rule pt-3 font-plex-mono text-[11px] uppercase tracking-[0.08em] text-auth-muted">
              <CountText template={pagesTemplate} count={pageCount} />
            </span>
          </span>
        </span>

        <span className="flex h-[52px] items-center justify-between border-t-[1.5px] border-auth-ink px-[18px] text-[15px] font-semibold transition-colors duration-150 group-hover:bg-brand group-hover:text-brand-foreground group-focus-visible:bg-brand group-focus-visible:text-brand-foreground">
          <span>{ctaLabel}</span>
          <ArrowRight aria-hidden="true" className="size-[17px]" />
        </span>
      </button>
    </li>
  );
}
