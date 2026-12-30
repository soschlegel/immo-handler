import { Inbox, Paperclip } from "lucide-react";
import type { ReactNode } from "react";
import { Abzeichen } from "@/components/ui/abzeichen";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { KurzTabelle } from "@/components/ui/kurz-tabelle";
import { KopfZelle, Zeile, Zelle } from "@/components/ui/tabelle";
import { ZeilenLink } from "@/components/ui/verweis";
import { VorgangVerweis } from "@/components/vorgang/vorgang-verweis";
import type { VorgangAngabe } from "@/lib/vorgang/vorgang";
import { absenderAnzeige, emailZuordnung, ZEITPUNKT } from "./anzeige";

export interface EmailZeile {
  id: string;
  datum: Date;
  von: string;
  vonAdresse: string;
  betreff: string;
  wohnobjekt: { id: string; name: string } | null;
  wohnung: { id: string; bezeichnung: string; wohnobjekt: { name: string } } | null;
  mietverhaeltnis: { id: string; wohnung: { bezeichnung: string }; mieter: { name: string }[] } | null;
  abrechnung: { id: string; art: string; jahr: number; wohnung: { bezeichnung: string } } | null;
  hausverwaltung: { id: string; name: string } | null;
  zuVorgang?: VorgangAngabe | null;
  _count: { anhaenge: number };
}

/** Liste von E-Mails (Postfach, Reiter „E-Mails“ an Wohnobjekt, Wohnung, Mietverhältnis). */
export function EmailListe({
  emails,
  ohneOrt,
  leerText = "Hier erscheinen E-Mails, sobald ein Administrator Gmail verbunden hat und Mails hinterlegter Adressen abgerufen wurden.",
  ueberschrift,
  aktionen,
  grenze,
}: {
  emails: EmailZeile[];
  /** Ort-Spalte weglassen (z. B. am Mietverhältnis) */
  ohneOrt?: boolean;
  leerText?: ReactNode;
  ueberschrift?: string;
  aktionen?: ReactNode;
  /** nur so viele Zeilen offen, der Rest klappt auf (Detailseiten) */
  grenze?: number;
}) {
  return (
    <section aria-label={ueberschrift ?? "E-Mails"} className="@container min-w-0">
      {(ueberschrift || aktionen) && (
        <div className="mb-3 flex items-center justify-between gap-4">
          {ueberschrift ? <h2 className="text-base font-semibold tracking-tight">{ueberschrift}</h2> : <span />}
          {aktionen}
        </div>
      )}
      {emails.length === 0 ? (
        <LeererZustand icon={Inbox} titel="Keine E-Mails" text={leerText} className="py-10" />
      ) : (
        <KurzTabelle
          grenze={grenze}
          karten={false}
          className="table-fixed"
          kopf={
            <tr>
              <KopfZelle className="hidden w-44 @2xl:table-cell">Datum</KopfZelle>
              <KopfZelle className="hidden w-48 @4xl:table-cell @7xl:w-80">Absender</KopfZelle>
              <KopfZelle>Betreff</KopfZelle>
              {!ohneOrt && <KopfZelle className="hidden w-56 @lg:table-cell @7xl:w-96">Zuordnung</KopfZelle>}
              <KopfZelle className="w-10">
                <span className="sr-only">Anhänge</span>
              </KopfZelle>
            </tr>
          }
          zeilen={emails.map((e) => {
              const ort = emailZuordnung(e);
              return (
                <Zeile key={e.id}>
                  <Zelle className="hidden align-top whitespace-nowrap text-gedaempft tabular-nums @2xl:table-cell">{ZEITPUNKT.format(e.datum)}</Zelle>
                  <Zelle className="hidden truncate align-top @4xl:table-cell" title={e.vonAdresse}>
                    {absenderAnzeige(e.von)}
                  </Zelle>
                  <Zelle className="min-w-0 align-top">
                    <ZeilenLink href={`/postfach/${e.id}`} className="block min-w-0 truncate">{e.betreff || "(ohne Betreff)"}</ZeilenLink>
                    <span className="block truncate text-xs text-gedaempft @4xl:hidden">
                      <span className="@2xl:hidden">{ZEITPUNKT.format(e.datum)} · </span>
                      {absenderAnzeige(e.von)}
                    </span>
                    {!ohneOrt && (
                      <span className="block truncate text-xs text-gedaempft @lg:hidden">{ort ? ort.text : "nicht zugeordnet"}</span>
                    )}
                    {e.zuVorgang && <VorgangVerweis v={e.zuVorgang} />}
                  </Zelle>
                  {!ohneOrt && (
                    <Zelle className="hidden truncate align-top @lg:table-cell">
                      {ort ? (
                        <span className="text-gedaempft" title={ort.text}>
                          {ort.text}
                        </span>
                      ) : (
                        <Abzeichen ton="warnung">nicht zugeordnet</Abzeichen>
                      )}
                    </Zelle>
                  )}
                  <Zelle className="align-top text-gedaempft">
                    {e._count.anhaenge > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-xs" title={`${e._count.anhaenge} Anhang/Anhänge`}>
                        <Paperclip className="size-3.5" aria-label="mit Anhang" />
                      </span>
                    )}
                  </Zelle>
                </Zeile>
              );
            })}
        />
      )}
    </section>
  );
}
