import { SearchX } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { buttonKlassen } from "./button";

/** Inhalt der Seiten „nicht gefunden“ (`not-found.tsx`) mit Rückweg. */
export function NichtGefunden({ zurueck, zurueckText }: { zurueck: string; zurueckText: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 py-16 text-center">
      <div className="mb-4 flex size-11 items-center justify-center rounded-full bg-akzent-weich text-akzent-weich-text">
        <SearchX className="size-5" aria-hidden />
      </div>
      <h1 className="text-lg font-semibold tracking-tight">Nicht gefunden</h1>
      <p className="mt-1 text-sm text-gedaempft">
        Diese Seite gibt es nicht, oder der Eintrag wurde gelöscht oder ist für Sie nicht freigegeben.
      </p>
      <Link href={zurueck} className={cn(buttonKlassen("sekundaer", "normal"), "mt-5")}>
        {zurueckText}
      </Link>
    </div>
  );
}
