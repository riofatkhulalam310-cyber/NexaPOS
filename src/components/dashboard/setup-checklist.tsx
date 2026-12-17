import { CheckCircle2, CircleDashed } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type SetupItem = {
  label: string;
  description: string;
  done: boolean;
};

/** Checklist rendered from real runtime state (env + session), not static data. */
export function SetupChecklist({ items, className }: { items: SetupItem[]; className?: string }) {
  const completed = items.filter((i) => i.done).length;

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Foundation setup</CardTitle>
        <CardDescription>
          {completed} of {items.length} steps complete
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.label} className="flex items-start gap-3">
              {item.done ? (
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
              ) : (
                <CircleDashed className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
              )}
              <div>
                <p className={cn("text-sm font-medium", !item.done && "text-foreground/80")}>{item.label}</p>
                <p className="text-xs text-muted-foreground">{item.description}</p>
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
