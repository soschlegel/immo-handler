import { Landmark } from "lucide-react";
import Link from "next/link";
import { aendereDarlehenAktion, loescheDarlehenAktion } from "@/app/(app)/finanzen/aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Klapptext } from "@/components/ui/klapptext";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { formatiereDatum } from "@/lib/datum";
import { zinsbindungAbgelaufen, zinsbindungEndetBald } from "@/lib/finanzen";
import { formatiereEuro } from "@/lib/geld";
import { darlehenFelder, darlehenWerte, ortHref, ortText, zinssatzText } from "./felder";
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
    <Tabelle>
      <TabellenKopf>
        <tr>
          <KopfZelle>Darlehen</KopfZelle>
          {mitOrt && <KopfZelle className="hidden @3xl:table-cell">Ort</KopfZelle>}
          <KopfZelle rechts className="hidden @6xl:table-cell">
            Betrag
          </KopfZelle>
          <KopfZelle rechts className="hidden @6xl:table-cell">
            Zinssatz
          </KopfZelle>
          <KopfZelle rechts className="hidden @6xl:table-cell">
            Rate im Monat
          </KopfZelle>
          <KopfZelle className="hidden @6xl:table-cell">Laufzeit</KopfZelle>
          <KopfZelle className="hidden @2xl:table-cell">Zinsbindung</KopfZelle>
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
              <Zelle className="align-top">
                <span className="block font-medium break-words">
                  {d.bank}
                  {d.darlehensnummer && <span className="font-normal text-gedaempft"> · {d.darlehensnummer}</span>}
                </span>
                <span className="block text-xs text-gedaempft @6xl:hidden">{details.join(" · ")}</span>
                {mitOrt && (
                  <Link href={ortHref(d)} className="block text-xs text-gedaempft underline-offset-4 hover:underline @3xl:hidden">
                    {ortText(d)}
                  </Link>
                )}
                <span className="mt-1 block @2xl:hidden">
                  {d.zinsbindungBis && <span className="mr-2 text-xs text-gedaempft">Zinsbindung bis {formatiereDatum(d.zinsbindungBis)}</span>}
                  <ZinsbindungHinweis bis={d.zinsbindungBis} heute={heute} />
                </span>
                {d.notiz && <Klapptext text={d.notiz} zeilenumbrueche className="mt-1 text-xs text-gedaempft" />}
              </Zelle>
              {mitOrt && (
                <Zelle className="hidden align-top text-gedaempft @3xl:table-cell">
                  <Link href={ortHref(d)} className="underline-offset-4 hover:underline">
                    {ortText(d)}
                  </Link>
                </Zelle>
              )}
              <Zelle rechts className="hidden align-top @6xl:table-cell">
                {formatiereEuro(d.betragCent)}
              </Zelle>
              <Zelle rechts className="hidden align-top @6xl:table-cell">
                {d.zinssatzProzent !== null ? `${zinssatzText(d.zinssatzProzent)} %` : "–"}
              </Zelle>
              <Zelle rechts className="hidden align-top @6xl:table-cell">
                {formatiereEuro(d.rateCent) || "–"}
              </Zelle>
              <Zelle className="hidden align-top text-gedaempft tabular-nums @6xl:table-cell">
                {d.beginn || d.ende ? `${formatiereDatum(d.beginn) || "…"} – ${formatiereDatum(d.ende) || "offen"}` : "–"}
              </Zelle>
              <Zelle className="hidden align-top @2xl:table-cell">
                <span className="block tabular-nums">{formatiereDatum(d.zinsbindungBis) || "–"}</span>
                <ZinsbindungHinweis bis={d.zinsbindungBis} heute={heute} />
              </Zelle>
              <Zelle rechts className="align-top">
                <span className="block font-medium">{formatiereEuro(d.restschuldCent) || "–"}</span>
                {d.restschuldStand && <span className="block text-xs text-gedaempft">zum {formatiereDatum(d.restschuldStand)}</span>}
              </Zelle>
              {(schreiben || loeschen) && (
                <Zelle className="pr-1 pl-0 align-top sm:px-2">
                  <div className="-my-1 flex flex-col items-end sm:flex-row sm:justify-end">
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
