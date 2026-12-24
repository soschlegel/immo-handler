import { Landmark } from "lucide-react";
import Link from "next/link";
import { aendereDarlehenAktion, loescheDarlehenAktion } from "@/app/(app)/finanzen/aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import { Abzeichen } from "@/components/ui/abzeichen";
import { OrtName } from "@/components/ui/ort-name";
import { Klapptext } from "@/components/ui/klapptext";
import { AKTIONS_ZELLE, KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { ZeilenAktionen } from "@/components/ui/zeilen-aktionen";
import { formatiereDatum } from "@/lib/datum";
import { zinsbindungAbgelaufen, zinsbindungEndetBald } from "@/lib/finanzen";
import { cn } from "@/lib/cn";
import { formatiereEuro } from "@/lib/geld";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import { darlehenFelder, darlehenWerte, ortHref, ortTeile, ortText, zinssatzText } from "./felder";
import { LeererZustand } from "@/components/ui/leerer-zustand";

export interface DarlehenZeile {
  id: string;
  version: number;
  bank: string;
  darlehensnummer: string | null;
  betragCent: number;
  zinssatzProzent: { toString(): string } | null;
  zinsbindungBis: Date | null;
  rateCent: number | null;
  beginn: Date | null;
  ende: Date | null;
  restschuldCent: number | null;
  restschuldStand: Date | null;
  notiz: string | null;
  wohnobjektId: string | null;
  wohnungId: string | null;
  wohnobjekt: { name: string } | null;
  wohnung: { bezeichnung: string; wohnobjekt: { name: string } } | null;
}

function ZinsbindungHinweis({ bis, heute }: { bis: Date | null; heute: Date }) {
  if (zinsbindungAbgelaufen(bis, heute)) return <Abzeichen ton="fehler">Zinsbindung abgelaufen</Abzeichen>;
  if (zinsbindungEndetBald(bis, heute)) return <Abzeichen ton="warnung">Zinsbindung endet bald</Abzeichen>;
  return null;
}

/** Darlehen als Tabelle mit Restschuld und Zinsbindung; Hinweis, wenn die Zinsbindung in 12 Monaten endet. */
export function DarlehenListe({
  darlehen,
  heute,
  schreiben,
  loeschen,
  mitOrt = false,
}: {
  darlehen: DarlehenZeile[];
  heute: Date;
  schreiben: boolean;
  loeschen: boolean;
  mitOrt?: boolean;
}) {
  if (darlehen.length === 0) {
    return (
      <LeererZustand kompakt icon={Landmark} titel="Keine Darlehen." />
    );
  }
  return (
    <Tabelle karten>
      <TabellenKopf>
        <tr>
          <KopfZelle>Darlehen</KopfZelle>
          {mitOrt && <KopfZelle className={spalte("darlehen", "ort")}>Ort</KopfZelle>}
          <KopfZelle rechts className={spalte("darlehen", "betrag")}>
            Betrag
          </KopfZelle>
          <KopfZelle rechts className={spalte("darlehen", "betrag")}>
            Zinssatz
          </KopfZelle>
          <KopfZelle rechts className={spalte("darlehen", "betrag")}>
            Rate im Monat
          </KopfZelle>
          <KopfZelle className={spalte("darlehen", "laufzeit")}>Laufzeit</KopfZelle>
          <KopfZelle className={spalte("darlehen", "zinsbindung")}>Zinsbindung</KopfZelle>
          <KopfZelle rechts>Restschuld</KopfZelle>
          {(schreiben || loeschen) && (
            <KopfZelle className="w-0">
              <span className="sr-only">Aktionen</span>
            </KopfZelle>
          )}
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {darlehen.map((d) => {
          const name = `Darlehen ${d.bank}${d.darlehensnummer ? ` ${d.darlehensnummer}` : ""}`;
          const details = [
            formatiereEuro(d.betragCent),
            d.zinssatzProzent !== null && `${zinssatzText(d.zinssatzProzent)} %`,
            d.rateCent !== null && `Rate ${formatiereEuro(d.rateCent)}/Monat`,
          ].filter(Boolean);
          return (
            <Zeile key={d.id}>
              <Zelle className="w-full max-w-0 align-top @4xl:w-auto @4xl:max-w-none">
                <span className="block font-medium break-words">
                  {d.bank}
                  {d.darlehensnummer && <span className="font-normal text-gedaempft"> · {d.darlehensnummer}</span>}
                </span>
                <span className="block text-xs text-gedaempft @6xl:hidden">{details.join(" · ")}</span>
                {mitOrt && (
                  <Link href={ortHref(d)} className={cn(stattSpalte("darlehen", "ort"), "block text-xs text-gedaempft underline-offset-4 hover:underline")}>
                    <OrtName {...ortTeile(d)} />
                  </Link>
                )}
                <span className={cn(stattSpalte("darlehen", "zinsbindung"), "mt-1 block")}>
                  {d.zinsbindungBis && <span className="mr-2 text-xs text-gedaempft">Zinsbindung bis {formatiereDatum(d.zinsbindungBis)}</span>}
                  <ZinsbindungHinweis bis={d.zinsbindungBis} heute={heute} />
                </span>
                {d.notiz && <Klapptext text={d.notiz} zeilenumbrueche className="mt-1 text-xs text-gedaempft" />}
              </Zelle>
              {mitOrt && (
                <Zelle className={cn(spalte("darlehen", "ort"), "align-top text-gedaempft")}>
                  <Link href={ortHref(d)} className="underline-offset-4 hover:underline">
                    {ortText(d)}
                  </Link>
                </Zelle>
              )}
              <Zelle rechts className={cn(spalte("darlehen", "betrag"), "align-top")}>
                {formatiereEuro(d.betragCent)}
              </Zelle>
              <Zelle rechts className={cn(spalte("darlehen", "betrag"), "align-top")}>
                {d.zinssatzProzent !== null ? `${zinssatzText(d.zinssatzProzent)} %` : "–"}
              </Zelle>
              <Zelle rechts className={cn(spalte("darlehen", "betrag"), "align-top")}>
                {formatiereEuro(d.rateCent) || "–"}
              </Zelle>
              <Zelle className={cn(spalte("darlehen", "laufzeit"), "align-top text-gedaempft tabular-nums")}>
                {d.beginn || d.ende ? `${formatiereDatum(d.beginn) || "…"} – ${formatiereDatum(d.ende) || "offen"}` : "–"}
              </Zelle>
              <Zelle className={cn(spalte("darlehen", "zinsbindung"), "align-top")}>
                <span className="block tabular-nums">{formatiereDatum(d.zinsbindungBis) || "–"}</span>
                <ZinsbindungHinweis bis={d.zinsbindungBis} heute={heute} />
              </Zelle>
              <Zelle rechts className="align-top whitespace-nowrap">
                <span className="block font-medium">{formatiereEuro(d.restschuldCent) || "–"}</span>
                {d.restschuldStand && <span className="block text-xs text-gedaempft">zum {formatiereDatum(d.restschuldStand)}</span>}
              </Zelle>
              {(schreiben || loeschen) && (
                <Zelle className={AKTIONS_ZELLE}>
                  <ZeilenAktionen name={name}>
                    {schreiben && (
                      <FormularDialog
                        adresse={formularName("darlehen", d.id)}
                        knopf={`${name} bearbeiten`}
                        knopfVariante="geist"
                        icon="stift"
                        nurIcon
                        titel="Darlehen bearbeiten"
                        beschreibung={ortText(d)}
                        aktion={aendereDarlehenAktion}
                        felder={darlehenFelder()}
                        werte={darlehenWerte(d)}
                        versteckt={{ id: d.id, baseVersion: String(d.version) }}
                      />
                    )}
                    {loeschen && (
                      <LoeschenDialog
                        knopf={`${name} löschen`}
                        nurIcon
                        was="Darlehen"
                        aktion={loescheDarlehenAktion}
                        id={d.id}
                        text={`${name} wird gelöscht. Das lässt sich nicht rückgängig machen.`}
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
