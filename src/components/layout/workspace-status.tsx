import { Building2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type WorkspaceStatusProps = {
  businessName: string;
  roleName: string;
  branchName?: string | null;
  className?: string;
};

/**
 * Displays the authenticated user's verified active business tenant in the sidebar footer.
 */
export function WorkspaceStatus({ businessName, roleName, branchName, className }: WorkspaceStatusProps) {
  return (
    <div className={cn("flex items-center gap-3 rounded-xl border border-glass-border bg-white/[0.04] p-2.5", className)}>
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary">
        <Building2 className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-sm font-medium text-foreground">{businessName}</p>
        </div>
        <div className="mt-0.5 flex items-center gap-1.5">
          <Badge variant="outline" className="border-primary/35 bg-primary/10 px-1.5 py-0 text-[10px] text-primary">
            {roleName}
          </Badge>
          {branchName && <span className="truncate text-[11px] text-muted-foreground">{branchName}</span>}
        </div>
      </div>
    </div>
  );
}
