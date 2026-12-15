import LiveClock from "@/components/gateway/LiveClock.jsx";
import UserAvatar from "./UserAvatar.jsx";

/** Signed-in user summary with the live clock above it. */
export default function UserCard({ user, roleLabel, portalsText, language }) {
  return (
    <div className="w-full sm:w-[330px]">
      <div className="mb-2.5 flex sm:justify-end">
        <LiveClock language={language} />
      </div>
      <div className="flex items-center gap-3.5 border-[1.5px] border-auth-ink bg-auth-card p-3.5 shadow-[6px_6px_0_var(--auth-shadow)]">
        <UserAvatar user={user} className="size-[46px] border border-auth-ink text-[15px]" />
        <div className="min-w-0">
          <p className="flex min-w-0 items-center gap-2 text-[15px] font-semibold text-auth-fg">
            <span className="truncate">{user?.fullName || user?.userName || "User"}</span>
            <span className="auth-tracked shrink-0 border border-auth-ink px-1.5 font-plex-mono text-[10px] uppercase leading-4 tracking-[0.08em]">
              {roleLabel}
            </span>
          </p>
          <p className="auth-tracked mt-1 truncate font-plex-mono text-[11px] uppercase tracking-[0.08em] text-auth-muted">
            {portalsText}
          </p>
        </div>
      </div>
    </div>
  );
}
