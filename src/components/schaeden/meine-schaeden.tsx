import { Wrench } from "lucide-react";
import { Abzeichen } from "@/components/ui/abzeichen";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { formatiereDatum } from "@/lib/datum";
import { neuesText } from "@/lib/schaeden/regeln";
import { SCHADEN_STATUS_TEXT, type SchadenStatus } from "@/lib/schaeden/arten";
import { STATUS_TON } from "./felder";

/** Hinweis auf der Übersicht, bis die Meldung geöffnet ist (Paket „nacharbeit6“). */
export function NeuesZuMeldungen({ mietverhaeltnisId, schaeden }: { mietverhaeltnisId: string; schaeden: { id: string; titel: string; gemeldetAm: Date; neu: boolean }[] }) {
  const neue = schaeden.filter((s) => s.neu);
  if (neue.length === 0) return null;
  return (
    <div data-testid="neues-zu-meldungen" className="mb-6">
      <Meldung ton="hinweis">
        <ul className="flex flex-col gap-1">
          {neue.map((s) => (
            <li key={s.id} className="break-words">
              {neuesText(s)}.{" "}
              <Verweis imText href={`/mein/${mietverhaeltnisId}/schaeden/${s.id}`}>Ansehen</Verweis>
            </li>
          ))}
        </ul>
      </Meldung>
    </div>
  );
}

/** Eigene Meldungen im Mieterbereich. */
export function MeineSchaeden({ mietverhaeltnisId, schaeden, darfMelden }: { mietverhaeltnisId: string; schaeden: { id: string; titel: string; gemeldetAm: Date; status: SchadenStatus; neu: boolean }[]; darfMelden: boolean }) {
  if (schaeden.length === 0) {
    return <LeererZustand kompakt icon={Wrench} titel="Sie haben noch keinen Schaden gemeldet." text={darfMelden ? "Über „Schaden melden“ oben geht das mit Fotos." : undefined} />;
  }
  return (
    <ul className="max-w-2xl divide-y divide-rand rounded-xl border border-rand bg-flaeche">
      {schaeden.map((s) => (
        <li key={s.id} data-linkzeile className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-sm">
          <span className="min-w-0">
            <ZeilenLink href={`/mein/${mietverhaeltnisId}/schaeden/${s.id}`}>{s.titel}</ZeilenLink>
            <span className="block text-xs text-gedaempft">gemeldet am {formatiereDatum(s.gemeldetAm)}</span>
          </span>
          <span className="flex items-center gap-2">
            {s.neu && <Abzeichen ton="warnung">Neues</Abzeichen>}
            <Abzeichen ton={STATUS_TON[s.status]}>{SCHADEN_STATUS_TEXT[s.status]}</Abzeichen>
          </span>
        </li>
      ))}
    </ul>
  );
}
