// Bewegliche Wirtschaftsgüter eines Orts (Paket „steuer2“): Stammdaten und der gerechnete Betrag des laufenden Jahres
// (`afaImJahr`, Überschlag). Server-Komponente; Formulare in `wirtschaftsgut-dialog.tsx`, Löschen wie bei Gebäude-Reihen.

import { Armchair, FileText } from "lucide-react";
import Link from "next/link";
import { loescheAbschreibungAktion } from "@/app/(app)/finanzen/aktionen";
import { LoeschenDialog } from "@/components/formular/formular-dialog";
import type { AuswahlOption } from "@/components/ui/auswahl";
import { Klapptext } from "@/components/ui/klapptext";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { AKTIONS_ZELLE, KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { ZeilenAktionen } from "@/components/ui/zeilen-aktionen";
import { cn } from "@/lib/cn";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { centZuEingabe, euroText } from "@/lib/geld";
import { afaImJahr, afaText, satzText, type Abschreibungsreihe } from "@/lib/steuer/abschreibung";
import { restwertNachAbgang } from "@/lib/steuer/bewegliche";
import { mitEigenemBeleg } from "./felder";
import { WirtschaftsgutBearbeiten } from "./wirtschaftsgut-dialog";

export interface WirtschaftsgutZeile extends Abschreibungsreihe {
  version: number;
  notiz: string | null;
  dokumentId: string | null;
  dokument?: { id: string; titel: string } | null;
}

export function WirtschaftsgutListe({
  eintraege,
  jahr,
  schreiben,
  loeschen,
  belege,
}: {
  eintraege: WirtschaftsgutZeile[];
  jahr: number;
  schreiben: boolean;
  loeschen: boolean;
  belege: AuswahlOption[];
}) {
  if (eintraege.length === 0) return <LeererZustand kompakt icon={Armchair} titel="Keine beweglichen Wirtschaftsgüter erfasst." />;
  return (
    <Tabelle karten>
      <TabellenKopf>
        <tr>
          <KopfZelle>Gegenstand</KopfZelle>
          <KopfZelle className={spalte("wirtschaftsgueter", "grundlage")}>Grundlage</KopfZelle>
          <KopfZelle rechts>AfA {jahr}</KopfZelle>
          {(schreiben || loeschen) && (
            <KopfZelle className="w-0">
              <span className="sr-only">Aktionen</span>
            </KopfZelle>
          )}
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {eintraege.map((a) => {
          const imJahr = afaImJahr(a, jahr);
          const rest = restwertNachAbgang(a);
          return (
            <Zeile key={a.id}>
              <Zelle className="align-top">
                <span className="font-medium">{a.bezeichnung}</span>
                <span className="block text-xs text-gedaempft">
                  angeschafft {formatiereDatum(a.beginn)}
                  {a.ende ? ` · abgegangen ${formatiereDatum(a.ende)}` : ""}
                  {rest ? ` · Restwert ${euroText(rest)} nicht abgesetzt` : ""}
                </span>
                {/* Karte am Handy und neben dem Detailfeld: Rechenweg unter dem Titel, damit rechts nur der Betrag steht. */}
                <span className={cn(stattSpalte("wirtschaftsgueter", "grundlage"), "block text-xs text-gedaempft tabular-nums")}>{imJahr ? afaText(a, imJahr) : `${euroText(a.bemessungCent)} über ${satzText(a)}`}</span>
                {a.dokument && (
                  <Link href={`/dokumente/${a.dokument.id}`} className="mt-0.5 inline-flex max-w-full items-center gap-1 text-xs text-akzent underline-offset-4 hover:underline">
                    <FileText className="size-3.5 shrink-0" aria-hidden />
                    <span className="truncate">{a.dokument.titel}</span>
                  </Link>
                )}
                {a.notiz && <Klapptext text={a.notiz} className="text-xs text-gedaempft" />}
              </Zelle>
              <Zelle className={cn(spalte("wirtschaftsgueter", "grundlage"), "align-top text-gedaempft tabular-nums")}>
                {euroText(a.bemessungCent)} über {satzText(a)}
              </Zelle>
              <Zelle rechts className="align-top tabular-nums">
                {imJahr ? euroText(imJahr.cent) : "–"}
                {imJahr && <span className="hidden text-xs text-gedaempft @3xl:block">{afaText(a, imJahr)}</span>}
              </Zelle>
              {(schreiben || loeschen) && (
                <Zelle className={AKTIONS_ZELLE}>
                  <ZeilenAktionen name={`Wirtschaftsgut ${a.bezeichnung}`}>
                    {schreiben && (
                      <WirtschaftsgutBearbeiten
                        id={a.id}
                        version={a.version}
                        bezeichnung={a.bezeichnung}
                        belege={mitEigenemBeleg(belege, a.dokument)}
                        werte={{
                          bezeichnung: a.bezeichnung,
                          bemessung: centZuEingabe(a.bemessungCent),
                          beginn: datumZuEingabe(a.beginn),
                          nutzungsdauer: String(a.nutzungsdauerJahre ?? ""),
                          ende: datumZuEingabe(a.ende),
                          dokumentId: a.dokumentId ?? "",
                          notiz: a.notiz ?? "",
                        }}
                      />
                    )}
                    {loeschen && (
                      <LoeschenDialog
                        knopf={`Wirtschaftsgut ${a.bezeichnung} löschen`}
                        nurIcon
                        was="Wirtschaftsgut"
                        aktion={loescheAbschreibungAktion}
                        id={a.id}
                        text={`„${a.bezeichnung}“ wird gelöscht; der Steuer-Report rechnet dann auch in früheren Jahren ohne diese Abschreibung. Ist der Gegenstand nur abgegangen, stattdessen „Abgegangen am“ eintragen.`}
                      />
                    )}
                  </ZeilenAktionen>
                </Zelle>
              )}
            </Zeile>
          );
        })}
      </TabellenRumpf>
    </Tabelle>
  );
}
