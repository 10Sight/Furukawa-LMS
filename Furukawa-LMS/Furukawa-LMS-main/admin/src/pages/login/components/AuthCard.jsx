import { PORTALS } from "@/components/gateway/constants.js";

/**
 * Sharp login card with a hard offset shadow and a "CN-01" header strip.
 * On lg+ a connector block sits on its left edge; its four pins (exposed via
 * pinRefs) are where HarnessWires lands each portal wire; `live` lights them
 * in their wire colours while signing in.
 */
export default function AuthCard({ label, pinRefs, live = false, children }) {
  return (
    <div className="relative w-full">
      {pinRefs && (
        <div
          aria-hidden="true"
          className="absolute -left-[18px] top-[46%] hidden h-[84px] w-[18px] -translate-y-1/2 bg-auth-ink lg:block"
        >
          {PORTALS.map((portal, i) => (
            <span
              key={portal.code}
              ref={(el) => {
                pinRefs.current[i] = el;
              }}
              className="absolute left-1 h-1.5 w-2.5 bg-auth-muted transition-colors duration-200"
              style={{ top: 12 + i * 17, background: live ? portal.wire : undefined }}
            />
          ))}
        </div>
      )}

      <div className="border-[1.5px] border-auth-ink bg-auth-card shadow-[6px_6px_0_var(--auth-shadow)] transition-colors duration-200 sm:shadow-[8px_8px_0_var(--auth-shadow)]">
        <div className="flex items-center justify-between border-b-[1.5px] border-auth-ink px-4 py-2.5">
          <span className="auth-tracked font-plex-mono text-[11px] uppercase tracking-[0.1em] text-auth-fg">
            CN-01 / {label}
          </span>
          <span aria-hidden="true" className="flex gap-1.5">
            {PORTALS.map((portal) => (
              <span key={portal.code} className="size-2" style={{ background: portal.wire }} />
            ))}
          </span>
        </div>
        <div className="auth-card-body p-6 sm:px-8 sm:py-8">{children}</div>
      </div>
    </div>
  );
}
