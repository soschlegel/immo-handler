import { Landmark } from "lucide-react";
import { aendereGrundsteuerAktion, loescheGrundsteuerAktion } from "@/app/(app)/finanzen/aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { einheitReiterHref } from "@/lib/einheit-reiter";
import { formularName } from "@/lib/formular/adresse";
import { GesperrtKnopf } from "@/components/formular/gesperrt-knopf";
import { Klapptext } from "@/components/ui/klapptext";
import { Meldung } from "@/components/ui/meldung";
import { KurzTabelle } from "@/components/ui/kurz-tabelle";
import { AKTIONS_ZELLE, KARTE_UNTEN, KopfZelle, Zeile, Zelle } from "@/components/ui/tabelle";
import { ZeilenAktionen } from "@/components/ui/zeilen-aktionen";
import { OrtName } from "@/components/ui/ort-name";
import { cn } from "@/lib/cn";
import { formatiereEuro } from "@/lib/geld";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import { grundsteuerFelder, grundsteuerWerte } from "./felder";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Verweis } from "@/components/ui/verweis";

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
 * Grundsteuer je Wohnung und Jahr, am Handy als Karten (oben Jahr und Betrag, darunter Einheit, Aktenzeichen); `mitWohnung` zeigt die Wohnung (Liste über alle Wohnungen). `sperren` (Paket „sperre3“,
 * gebündelt über `grundsteuerSperrenFuer`): Grund, warum Jahr und Betrag fest sind und statt „Löschen“ ein Schloss steht.
 */
export function GrundsteuerListe({
  eintraege,
  schreiben,
  loeschen,
  mitWohnung = false,
  sperren = {},
  grenze,
}: {
  eintraege: GrundsteuerZeile[];
  schreiben: boolean;
  loeschen: boolean;
  mitWohnung?: boolean;
  sperren?: Record<string, { meldung: string; href: string | null }>;
  /** nur so viele Zeilen offen, der Rest klappt auf (Detailseiten) */
  grenze?: number;
}) {
  if (eintraege.length === 0) {
    return (
      <LeererZustand kompakt icon={Landmark} titel="Keine Grundsteuer erfasst." />
    );
  }
  return (
    <KurzTabelle
      grenze={grenze}
      kopf={
        <tr>
          <KopfZelle className="w-20">Jahr</KopfZelle>
          {mitWohnung && <KopfZelle>Einheit</KopfZelle>}
          <KopfZelle className={spalte("grundsteuer", "aktenzeichen")}>Aktenzeichen</KopfZelle>
          <KopfZelle rechts>Betrag</KopfZelle>
          {(schreiben || loeschen) && (
            <KopfZelle className="w-0">
              <span className="sr-only">Aktionen</span>
            </KopfZelle>
          )}
        </tr>
      }
      zeilen={eintraege.map((g) => {
          const name = `Grundsteuer ${g.jahr} ${g.wohnung.bezeichnung}`;
          const sperre = sperren[g.id];
          const unten = (g.aktenzeichen || g.notiz) && (
            <div className={cn(stattSpalte("grundsteuer", "aktenzeichen"), "text-xs font-normal text-gedaempft")}>
              {g.aktenzeichen && <span className="block break-words">AZ {g.aktenzeichen}</span>}
              {g.notiz && <Klapptext text={g.notiz} zeilenumbrueche />}
            </div>
          );
          return (
            <Zeile key={g.id}>
              <Zelle className={cn("align-top font-medium tabular-nums", !mitWohnung && "w-full")}>
                {g.jahr}
                {!mitWohnung && unten}
              </Zelle>
              {mitWohnung && (
                <Zelle className={cn(KARTE_UNTEN, "w-full max-w-0 align-top")}>
                  <Verweis kurz href={einheitReiterHref(g.wohnungId, "geld")}>
                    <OrtName objekt={g.wohnung.wohnobjekt.name} einheit={g.wohnung.bezeichnung} />
                  </Verweis>
                  {unten}
                </Zelle>
              )}
              <Zelle className={cn(spalte("grundsteuer", "aktenzeichen"), "align-top text-gedaempft")}>
                {g.aktenzeichen ?? "–"}
                {g.notiz && <Klapptext text={g.notiz} zeilenumbrueche className="text-xs" />}
              </Zelle>
              <Zelle rechts className="align-top font-medium whitespace-nowrap">
                {formatiereEuro(g.betragCent)}
              </Zelle>
              {(schreiben || loeschen) && (
                <Zelle className={AKTIONS_ZELLE}>
                  <ZeilenAktionen name={name}>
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
                  </ZeilenAktionen>
                </Zelle>
              )}
            </Zeile>
          );
        })}
    />
  );
}
