"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export const WAS_STEHT_AN = "/was-steht-an";

/** Glocke im Rahmen (Paket „erinnerungen“): Link auf „Was steht an“ mit Zähler der ungelesenen Hinweise. */
export function Glocke({ anzahl, beiKlick, className }: { anzahl: number; beiKlick?: () => void; className?: string }) {
  const aktiv = usePathname() === WAS_STEHT_AN;
  const text = anzahl > 99 ? "99+" : String(anzahl);
  return (
    <Link
      href={WAS_STEHT_AN}
      onClick={beiKlick}
      aria-current={aktiv ? "page" : undefined}
      aria-label={anzahl > 0 ? `Was steht an: ${anzahl} ungelesen` : "Was steht an"}
      title="Was steht an"
      className={cn(
        "relative inline-flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors",
        aktiv ? "bg-akzent-weich text-akzent-weich-text" : "text-gedaempft hover:bg-flaeche-2 hover:text-text",
        className,
      )}
    >
      <Bell className="size-[1.125rem]" aria-hidden />
      {anzahl > 0 && (
        <span
          data-zaehler
          className="absolute -top-0.5 -right-0.5 min-w-[1.125rem] rounded-full bg-akzent px-1 text-center text-[0.6875rem] leading-[1.125rem] font-semibold text-akzent-text tabular-nums"
        >
          {text}
        </span>
      )}
    </Link>
  );
}
