import { Eye } from "lucide-react";
import { formatiereZeitpunkt } from "@/lib/datum";

/** Banner über dem ganzen Mieterbereich, solange die Verwaltung ihn nur ansieht (Paket „mieteradresse“). */
export function AnsichtHinweis({ bis }: { bis: Date }) {
  return (
    <div role="status" data-testid="ansicht-der-verwaltung" className="sticky top-0 z-30 border-b border-warnung/40 bg-warnung-weich px-4 py-2.5 text-warnung">
      <p className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
        <Eye className="size-4 shrink-0" aria-hidden />
        <strong>Ansicht der Verwaltung – nur lesen</strong>
        <span>bis {formatiereZeitpunkt(bis)} Uhr</span>
      </p>
    </div>
  );
}
