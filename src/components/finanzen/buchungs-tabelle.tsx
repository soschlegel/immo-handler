"use client";

// Tabelle der Buchungen im Browser (Paket „klicks“). Früher baute der Server jede Zeile fertig auf und schickte sie zweimal: als HTML und als
// Bauplan für React, darin je Zeile Klassen, Texte doppelt (schmal und breit) und bis zu drei Dialoge mit ihren Werten. Jetzt bekommt die
// Tabelle je Buchung nur ihre Angaben und die Auswahl-Optionen einmal für alle; Aussehen und Verhalten sind gleich.

import { FileText } from "lucide-react";
import { aendereBuchungAktion, loescheBuchungAktion } from "@/app/(app)/finanzen/aktionen";
import { LoeschenDialog } from "@/components/formular/formular-dialog";
import { GesperrtKnopf } from "@/components/formular/gesperrt-knopf";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Klapptext } from "@/components/ui/klapptext";
import { KurzTabelle } from "@/components/ui/kurz-tabelle";
import { OrtName } from "@/components/ui/ort-name";
import { AKTIONS_ZELLE, KARTE_OFFEN, KARTE_UNTEN, KopfZelle, Zeile, Zelle } from "@/components/ui/tabelle";
import { Verweis } from "@/components/ui/verweis";
import { ZeilenAktionen } from "@/components/ui/zeilen-aktionen";
import { istOhneBeleg } from "@/lib/belege/ohne-beleg";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { ART_BEZEICHNUNG, KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { formatiereEuro } from "@/lib/geld";
import { STEUERERMAESSIGUNG_TEXT } from "@/lib/steuer-report";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import { BuchungDialog } from "./buchung-dialog";
import type { TabellenBuchung } from "./buchungs-zeile";
import { buchungWerte, ortHref, ortText, ortTeile, type BuchungsOptionen } from "./felder";
import { SteuerrelevantAbzeichen } from "./steuerrelevant-abzeichen";

/** Spalten, die erst eine breite Tabelle zeigt (ab 80 rem); darunter stehen die Angaben unter dem Titel der Buchung. */
const NUR_BREIT = "hidden align-top @7xl:table-cell";
const NUR_SCHMAL = "@7xl:hidden";

function SteuerAbzeichen({ b }: { b: TabellenBuchung }) {
  return (
    <>
      <SteuerrelevantAbzeichen relevant={b.steuerrelevant} />
      {b.steuerermaessigung && (
        <Abzeichen
          ton="akzent"
          title={`§ 35a EStG: ${STEUERERMAESSIGUNG_TEXT[b.steuerermaessigung]}${b.lohnanteilCent != null ? `, Lohnanteil ${formatiereEuro(b.lohnanteilCent)}` : ""}`}
        >
          § 35a
        </Abzeichen>
      )}
      {b.verteilungJahre && (
        <Abzeichen
          title={`Steuerlich verteilt auf ${b.verteilungJahre} Jahre (§ 82b EStDV)${b.restAnsetzenJahr ? `, Rest angesetzt in ${b.restAnsetzenJahr}` : ""}`}
        >
          verteilt auf {b.verteilungJahre} Jahre
        </Abzeichen>
      )}
    </>
  );
}

interface ZeilenProps {
  b: TabellenBuchung;
  /** null: nichts zu bearbeiten */
  optionen: BuchungsOptionen | null;
  loeschen: boolean;
  mitOrt: boolean;
  mitMieter: boolean;
  mitAktionen: boolean;
}

function BuchungsTabellenZeile({ b, optionen, loeschen, mitOrt, mitMieter, mitAktionen }: ZeilenProps) {
  const ort = b.wohnungId ? `wohnung:${b.wohnungId}` : `wohnobjekt:${b.wohnobjektId}`;
  const titel = `${KATEGORIE_BEZEICHNUNG[b.kategorie]} vom ${formatiereDatum(b.datum)}`;
  const { mieter, sperre } = b;
  const dialog = {
    aktion: aendereBuchungAktion,
    ortFest: ort,
    werte: buchungWerte(b),
    sperre: sperre?.meldung,
    versteckt: { id: b.id, baseVersion: String(b.version) },
  };
  // Paket „beleg“: Ausgabe ohne Beleg (Regel der Jahresmappe) → Dialog direkt am Beleg öffnen
  const belegKnopf = !b.dokument && optionen && istOhneBeleg({ art: b.art, hatBeleg: b.dokumentId !== null }) && (
    <BuchungDialog {...dialog} optionen={optionen} knopf="Beleg hinzufügen" knopfVariante="geist" icon="plus" titel="Beleg hinzufügen" beschreibung={`${titel} · ${ortText(b)}`} belegFokus />
  );
  const belegLink = b.dokument && (
    <Verweis symbol={FileText} kurz href={`/dokumente/${b.dokument.id}`} className="mt-0.5 text-xs @7xl:max-w-72">
      {b.dokument.titel}
    </Verweis>
  );
  return (
    <Zeile>
      <Zelle className={cn(spalte("buchungen", "datum"), "align-top text-gedaempft tabular-nums")}>{formatiereDatum(b.datum)}</Zelle>
      <Zelle className={cn(KARTE_OFFEN, "w-full max-w-0 align-top @4xl:w-auto @4xl:max-w-none")}>
        <span className="block font-medium @7xl:whitespace-nowrap">{KATEGORIE_BEZEICHNUNG[b.kategorie]}</span>
        <div className={cn(NUR_SCHMAL, KARTE_UNTEN)}>
          {b.beschreibung && <Klapptext text={b.beschreibung} className="text-gedaempft" />}
          <span className={cn(stattSpalte("buchungen", "datum"), "block text-xs text-gedaempft")}>{formatiereDatum(b.datum)}</span>
          {mitOrt && (
            <Verweis kurz href={ortHref(b)} className={cn(stattSpalte("buchungen", "ort"), "text-xs")}>
              <OrtName {...ortTeile(b)} />
            </Verweis>
          )}
          {mieter && <span className="block text-xs text-gedaempft">Mieter: {mieter}</span>}
          <span className="mt-1 flex flex-wrap gap-1">
            <SteuerAbzeichen b={b} />
          </span>
          {belegKnopf && <div className="mt-1 whitespace-nowrap">{belegKnopf}</div>}
          {belegLink}
        </div>
      </Zelle>
      <Zelle className={NUR_BREIT}>{b.beschreibung && <Klapptext text={b.beschreibung} className="max-w-[60ch] text-gedaempft" />}</Zelle>
      {mitOrt && (
        <Zelle className={cn(spalte("buchungen", "ort"), "align-top text-gedaempft")}>
          <Verweis href={ortHref(b)}>{ortText(b)}</Verweis>
        </Zelle>
      )}
      {mitMieter && <Zelle className={cn(NUR_BREIT, "text-gedaempft")}>{mieter}</Zelle>}
      <Zelle className={NUR_BREIT}>
        {belegKnopf && <div className="-my-1.5 whitespace-nowrap">{belegKnopf}</div>}
        {belegLink}
      </Zelle>
      <Zelle className={NUR_BREIT}>
        <span className="flex flex-wrap gap-1">
          <SteuerAbzeichen b={b} />
        </span>
      </Zelle>
      <Zelle rechts className={cn("align-top font-medium whitespace-nowrap", b.art === "EINNAHME" ? "text-erfolg" : "text-text")}>
        <span className="sr-only">{ART_BEZEICHNUNG[b.art]}: </span>
        {b.art === "AUSGABE" ? "−" : "+"}
        {formatiereEuro(b.betragCent)}
        {/* Paket „abgleich“: Sammelbuchung, die erst zum Teil auf dem Konto gefunden ist */}
        {!!b.kontoRestCent && (
          <span className="block text-xs font-normal whitespace-normal text-gedaempft" data-konto-rest={b.kontoRestCent}>
            Konto: noch {formatiereEuro(b.kontoRestCent)} offen
          </span>
        )}
      </Zelle>
      {mitAktionen && (
        <Zelle className={AKTIONS_ZELLE}>
          <ZeilenAktionen name={titel}>
            {optionen && <BuchungDialog {...dialog} optionen={optionen} knopf={`${titel} bearbeiten`} knopfVariante="geist" icon="stift" nurIcon titel="Buchung bearbeiten" beschreibung={ortText(b)} />}
            {loeschen && sperre && (
              <GesperrtKnopf
                knopf={`${titel} löschen`}
                nurIcon
                variante="geist"
                titel="Buchung lässt sich nicht löschen"
                meldung={sperre.meldung}
                zusatz="Beschreibung und Beleg lassen sich weiter bearbeiten."
                href={sperre.href}
              />
            )}
            {loeschen && !sperre && (
              <LoeschenDialog
                knopf={`${titel} löschen`}
                nurIcon
                was="Buchung"
                aktion={loescheBuchungAktion}
                id={b.id}
                text={`${titel} über ${formatiereEuro(b.betragCent)} wird gelöscht.${b.hinweis ? ` ${b.hinweis}` : ""} Das lässt sich nicht rückgängig machen.`}
              />
            )}
          </ZeilenAktionen>
        </Zelle>
      )}
    </Zeile>
  );
}

export function BuchungsTabelle({ buchungen, optionen, loeschen, mitAktionen, mitOrt, grenze }: { buchungen: TabellenBuchung[]; optionen: BuchungsOptionen | null; loeschen: boolean; mitAktionen: boolean; mitOrt: boolean; grenze?: number }) {
  const mitMieter = buchungen.some((b) => b.mitMietverhaeltnis);
  return (
    <KurzTabelle
      className="karten-spaet"
      grenze={grenze}
      zeilen={buchungen.map((b) => (
        <BuchungsTabellenZeile key={b.id} b={b} optionen={optionen} loeschen={loeschen} mitOrt={mitOrt} mitMieter={mitMieter} mitAktionen={mitAktionen} />
      ))}
      kopf={
        <tr>
          <KopfZelle className={cn(spalte("buchungen", "datum"), "w-28")}>Datum</KopfZelle>
          <KopfZelle>Buchung</KopfZelle>
          <KopfZelle className={NUR_BREIT}>Beschreibung</KopfZelle>
          {mitOrt && <KopfZelle className={spalte("buchungen", "ort")}>Ort</KopfZelle>}
          {mitMieter && <KopfZelle className={NUR_BREIT}>Mieter</KopfZelle>}
          <KopfZelle className={NUR_BREIT}>Beleg</KopfZelle>
          <KopfZelle className={NUR_BREIT}>Steuer</KopfZelle>
          <KopfZelle rechts>Betrag</KopfZelle>
          {mitAktionen && (
            <KopfZelle className="w-0">
              <span className="sr-only">Aktionen</span>
            </KopfZelle>
          )}
        </tr>
      }
    />
  );
}
