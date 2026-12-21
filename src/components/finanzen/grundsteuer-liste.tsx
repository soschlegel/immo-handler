import { Landmark } from "lucide-react";
import Link from "next/link";
import { aendereGrundsteuerAktion, loescheGrundsteuerAktion } from "@/app/(app)/finanzen/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Klapptext } from "@/components/ui/klapptext";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { formatiereEuro } from "@/lib/geld";
import { grundsteuerFelder, grundsteuerWerte } from "./felder";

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

/** Grundsteuer je Wohnung und Jahr; `mitWohnung` zeigt die Wohnung (Liste über alle Wohnungen). */
export function GrundsteuerListe({
  eintraege,
  schreiben,
  loeschen,
  mitWohnung = false,
}: {
  eintraege: GrundsteuerZeile[];
  schreiben: boolean;
  loeschen: boolean;
  mitWohnung?: boolean;
}) {
  if (eintraege.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-rand-stark px-5 py-6 text-sm text-gedaempft">
        <Landmark className="size-4 shrink-0" aria-hidden />
        <p>Keine Grundsteuer erfasst.</p>
      </div>
    );
  }
  return (
    <Tabelle>
      <TabellenKopf>
        <tr>
          <KopfZelle className="w-20">Jahr</KopfZelle>
          {mitWohnung && <KopfZelle>Wohnung</KopfZelle>}
          <KopfZelle className="hidden sm:table-cell">Aktenzeichen</KopfZelle>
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
          return (
            <Zeile key={g.id}>
              <Zelle className="align-top font-medium tabular-nums">{g.jahr}</Zelle>
              {mitWohnung && (
                <Zelle className="align-top">
                  <Link href={`/wohnungen/${g.wohnungId}?reiter=finanzen`} className="underline-offset-4 hover:underline">
                    {g.wohnung.wohnobjekt.name} · {g.wohnung.bezeichnung}
                  </Link>
                  {g.aktenzeichen && <span className="block text-xs text-gedaempft sm:hidden">AZ {g.aktenzeichen}</span>}
                </Zelle>
              )}
              <Zelle className="hidden align-top text-gedaempft sm:table-cell">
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
                        knopf={`${name} bearbeiten`}
                        knopfVariante="geist"
                        icon="stift"
                        nurIcon
                        titel="Grundsteuer bearbeiten"
                        beschreibung={`${g.wohnung.wohnobjekt.name} · ${g.wohnung.bezeichnung}`}
                        aktion={aendereGrundsteuerAktion}
                        felder={grundsteuerFelder()}
                        werte={grundsteuerWerte(g)}
                        versteckt={{ id: g.id, baseVersion: String(g.version) }}
                      />
                    )}
                    {loeschen && (
                      <FormularDialog
                        knopf={`${name} löschen`}
                        knopfVariante="geist"
                        icon="loeschen"
                        nurIcon
                        titel="Grundsteuer löschen?"
                        aktion={loescheGrundsteuerAktion}
                        felder={[]}
                        versteckt={{ id: g.id }}
                        absenden="Löschen"
                        absendenVariante="gefahr"
                        vorspann={<p className="text-gedaempft">{name} wird entfernt. Das lässt sich nicht rückgängig machen.</p>}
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
