import { cn } from "@/utils/classNames.js";

const getInitials = (user) =>
  (user?.fullName || user?.userName || "U")
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

/**
 * Square avatar: the user's uploaded photo, or their initials on brand blue.
 * No third-party avatar service, so names never leave the app.
 */
export default function UserAvatar({ user, className }) {
  const url = user?.avatar?.url;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden bg-brand font-plex-mono font-semibold text-brand-foreground",
        className,
      )}
    >
      {url ? <img src={url} alt="" className="size-full object-cover" /> : getInitials(user)}
    </span>
  );
}
