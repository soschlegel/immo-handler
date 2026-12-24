import { Wrench } from "lucide-react";
import Link from "next/link";
import { Abzeichen } from "@/components/ui/abzeichen";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { formatiereDatum } from "@/lib/datum";
import { SCHADEN_STATUS_TEXT, type SchadenStatus } from "@/lib/schaeden/arten";
import { STATUS_TON } from "./felder";

/** Eigene Meldungen im Mieterbereich. */
export function MeineSchaeden({ mietverhaeltnisId, schaeden, darfMelden }: { mietverhaeltnisId: string; schaeden: { id: string; titel: string; gemeldetAm: Date; status: SchadenStatus }[]; darfMelden: boolean }) {
  if (schaeden.length === 0) {
    return <LeererZustand kompakt icon={Wrench} titel="Sie haben noch keinen Schaden gemeldet." text={darfMelden ? "Über „Schaden melden“ oben geht das mit Fotos." : undefined} />;
  }
  return (
    <ul className="max-w-2xl divide-y divide-rand rounded-xl border border-rand bg-flaeche">
      {schaeden.map((s) => (
        <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-sm">
          <span className="min-w-0">
            <Link href={`/mein/${mietverhaeltnisId}/schaeden/${s.id}`} className="font-medium break-words text-akzent underline-offset-4 hover:underline">
              {s.titel}
            </Link>
            <span className="block text-xs text-gedaempft">gemeldet am {formatiereDatum(s.gemeldetAm)}</span>
          </span>
          <Abzeichen ton={STATUS_TON[s.status]}>{SCHADEN_STATUS_TEXT[s.status]}</Abzeichen>
        </li>
      ))}
    </ul>
  );
}
