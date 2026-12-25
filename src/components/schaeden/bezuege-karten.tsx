// Verknüpftes eines Schadens (Paket „schaeden“): Kosten aus Buchungen, Dokumente (Angebot, Rechnung …) und Aufgaben.

import { FileText } from "lucide-react";
import Link from "next/link";
import {
  legeSchadenAufgabeAnAktion,
  legeSchadenBuchungAnAktion,
  legeSchadenDokumentAnAktion,
  loeseSchadenBuchungAktion,
  loeseSchadenDokumentAktion,
  verknuepfeSchadenBuchungAktion,
  verknuepfeSchadenDokumentAktion,
} from "@/app/(app)/schaeden/aktionen";
import { AufgabeDialog } from "@/components/aufgaben/aufgabe-dialog";
import { STATUS_TON as AUFGABE_TON, type AufgabenOptionen } from "@/components/aufgaben/felder";
import { BuchungDialog } from "@/components/finanzen/buchung-dialog";
import type { BuchungsOptionen } from "@/components/finanzen/felder";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { STATUS_BEZEICHNUNG } from "@/lib/aufgaben";
import { datumZuEingabe, formatiereDatum, heute } from "@/lib/datum";
import { KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { euroText } from "@/lib/geld";
import { DOKUMENT_ROLLE_TEXT, DOKUMENT_ROLLEN, EINNAHME_ROLLE_TEXT } from "@/lib/schaeden/arten";
import type { SchadenAnsicht } from "@/server/dienste/schaeden";
import type { SchadenBezuege, schadenAuswahl } from "@/server/dienste/schaeden-bezuege";
import { buchungText, dokumentFelder, EINNAHME_ROLLE_FELD } from "./felder";

type Auswahl = Awaited<ReturnType<typeof schadenAuswahl>> | null;
const ZEILE = "flex items-start justify-between gap-3 px-5 py-3 text-sm";
const LEISTE = "flex flex-wrap gap-2 border-t border-rand px-5 py-4";

export function KostenKarte({ s, bezuege, auswahl, optionen, ort }: { s: SchadenAnsicht; bezuege: SchadenBezuege; auswahl: Auswahl; optionen: BuchungsOptionen | null; ort: string }) {
  const { buchungen, kosten } = bezuege;
  // Beleg vorbelegen, wenn genau eine Rechnung am Schaden liegt, die noch keine Buchung hat.
  const rechnungen = bezuege.dokumente.filter((d) => d.schadenRolle === "RECHNUNG" && d.buchungen.length === 0);
  const handwerker = s.kontakt?.firma || s.kontakt?.name;
  return (
    <Karte data-testid="schaden-kosten">
      <KarteKopf titel="Kosten" />
      {buchungen.length === 0 ? (
        <KarteInhalt className="text-sm text-gedaempft">Noch keine Buchung verknüpft.</KarteInhalt>
      ) : (
        <>
          <ul className="divide-y divide-rand">
            {buchungen.map((b) => (
              <li key={b.id} className={ZEILE}>
                <span className="min-w-0 break-words">
                  <Link href={`/finanzen?ort=${b.wohnungId ? `wohnung:${b.wohnungId}` : `wohnobjekt:${b.wohnobjektId}`}`} className="font-medium underline-offset-4 hover:text-akzent hover:underline">
                    {b.beschreibung || KATEGORIE_BEZEICHNUNG[b.kategorie]}
                  </Link>
                  <span className="block text-xs text-gedaempft">
                    {[formatiereDatum(b.datum), KATEGORIE_BEZEICHNUNG[b.kategorie], b.art === "EINNAHME" && b.schadenRolle && EINNAHME_ROLLE_TEXT[b.schadenRolle]].filter(Boolean).join(" · ")}
                  </span>
                  {auswahl && b.art === "EINNAHME" && !b.schadenRolle && (
                    <FormularDialog
                      knopf="Woher?"
                      knopfVariante="geist"
                      titel="Woher kommt die Einnahme?"
                      beschreibung="Nur eine Erstattung der Versicherung zählt im Versicherungsfall. An der Buchung ändert sich nichts."
                      aktion={verknuepfeSchadenBuchungAktion}
                      felder={[EINNAHME_ROLLE_FELD]}
                      versteckt={{ schadenId: s.id, buchungId: b.id }}
                    />
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <span className="tabular-nums">
                    {b.art === "AUSGABE" ? "−" : "+"}
                    {euroText(b.betragCent)}
                  </span>
                  {auswahl && (
                    <LoeschenDialog aktion={loeseSchadenBuchungAktion} versteckt={{ schadenId: s.id, buchungId: b.id }} was="Verknüpfung" art="entfernen" nurIcon knopf="Verknüpfung mit der Buchung entfernen" text="Die Buchung selbst bleibt unverändert." />
                  )}
                </span>
              </li>
            ))}
          </ul>
          <dl className="grid grid-cols-3 gap-3 border-t border-rand px-5 py-4 text-sm">
            {([["Ausgaben", kosten.ausgabenCent], ["Einnahmen", kosten.einnahmenCent], ["Bleibt", kosten.restCent]] as const).map(([titel, cent]) => (
              <div key={titel} className="min-w-0">
                <dt className="text-xs text-gedaempft">{titel}</dt>
                <dd className="font-medium tabular-nums">{euroText(cent)}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {auswahl && optionen && (
        <div className={LEISTE}>
          <BuchungDialog
            adresse="schadenausgabe-neu"
            neu
            knopf="Ausgabe buchen"
            icon="plus"
            titel="Ausgabe zum Schaden buchen"
            aktion={legeSchadenBuchungAnAktion}
            optionen={optionen}
            ortFest={ort}
            werte={{ art: "AUSGABE", kategorie: "INSTANDHALTUNG", beschreibung: [handwerker, s.titel].filter(Boolean).join(": ").slice(0, 200), datum: datumZuEingabe(heute()), ...(rechnungen.length === 1 ? { dokumentId: rechnungen[0].id } : {}) }}
            versteckt={{ schadenId: s.id }}
            absenden="Buchen"
          />
          {auswahl.buchungen.length > 0 && (
            <FormularDialog
              knopf="Buchung verknüpfen"
              titel="Vorhandene Buchung verknüpfen"
              beschreibung="Buchungen dieser Einheit und ihres Objekts, die noch zu keinem Schaden gehören. An der Buchung ändert sich nichts."
              aktion={verknuepfeSchadenBuchungAktion}
              felder={[{ name: "buchungId", beschriftung: "Buchung", typ: "auswahl", pflicht: true, breit: true, leer: "bitte wählen", optionen: auswahl.buchungen.map((b) => ({ wert: b.id, text: buchungText(b) })) }, EINNAHME_ROLLE_FELD]}
              versteckt={{ schadenId: s.id }}
              absenden="Verknüpfen"
              rueckmeldung="Verknüpft"
            />
          )}
        </div>
      )}
    </Karte>
  );
}

export function DokumenteKarte({ s, bezuege, auswahl }: { s: SchadenAnsicht; bezuege: SchadenBezuege; auswahl: Auswahl }) {
  return (
    <Karte data-testid="schaden-dokumente">
      <KarteKopf titel="Dokumente" />
      {bezuege.dokumente.length === 0 ? (
        <KarteInhalt className="text-sm text-gedaempft">Noch kein Angebot, keine Rechnung und kein Schreiben.</KarteInhalt>
      ) : (
        <ul className="divide-y divide-rand">
          {bezuege.dokumente.map((d) => (
            <li key={d.id} className={ZEILE}>
              <span className="flex min-w-0 items-start gap-3">
                {d.mimeTyp.startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/dokumente/${d.id}/datei?klein=1`} alt="" loading="lazy" className="size-12 shrink-0 rounded border border-rand bg-flaeche-2 object-cover" />
                ) : (
                  <FileText className="mt-0.5 size-4 shrink-0 text-gedaempft" aria-hidden />
                )}
                <span className="min-w-0 break-words">
                  <Link href={`/dokumente/${d.id}`} className="font-medium underline-offset-4 hover:text-akzent hover:underline">
                    {d.titel}
                  </Link>
                  <span className="block text-xs text-gedaempft">
                    {[DOKUMENT_ROLLE_TEXT[d.schadenRolle ?? "SONSTIGES"], formatiereDatum(d.datum), d.fuerMieter && "für Mieter freigegeben"].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </span>
              {auswahl && (
                <LoeschenDialog aktion={loeseSchadenDokumentAktion} versteckt={{ schadenId: s.id, dokumentId: d.id }} was="Verknüpfung" art="entfernen" nurIcon knopf={`Verknüpfung mit „${d.titel}“ entfernen`} text="Das Dokument selbst bleibt an seinem Ort." />
              )}
            </li>
          ))}
        </ul>
      )}
      {auswahl && (
        <div className={LEISTE}>
          <FormularDialog adresse="schadendokument-neu" mindestens="mittel" knopf="Hochladen" icon="plus" titel="Dokument zum Schaden hochladen" beschreibung="Liegt danach am Ort des Schadens und ist nicht für Mieter freigegeben." aktion={legeSchadenDokumentAnAktion} felder={dokumentFelder} werte={{ rolle: "RECHNUNG" }} versteckt={{ schadenId: s.id }} absenden="Hochladen" />
          {auswahl.dokumente.length > 0 && (
            <FormularDialog
              knopf="Dokument verknüpfen"
              titel="Vorhandenes Dokument verknüpfen"
              aktion={verknuepfeSchadenDokumentAktion}
              felder={[
                { name: "dokumentId", beschriftung: "Dokument", typ: "auswahl", pflicht: true, breit: true, leer: "bitte wählen", optionen: auswahl.dokumente.map((d) => ({ wert: d.id, text: d.datum ? `${d.titel} (${formatiereDatum(d.datum)})` : d.titel })) },
                { name: "rolle", beschriftung: "Art", typ: "auswahl", breit: true, optionen: DOKUMENT_ROLLEN.map((r) => ({ wert: r, text: DOKUMENT_ROLLE_TEXT[r] })) },
              ]}
              versteckt={{ schadenId: s.id }}
              absenden="Verknüpfen"
              rueckmeldung="Verknüpft"
            />
          )}
        </div>
      )}
    </Karte>
  );
}

export function AufgabenKarte({ s, bezuege, optionen, ort }: { s: SchadenAnsicht; bezuege: SchadenBezuege; optionen: AufgabenOptionen | null; ort: string }) {
  return (
    <Karte data-testid="schaden-aufgaben">
      <KarteKopf
        titel="Aufgaben"
        aktionen={
          optionen && (
            <AufgabeDialog
              adresse="schadenaufgabe-neu"
              knopf="Aufgabe anlegen"
              icon="plus"
              titel="Aufgabe zum Schaden anlegen"
              beschreibung="Schaden und Aufgabe haben je ihren eigenen Status."
              aktion={legeSchadenAufgabeAnAktion}
              optionen={optionen}
              ortFest={ort}
              werte={{ titel: s.titel, prioritaet: s.dringlichkeit === "NOTFALL" ? "DRINGEND" : s.dringlichkeit === "BALD" ? "HOCH" : "MITTEL", kategorie: "Schaden", kontaktId: s.kontaktId ?? "", mietverhaeltnisId: s.mietverhaeltnisId ?? "" }}
              versteckt={{ schadenId: s.id }}
              absenden="Anlegen"
            />
          )
        }
      />
      {bezuege.aufgaben.length === 0 ? (
        <KarteInhalt className="text-sm text-gedaempft">Keine Aufgabe zu diesem Schaden.</KarteInhalt>
      ) : (
        <ul className="divide-y divide-rand">
          {bezuege.aufgaben.map((a) => (
            <li key={a.id} className={ZEILE}>
              <span className="min-w-0 break-words">
                <Link href={`/aufgaben?ort=${ort}&status=alle`} className="font-medium underline-offset-4 hover:text-akzent hover:underline">
                  {a.titel}
                </Link>
                {a.faelligAm && <span className="block text-xs text-gedaempft">fällig {formatiereDatum(a.faelligAm)}</span>}
              </span>
              <Abzeichen ton={AUFGABE_TON[a.status]}>{STATUS_BEZEICHNUNG[a.status]}</Abzeichen>
            </li>
          ))}
        </ul>
      )}
    </Karte>
  );
}
