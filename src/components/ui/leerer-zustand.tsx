import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function LeererZustand({
  icon: Icon,
  titel,
  text,
  aktion,
  className,
}: {
  icon?: LucideIcon;
  titel: ReactNode;
  text?: ReactNode;
  aktion?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed border-rand-stark px-6 py-14 text-center",
        className,
      )}
    >
      {Icon && (
        <div className="mb-4 flex size-11 items-center justify-center rounded-full bg-akzent-weich text-akzent-weich-text">
          <Icon className="size-5" aria-hidden />
        </div>
      )}
      <h3 className="text-base font-semibold tracking-tight">{titel}</h3>
      {text && <p className="mt-1 max-w-md text-sm text-gedaempft">{text}</p>}
      {aktion && <div className="mt-5">{aktion}</div>}
    </div>
  );
}
