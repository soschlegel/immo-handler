import { Landmark } from "lucide-react";
import Link from "next/link";
import { aendereGrundsteuerAktion, loescheGrundsteuerAktion } from "@/app/(app)/finanzen/aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import { GesperrtKnopf } from "@/components/formular/gesperrt-knopf";
import { Klapptext } from "@/components/ui/klapptext";
import { Meldung } from "@/components/ui/meldung";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { formatiereEuro } from "@/lib/geld";
import { grundsteuerFelder, grundsteuerWerte } from "./felder";
import { LeererZustand } from "@/components/ui/leerer-zustand";

export interface GrundsteuerZeile {
  id: string;
  version: number;
  wohnungId: string;
  jahr: number;
  betragCent: number;
  aktenzeichen: string | null;
  notiz: string | null;
  wohnung: { bezeichnung: string; wohnobjekt: { name: string } };
}

/**
 * Grundsteuer je Wohnung und Jahr; `mitWohnung` zeigt die Wohnung (Liste über alle Wohnungen). `sperren` (Paket „sperre3“,
 * gebündelt über `grundsteuerSperrenFuer`): Grund, warum Jahr und Betrag fest sind und statt „Löschen“ ein Schloss steht.
 */
export function GrundsteuerListe({
  eintraege,
  schreiben,
  loeschen,
  mitWohnung = false,
  sperren = {},
}: {
  eintraege: GrundsteuerZeile[];
  schreiben: boolean;
  loeschen: boolean;
  mitWohnung?: boolean;
  sperren?: Record<string, { meldung: string; href: string | null }>;
}) {
  if (eintraege.length === 0) {
    return (
      <LeererZustand kompakt icon={Landmark} titel="Keine Grundsteuer erfasst." />
    );
  }
  return (
    <Tabelle>
      <TabellenKopf>
        <tr>
          <KopfZelle className="w-20">Jahr</KopfZelle>
          {mitWohnung && <KopfZelle>Einheit</KopfZelle>}
          <KopfZelle className="hidden @lg:table-cell">Aktenzeichen</KopfZelle>
          <KopfZelle rechts>Betrag</KopfZelle>
          {(schreiben || loeschen) && (
            <KopfZelle className="w-0">
              <span className="sr-only">Aktionen</span>
            </KopfZelle>
          )}
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {eintraege.map((g) => {
          const name = `Grundsteuer ${g.jahr} ${g.wohnung.bezeichnung}`;
          const sperre = sperren[g.id];
          return (
            <Zeile key={g.id}>
              <Zelle className="align-top font-medium tabular-nums">{g.jahr}</Zelle>
              {mitWohnung && (
                <Zelle className="align-top">
                  <Link href={`/wohnungen/${g.wohnungId}?reiter=finanzen`} className="underline-offset-4 hover:underline">
                    {g.wohnung.wohnobjekt.name} · {g.wohnung.bezeichnung}
                  </Link>
                  {g.aktenzeichen && <span className="block text-xs text-gedaempft @lg:hidden">AZ {g.aktenzeichen}</span>}
                </Zelle>
              )}
              <Zelle className="hidden align-top text-gedaempft @lg:table-cell">
                {g.aktenzeichen ?? "–"}
                {g.notiz && <Klapptext text={g.notiz} zeilenumbrueche className="text-xs" />}
              </Zelle>
              <Zelle rechts className="align-top">
                {formatiereEuro(g.betragCent)}
              </Zelle>
              {(schreiben || loeschen) && (
                <Zelle className="pr-1 pl-0 align-top sm:px-2">
                  <div className="-my-1 flex flex-col items-end sm:flex-row sm:justify-end">
                    {schreiben && (
                      <FormularDialog
                        adresse={formularName("grundsteuer", g.id)} mindestens="mittel"
                        knopf={`${name} bearbeiten`}
                        knopfVariante="geist"
                        icon="stift"
                        nurIcon
                        titel="Grundsteuer bearbeiten"
                        beschreibung={`${g.wohnung.wohnobjekt.name} · ${g.wohnung.bezeichnung}`}
                        aktion={aendereGrundsteuerAktion}
                        felder={grundsteuerFelder(undefined, Boolean(sperre))}
                        vorspann={
                          sperre && (
                            <div data-sperre-grund>
                              <Meldung ton="hinweis">{sperre.meldung} Aktenzeichen und Notiz bleiben bearbeitbar.</Meldung>
                            </div>
                          )
                        }
                        werte={grundsteuerWerte(g)}
                        versteckt={{ id: g.id, baseVersion: String(g.version) }}
                      />
                    )}
                    {loeschen && sperre && (
                      <GesperrtKnopf
                        knopf={`${name} löschen`}
                        nurIcon
                        variante="geist"
                        titel="Grundsteuer lässt sich nicht löschen"
                        meldung={sperre.meldung}
                        zusatz="Aktenzeichen und Notiz lassen sich weiter bearbeiten."
                        href={sperre.href}
                      />
                    )}
                    {loeschen && !sperre && (
                      <LoeschenDialog
                        knopf={`${name} löschen`}
                        nurIcon
                        was="Grundsteuer"
                        aktion={loescheGrundsteuerAktion}
                        id={g.id}
                        text={`${name} wird gelöscht. Das lässt sich nicht rückgängig machen.`}
                      />
                    )}
                  </div>
                </Zelle>
              )}
            </Zeile>
          );
        })}
      </TabellenRumpf>
    </Tabelle>
  );
}
