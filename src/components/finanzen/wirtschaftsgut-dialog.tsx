"use client";

// Bewegliches Wirtschaftsgut anlegen oder bearbeiten (Paket „steuer2“): Felder wie `abschreibungSchema` mit `art`
// BEWEGLICH, dazu Vorschläge für die Nutzungsdauer und der Hinweis auf den Sofortabzug (nur Hinweis, keine Automatik).

import { useRef, type RefObject } from "react";
import { aendereAbschreibungAktion, legeAbschreibungAnAktion } from "@/app/(app)/finanzen/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { useFeldWert } from "@/components/formular/feld-wert";
import type { FeldDefinition } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";
import { formularName } from "@/lib/formular/adresse";
import { euroText, leseEuro } from "@/lib/geld";
import { GWG_GRENZE_BRUTTO_CENT, GWG_GRENZE_NETTO_CENT, HINWEIS_NUTZUNGSDAUER, NUTZUNGSDAUERN, sofortabzugMoeglich } from "@/lib/steuer/bewegliche";
import type { BelegWahl } from "./felder";

function felder(belege: BelegWahl): FeldDefinition[] {
  return [
    { name: "bezeichnung", beschriftung: "Bezeichnung", pflicht: true, platzhalter: "z. B. Einbauküche", breit: true },
    {
      name: "bemessung",
      beschriftung: "Anschaffungskosten (€)",
      typ: "euro",
      pflicht: true,
      hinweis: "Kaufpreis mit Umsatzsteuer, Lieferung und Aufbau.",
    },
    { name: "beginn", beschriftung: "Angeschafft am", typ: "datum", pflicht: true, hinweis: "Der Monat der Anschaffung zählt voll." },
    { name: "nutzungsdauer", beschriftung: "Nutzungsdauer in Jahren", typ: "zahl", pflicht: true, platzhalter: "z. B. 10", hinweis: "Vorschläge aus den amtlichen Tabellen stehen unter den Feldern." },
    { name: "ende", beschriftung: "Abgegangen am (optional)", typ: "datum", hinweis: "Verkauft, entsorgt oder nicht mehr zur Vermietung genutzt; dieser Monat zählt noch." },
    { name: "dokumentId", beschriftung: "Beleg", typ: "dokument", auswahlTitel: "Beleg wählen", auswahl: { ...belege, verwendung: "anschaffungsbeleg" }, leer: "Kein Beleg", breit: true },
    { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
  ];
}

/** Setzt ein Feld des umgebenden Formulars so, als hätte es jemand getippt (Änderung wird erkannt). */
function setzeFeld(ref: RefObject<HTMLElement | null>, name: string, wert: string) {
  const feld = ref.current?.closest("form")?.elements.namedItem(name);
  if (!(feld instanceof HTMLInputElement)) return;
  feld.value = wert;
  feld.dispatchEvent(new Event("input", { bubbles: true }));
  feld.dispatchEvent(new Event("change", { bubbles: true }));
}

function Hinweise() {
  const [betragRef, betrag] = useFeldWert("bemessung");
  const [beginnRef, beginn] = useFeldWert("beginn");
  const vorschlaege = useRef<HTMLDivElement>(null);
  const jahr = /^(\d{4})-/.exec(beginn)?.[1];
  const sofort = sofortabzugMoeglich(leseEuro(betrag), jahr ? Number(jahr) : null);
  return (
    <div ref={betragRef} className="flex flex-col gap-3 text-sm">
      <div ref={beginnRef} aria-live="polite">
        {sofort && (
          <p className="rounded-lg border border-rand bg-flaeche-2/60 px-3 py-2" data-testid="gwg-hinweis">
            <span className="font-medium">Sofortabzug möglich:</span> Bis {euroText(GWG_GRENZE_NETTO_CENT)} netto (bei 19 % Umsatzsteuer {euroText(GWG_GRENZE_BRUTTO_CENT)} brutto) lässt sich ein selbstständig
            nutzbarer Gegenstand im Jahr der Anschaffung ganz absetzen (§ 6 Abs. 2, § 9 Abs. 1 Satz 3 Nr. 7 EStG). Dann statt einer Abschreibung eine normale Buchung anlegen. Beides zusammen wäre doppelt.
          </p>
        )}
      </div>
      <div ref={vorschlaege}>
        <p className="font-medium">Vorschläge für die Nutzungsdauer</p>
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {NUTZUNGSDAUERN.map((n) => (
            <li key={n.text}>
              <Button type="button" variante="sekundaer" groesse="klein" title={n.quelle} onClick={() => setzeFeld(vorschlaege, "nutzungsdauer", String(n.jahre))}>
                {n.text}: {n.jahre}
              </Button>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-gedaempft">{HINWEIS_NUTZUNGSDAUER}</p>
      </div>
    </div>
  );
}

const BESCHREIBUNG = "Möbel, Küche, Geräte: gleiche Jahresbeträge über die Nutzungsdauer, im Steuer-Report getrennt vom Gebäude. Überschlag, keine Steuerberatung.";

export function WirtschaftsgutAnlegen({ ortWert, belege, knopf }: { ortWert: string; belege: BelegWahl; knopf: string }) {
  return (
    <FormularDialog
      adresse="wirtschaftsgut-neu"
      knopf={knopf}
      icon="plus"
      titel="Wirtschaftsgut anlegen"
      beschreibung={BESCHREIBUNG}
      aktion={legeAbschreibungAnAktion}
      felder={felder(belege)}
      versteckt={{ ort: ortWert, art: "BEWEGLICH" }}
      zusatz={() => <Hinweise />}
      absenden="Anlegen"
    />
  );
}

export function WirtschaftsgutBearbeiten({ id, version, bezeichnung, werte, belege }: { id: string; version: number; bezeichnung: string; werte: Record<string, string>; belege: BelegWahl }) {
  return (
    <FormularDialog
      adresse={formularName("wirtschaftsgut", id)}
      knopf={`Wirtschaftsgut ${bezeichnung} bearbeiten`}
      knopfVariante="geist"
      icon="stift"
      nurIcon
      titel="Wirtschaftsgut bearbeiten"
      beschreibung={BESCHREIBUNG}
      aktion={aendereAbschreibungAktion}
      felder={felder(belege)}
      werte={werte}
      versteckt={{ id, baseVersion: String(version), art: "BEWEGLICH" }}
      zusatz={() => <Hinweise />}
    />
  );
}
