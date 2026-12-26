// Abschreibungsreihen eines Orts (Paket „steuer“): Stammdaten und der gerechnete Betrag des laufenden Jahres
// (`afaImJahr`, Überschlag). Server-Komponente mit Dialogen zum Anlegen, Ändern und Löschen.

import { Building2 } from "lucide-react";
import { aendereAbschreibungAktion, legeAbschreibungAnAktion, loescheAbschreibungAktion } from "@/app/(app)/finanzen/aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import type { FeldDefinition } from "@/components/formular/typen";
import { Klapptext } from "@/components/ui/klapptext";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { KurzTabelle } from "@/components/ui/kurz-tabelle";
import { AKTIONS_ZELLE, KopfZelle, Zeile, Zelle } from "@/components/ui/tabelle";
import { ZeilenAktionen } from "@/components/ui/zeilen-aktionen";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { cn } from "@/lib/cn";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import type { BelegWahl } from "./felder";
import { centZuEingabe, euroText } from "@/lib/geld";
import { formatiereBp } from "@/lib/prozent";
import { afaImJahr, afaText } from "@/lib/steuer/abschreibung";

export interface AbschreibungZeile {
  id: string;
  version: number;
  bezeichnung: string;
  bemessungCent: number;
  satzBp: number;
  beginn: Date;
  ende: Date | null;
  notiz: string | null;
  szenarioId: string | null;
  /** Paket „steuer2“ */
  dokumentId: string | null;
  dokument?: { id: string; titel: string } | null;
}

/** Formularfelder (Namen wie in steuer-schemata.ts); `satzHinweis` nennt die Vorgabe aus dem Baujahr. */
export function abschreibungFelder(satzHinweis: string, belege: BelegWahl): FeldDefinition[] {
  return [
    { name: "bezeichnung", beschriftung: "Bezeichnung", pflicht: true, platzhalter: "z. B. Kauf 2024", breit: true },
    {
      name: "bemessung",
      beschriftung: "Bemessungsgrundlage (€)",
      typ: "euro",
      pflicht: true,
      hinweis: "Gebäudeanteil der Anschaffungskosten einschließlich Nebenkosten, ohne Grund und Boden.",
    },
    { name: "satz", beschriftung: "Satz in %", typ: "zahl", pflicht: true, hinweis: satzHinweis },
    { name: "beginn", beschriftung: "Beginn", typ: "datum", pflicht: true, hinweis: "Monat der Anschaffung bzw. Fertigstellung (zählt voll)." },
    { name: "ende", beschriftung: "Ende (optional)", typ: "datum", hinweis: "Ende der Vermietung oder Verkauf (Monat zählt noch)." },
    { name: "dokumentId", beschriftung: "Beleg", typ: "dokument", auswahlTitel: "Beleg wählen", auswahl: { ...belege, verwendung: "abschreibungsbeleg" }, leer: "Kein Beleg", breit: true },
    { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
  ];
}

function werte(a: AbschreibungZeile): Record<string, string> {
  return {
    bezeichnung: a.bezeichnung,
    bemessung: centZuEingabe(a.bemessungCent),
    satz: formatiereBp(a.satzBp, "ohneNullen").replace("\u00a0%", ""),
    beginn: datumZuEingabe(a.beginn),
    ende: datumZuEingabe(a.ende),
    dokumentId: a.dokumentId ?? "",
    notiz: a.notiz ?? "",
  };
}

export function AbschreibungAnlegen({
  ortWert,
  vorgabe,
  knopf = "Abschreibung anlegen",
  ohneAbschreibung = [],
  belege,
}: {
  ortWert: string;
  belege: BelegWahl;
  vorgabe: { satzBp: number; satzText: string; beginn: Date | null };
  knopf?: string;
  /** Paket „hinweise“: Einheiten am Ort mit „Bewusst ohne Abschreibung“ (der Vermerk wird beim Anlegen zurückgesetzt) */
  ohneAbschreibung?: string[];
}) {
  const zuruecksetzen =
    ohneAbschreibung.length > 0
      ? ` Der Vermerk „Bewusst ohne Abschreibung“ an ${ohneAbschreibung.length === 1 ? `„${ohneAbschreibung[0]}“` : `${ohneAbschreibung.length} Einheiten`} wird dabei zurückgesetzt.`
      : "";
  return (
    <FormularDialog
      adresse="abschreibung-neu"
      knopf={knopf}
      icon="plus"
      titel="Abschreibung anlegen"
      beschreibung={`Die App rechnet daraus den Jahresbetrag für den Steuer-Report (monatsgenau im ersten und letzten Jahr). Überschlag, keine Steuerberatung.${zuruecksetzen}`}
      rueckmeldung={zuruecksetzen ? "Angelegt – Vermerk „Bewusst ohne Abschreibung“ zurückgesetzt" : undefined}
      aktion={legeAbschreibungAnAktion}
      felder={abschreibungFelder(vorgabe.satzText, belege)}
      werte={{
        bezeichnung: vorgabe.beginn ? `Kauf ${vorgabe.beginn.getUTCFullYear()}` : "Kauf",
        satz: formatiereBp(vorgabe.satzBp, "ohneNullen").replace("\u00a0%", ""),
        beginn: datumZuEingabe(vorgabe.beginn),
      }}
      versteckt={{ ort: ortWert, art: "GEBAEUDE" }}
      absenden="Anlegen"
    />
  );
}

export function AbschreibungListe({
  eintraege,
  jahr,
  schreiben,
  loeschen,
  satzHinweis,
  belege,
  grenze,
}: {
  eintraege: AbschreibungZeile[];
  jahr: number;
  schreiben: boolean;
  loeschen: boolean;
  satzHinweis: string;
  belege: BelegWahl;
  /** nur so viele Zeilen offen, der Rest klappt auf (Detailseiten) */
  grenze?: number;
}) {
  if (eintraege.length === 0) {
    return <LeererZustand kompakt icon={Building2} titel="Keine Abschreibung erfasst." />;
  }
  return (
    <KurzTabelle
      grenze={grenze}
      kopf={
        <tr>
          <KopfZelle>Reihe</KopfZelle>
          <KopfZelle className={spalte("abschreibungen", "grundlage")}>Grundlage</KopfZelle>
          <KopfZelle rechts>AfA {jahr}</KopfZelle>
          {(schreiben || loeschen) && (
            <KopfZelle className="w-0">
              <span className="sr-only">Aktionen</span>
            </KopfZelle>
          )}
        </tr>
      }
      zeilen={eintraege.map((a) => {
          const imJahr = afaImJahr(a, jahr);
          return (
            <Zeile key={a.id}>
              <Zelle className="align-top">
                <span className="font-medium">{a.bezeichnung}</span>
                <span className="block text-xs text-gedaempft">
                  ab {formatiereDatum(a.beginn)}
                  {a.ende ? ` bis ${formatiereDatum(a.ende)}` : ""}
                  {a.szenarioId ? " · aus dem Kaufrechner" : ""}
                </span>
                {/* Karte am Handy und neben dem Detailfeld: Rechenweg unter dem Titel, damit rechts nur der Betrag steht. */}
                <span className={cn(stattSpalte("abschreibungen", "grundlage"), "block text-xs text-gedaempft tabular-nums")}>{imJahr ? afaText(a, imJahr) : `${euroText(a.bemessungCent)} × ${formatiereBp(a.satzBp, "ohneNullen")}`}</span>
                {a.notiz && <Klapptext text={a.notiz} className="text-xs text-gedaempft" />}
              </Zelle>
              <Zelle className={cn(spalte("abschreibungen", "grundlage"), "align-top text-gedaempft tabular-nums")}>
                {euroText(a.bemessungCent)} × {formatiereBp(a.satzBp, "ohneNullen")}
              </Zelle>
              <Zelle rechts className="align-top tabular-nums">
                {imJahr ? euroText(imJahr.cent) : "–"}
                {imJahr && <span className="hidden text-xs text-gedaempft @3xl:block">{afaText(a, imJahr)}</span>}
              </Zelle>
              {(schreiben || loeschen) && (
                <Zelle className={AKTIONS_ZELLE}>
                  <ZeilenAktionen name={`Abschreibung ${a.bezeichnung}`}>
                    {schreiben && (
                      <FormularDialog
                        adresse={formularName("abschreibung", a.id)}
                        knopf={`Abschreibung ${a.bezeichnung} bearbeiten`}
                        knopfVariante="geist"
                        icon="stift"
                        nurIcon
                        titel="Abschreibung bearbeiten"
                        aktion={aendereAbschreibungAktion}
                        felder={abschreibungFelder(satzHinweis, { ...belege, wertTitel: a.dokument?.titel })}
                        werte={werte(a)}
                        versteckt={{ id: a.id, baseVersion: String(a.version), art: "GEBAEUDE" }}
                      />
                    )}
                    {loeschen && (
                      <LoeschenDialog
                        knopf={`Abschreibung ${a.bezeichnung} löschen`}
                        nurIcon
                        was="Abschreibung"
                        aktion={loescheAbschreibungAktion}
                        id={a.id}
                        text={`Die Abschreibungsreihe „${a.bezeichnung}“ wird gelöscht; der Steuer-Report rechnet dann ohne sie.`}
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
