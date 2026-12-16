import { IconLogout, IconSettings } from "@tabler/icons-react";
import { Badge } from "@/components/common/ui/badge.jsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/common/ui/dropdown-menu.jsx";
import UserAvatar from "./UserAvatar.jsx";

/** Square avatar button in the top bar that opens the account menu. */
export default function UserMenu({ user, roleLabel, isLoading, onSettings, onLogout, t }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t("landing.accountMenu")}
          title={user?.fullName || user?.userName}
          className="relative flex size-9 cursor-pointer border border-auth-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-text focus-visible:ring-offset-2 focus-visible:ring-offset-auth-bg"
        >
          <UserAvatar user={user} className="size-full text-[12px]" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56 p-1.5 sm:w-60" align="end" forceMount>
        <DropdownMenuLabel className="py-1 font-normal">
          <div className="flex flex-col space-y-0.5">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-xs font-medium text-slate-900 sm:text-sm">
                {user?.fullName || user?.userName || "User"}
              </p>
              <Badge variant="secondary" className="shrink-0 px-1.5 py-0 text-[9px] capitalize sm:text-[10px]">
                {roleLabel}
              </Badge>
            </div>
            <p className="truncate text-[11px] text-slate-500">{user?.email || ""}</p>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="cursor-pointer py-1.5 text-xs hover:bg-blue-50 sm:text-sm" onClick={onSettings}>
          <IconSettings className="mr-2 h-3.5 w-3.5" />
          {t("settings.accountSettings")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="cursor-pointer py-1.5 text-xs text-red-600 hover:bg-red-50 focus:text-red-600 sm:text-sm"
          onClick={onLogout}
          disabled={isLoading}
        >
          {isLoading ? (
            <div className="mr-2 h-3.5 w-3.5 animate-spin rounded-full border-b-2 border-red-600" />
          ) : (
            <IconLogout className="mr-2 h-3.5 w-3.5" />
          )}
          {isLoading ? t("auth.signingOut") : t("auth.signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
