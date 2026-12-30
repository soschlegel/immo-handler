import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type AbzeichenTon = "neutral" | "akzent" | "erfolg" | "warnung" | "fehler" | "gefuellt";

const TOENE: Record<AbzeichenTon, string> = {
  neutral: "bg-flaeche-2 text-gedaempft ring-rand",
  akzent: "bg-akzent-weich text-akzent-weich-text ring-akzent/20",
  erfolg: "bg-erfolg-weich text-erfolg ring-erfolg/20",
  warnung: "bg-warnung-weich text-warnung ring-warnung/25",
  fehler: "bg-fehler-weich text-fehler ring-fehler/20",
  /** Akzentfarbe gefüllt, z. B. „steuerrelevant“ (Paket „optik“) */
  gefuellt: "abzeichen-gefuellt bg-akzent text-akzent-text ring-akzent",
};

export function Abzeichen({ ton = "neutral", className, ...rest }: HTMLAttributes<HTMLSpanElement> & { ton?: AbzeichenTon }) {
  return (
    <span
      className={cn(
        "abzeichen inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset",
        TOENE[ton],
        className,
      )}
      {...rest}
    />
  );
}
