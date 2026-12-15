// Shared constants for the Digital Gateway screens (login and portal landing).

// The four portals behind Digital Gateway, each with its harness wire colour.
// `badge` is the number tag; text colour is chosen to pass WCAG AA on the fill.
export const PORTALS = [
  {
    code: "MPS",
    titleKey: "landing.mpsTitle",
    descKey: "landing.mpsDesc",
    wire: "var(--color-wire-1)",
    badge: "bg-wire-1 text-white",
  },
  {
    code: "SDP",
    titleKey: "landing.sdpTitle",
    descKey: "landing.sdpDesc",
    wire: "var(--color-wire-2)",
    badge: "bg-wire-2 text-[#14161b]",
  },
  {
    code: "CMS",
    titleKey: "landing.cmsTitle",
    descKey: "landing.cmsDesc",
    wire: "var(--color-wire-3)",
    badge: "bg-wire-3 text-white",
  },
  {
    code: "MIS",
    titleKey: "landing.dailyMeetingTitle",
    descKey: "landing.dailyMeetingDesc",
    wire: "var(--color-wire-4)",
    badge: "bg-wire-4 text-white",
  },
];

// Square bordered toolbar button look, shared by the top-bar controls.
export const TOOL_CLASS = "border-auth-ink bg-auth-card text-auth-fg hover:bg-auth-bg";
