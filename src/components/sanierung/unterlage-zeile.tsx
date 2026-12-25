"use client";

// Ein Punkt der Unterlagenliste (Paket „kauf3“): Status und verknüpftes Dokument, gespeichert mit der gezeigten
// Version. Nur einfache Werte als Props.

import Link from "next/link";
import { useActionState } from "react";
import { setzeUnterlageAktion } from "@/app/(app)/kaufkandidaten/sanierung-aktionen";
import { START } from "@/components/formular/typen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { Dokumentauswahl } from "@/components/ui/dokumentauswahl";
import type { DokumentEintrag } from "@/lib/dokumente/eintrag";
import { UNTERLAGE_STATUS, UNTERLAGE_STATUS_TEXT, type UnterlageStatus } from "@/lib/sanierung/unterlagen";

const TON = { OFFEN: "neutral", ANGEFORDERT: "warnung", LIEGT_VOR: "erfolg", NICHT_NOETIG: "akzent" } as const;

export function UnterlageZeile({
  wohnobjektId,
  punkt,
  dokumente,
  mehr,
  schreiben,
}: {
  wohnobjektId: string;
  punkt: { schluessel: string; bezeichnung: string; hinweis: string | null; status: UnterlageStatus; version: number; dokument: { id: string; titel: string } | null; geltend: boolean };
  dokumente: DokumentEintrag[];
  /** am Objekt liegen mehr Dokumente, als hier stehen */
  mehr: boolean;
  schreiben: boolean;
}) {
  const [zustand, ausloesen, laeuft] = useActionState(setzeUnterlageAktion, START);
  return (
    <li className="flex flex-col gap-2 py-3 md:flex-row md:items-center md:justify-between" data-unterlage={punkt.schluessel}>
      <div className="min-w-0 text-sm">
        <p className="flex flex-wrap items-center gap-2 font-medium">
          {punkt.bezeichnung}
          <Abzeichen ton={TON[punkt.status]}>{UNTERLAGE_STATUS_TEXT[punkt.status]}</Abzeichen>
          {!punkt.geltend && <span className="text-xs font-normal text-gedaempft">(gilt nach Art nicht)</span>}
        </p>
        {punkt.hinweis && <p className="text-xs text-gedaempft">{punkt.hinweis}</p>}
        {punkt.dokument && (
          <Link href={`/dokumente/${punkt.dokument.id}`} className="text-xs text-akzent underline-offset-4 hover:underline">
            {punkt.dokument.titel}
          </Link>
        )}
      </div>
      {schreiben && (
        <form action={ausloesen} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="wohnobjektId" value={wohnobjektId} />
          <input type="hidden" name="schluessel" value={punkt.schluessel} />
          <input type="hidden" name="version" value={String(punkt.version)} />
          <Auswahl name="status" defaultValue={punkt.status} aria-label={`Status ${punkt.bezeichnung}`} optionen={UNTERLAGE_STATUS.map((s) => ({ wert: s, text: UNTERLAGE_STATUS_TEXT[s] }))} className="w-36" />
          {dokumente.length > 0 && (
            <div className="w-48 min-w-0">
              <Dokumentauswahl
                name="dokumentId"
                defaultValue={punkt.dokument?.id ?? ""}
                aria-label={`Dokument ${punkt.bezeichnung}`}
                wertTitel={punkt.dokument?.titel}
                titel={`Dokument: ${punkt.bezeichnung}`}
                leer="ohne Dokument"
                dokumente={dokumente}
                quelle={`unterlage:${wohnobjektId}`}
                mehr={mehr}
                verwendung="unterlage"
                kontext={{ stichwort: punkt.bezeichnung }}
              />
            </div>
          )}
          <Button type="submit" variante="sekundaer" groesse="klein" disabled={laeuft}>
            {laeuft ? "…" : "Speichern"}
          </Button>
          {zustand.status === "fehler" && (
            <p role="alert" className="w-full text-xs font-medium text-fehler">
              {zustand.meldung}
            </p>
          )}
        </form>
      )}
    </li>
  );
}
