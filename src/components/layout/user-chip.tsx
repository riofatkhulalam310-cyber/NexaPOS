import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export type ShellUser = {
  email: string;
  fullName: string | null;
};

function initials(user: ShellUser): string {
  const source = user.fullName?.trim() || user.email;
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  return (parts[0]?.[0] ?? "?").concat(parts[1]?.[0] ?? "").toUpperCase();
}

/** Compact identity chip for the top bar. Renders the real session user or a signed-out state. */
export function UserChip({ user, className }: { user: ShellUser | null; className?: string }) {
  if (!user) {
    return (
      <span className={cn("glass rounded-full px-3 py-1.5 text-xs text-muted-foreground", className)}>Not signed in</span>
    );
  }

  return (
    <div className={cn("glass flex items-center gap-2.5 rounded-full py-1 pr-3.5 pl-1", className)}>
      <Avatar className="size-7">
        <AvatarFallback className="bg-primary/20 text-[11px] font-semibold text-primary">{initials(user)}</AvatarFallback>
      </Avatar>
      <span className="hidden max-w-[180px] truncate text-sm sm:block">{user.fullName ?? user.email}</span>
    </div>
  );
}
